// Observations around the rounded fix: Himawari-9 cloud-top brightness temperature
// (NASA GIBS) and active BMKG nowcast warnings (CAP). Each source fails on its own.
import {
  MAX_ALERT_DISTANCE_KM, MAX_SATELLITE_AGE_MS, SKY_RINGS_KM, SKY_TIMEOUT_MS,
  type AlertData, type LiveCapture, type SatelliteData, type SatelliteRing, type SkyData, type WeatherAlert,
} from "./live-contract";
import { COLD_GRAY, COLORS, RAMP } from "./himawari-palette";
import {
  error, haversineKm, headers, MINUTE, readBytes, readJSON, readText, rejectRequest, TooLarge, validCapture,
} from "./live-http";
import { decodePNG, type Pixels } from "./png";

const LAYER = "Himawari_AHI_Band13_Clean_Infrared";
const GIBS = "https://gibs.earthdata.nasa.gov";
const SATELLITE_URL = "https://worldview.earthdata.nasa.gov/?l=Himawari_AHI_Band13_Clean_Infrared,Coastlines_15m";
const SUB_SATELLITE_LON = 140.7;
const PIXEL_DEG = 0.02;
const TREND_MINUTES = 60;
const FEED = "https://www.bmkg.go.id/alerts/nowcast/id";
const CAP_LINK = /^https:\/\/www\.bmkg\.go\.id\/alerts\/nowcast\/id\/[A-Za-z0-9_]{6,64}_alert\.xml$/;
const INFOGRAPHIC = /^https:\/\/nowcasting\.bmkg\.go\.id\/infografis\/[A-Za-z0-9/_.-]{1,120}\.jpg$/;
const BMKG_HEADERS = { "User-Agent": "IdentCloud/1.0 (+https://identcloud.my.id)", Accept: "application/xml" };
const MAX_CAP_FETCHES = 30;

// ---------- Satellite pixels ----------

function rampTemperature(gray: number): number | undefined {
  if (gray > RAMP[0][0] || gray < RAMP[RAMP.length - 1][0]) return;
  for (let i = 1; i < RAMP.length; i++) {
    const [g1, t1] = RAMP[i - 1], [g2, t2] = RAMP[i];
    if (gray <= g1 && gray >= g2) return g1 === g2 ? t1 : t1 + (t2 - t1) * (g1 - gray) / (g1 - g2);
  }
}

const palette = Object.entries(COLORS).map(([hex, t]) =>
  [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16), t] as const);

function colorTemperature(r: number, g: number, b: number): number | undefined {
  const hex = ((r << 16) | (g << 8) | b).toString(16).padStart(6, "0");
  if (hex in COLORS) return COLORS[hex];
  let best: number | undefined, distance = 24 ** 2;
  for (const [pr, pg, pb, t] of palette) {
    const d = (pr - r) ** 2 + (pg - g) ** 2 + (pb - b) ** 2;
    if (d < distance) { distance = d; best = t; }
  }
  return best;
}

// Celsius per pixel, NaN where the colour is not part of the published colormap.
export function brightness({ width, height, rgba }: Pixels): Float32Array {
  const temps = new Float32Array(width * height).fill(NaN);
  const coldGray: number[] = [];
  for (let i = 0; i < width * height; i++) {
    const r = rgba[4 * i], g = rgba[4 * i + 1], b = rgba[4 * i + 2];
    if (rgba[4 * i + 3] === 0) continue;
    if (r === g && g === b) {
      if (r > RAMP[0][0]) { if (r in COLD_GRAY) temps[i] = COLD_GRAY[r]; continue; }
      temps[i] = rampTemperature(r) ?? NaN;
      if (r in COLD_GRAY) coldGray.push(i);
    } else temps[i] = colorTemperature(r, g, b) ?? NaN;
  }
  // Shared gray levels mean -80 to -70 °C only beside other very cold pixels.
  for (const i of coldGray) {
    const x = i % width, y = (i - x) / width;
    let cold = false;
    for (let dy = -1; dy <= 1 && !cold; dy++) for (let dx = -1; dx <= 1 && !cold; dx++) {
      const nx = x + dx, ny = y + dy;
      if ((dx || dy) && nx >= 0 && ny >= 0 && nx < width && ny < height) {
        const j = ny * width + nx, gray = rgba[4 * j] === rgba[4 * j + 1] && rgba[4 * j + 1] === rgba[4 * j + 2];
        cold = temps[j] <= -55 && (!gray || rgba[4 * j] > RAMP[0][0]);
      }
    }
    if (cold) temps[i] = COLD_GRAY[rgba[4 * i]];
  }
  return temps;
}

export type Box = { south: number; north: number; west: number; east: number };

export function satelliteBox(latitude: number, longitude: number) {
  const outer = SKY_RINGS_KM[SKY_RINGS_KM.length - 1];
  const halfLat = outer / 111.2 + PIXEL_DEG;
  const halfLon = halfLat / Math.max(0.2, Math.cos(latitude * Math.PI / 180));
  const box: Box = { south: latitude - halfLat, north: latitude + halfLat, west: longitude - halfLon, east: longitude + halfLon };
  return { box, width: Math.ceil(2 * halfLon / PIXEL_DEG), height: Math.ceil(2 * halfLat / PIXEL_DEG) };
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function summarize(temps: Float32Array, width: number, height: number, box: Box, latitude: number, longitude: number): SatelliteRing[] {
  const groups = SKY_RINGS_KM.map(() => [] as number[]);
  for (let y = 0; y < height; y++) {
    const lat = box.north - (y + 0.5) * (box.north - box.south) / height;
    for (let x = 0; x < width; x++) {
      const t = temps[y * width + x];
      if (Number.isNaN(t)) continue;
      const lon = box.west + (x + 0.5) * (box.east - box.west) / width;
      const d = haversineKm(latitude, longitude, lat, lon);
      const ring = SKY_RINGS_KM.findIndex(limit => d < limit);
      if (ring >= 0) groups[ring].push(t);
    }
  }
  const rings: SatelliteRing[] = [];
  groups.forEach((values, i) => {
    if (values.length < 5) return;
    values.sort((a, b) => a - b);
    const share = (test: (t: number) => boolean) => Math.round(100 * values.filter(test).length / values.length);
    rings.push({
      fromKm: i ? SKY_RINGS_KM[i - 1] : 0, toKm: SKY_RINGS_KM[i], pixels: values.length,
      warm: share(t => t >= 15), middle: share(t => t < 15 && t >= -10), upper: share(t => t < -10 && t >= -38),
      cold: share(t => t < -38 && t >= -60), deep: share(t => t < -60),
      medianC: round1(values[Math.floor(values.length / 2)]), coldestC: round1(values[0]),
    });
  });
  return rings;
}

// Within about 70° of the sub-satellite point. Beyond that the view is too oblique.
export function himawariCovers(latitude: number, longitude: number) {
  const rad = Math.PI / 180;
  return Math.cos(latitude * rad) * Math.cos((longitude - SUB_SATELLITE_LON) * rad) > Math.cos(70 * rad);
}

const iso = (t: number) => new Date(t).toISOString().replace(/\.\d{3}Z$/, "Z");
const SCAN = /^\d{4}-\d\d-\d\dT\d\d:\d0:00Z$/;

export function latestScan(xml: string): number | undefined {
  const domain = /<Domain>([^<]{1,20000})<\/Domain>/.exec(xml)?.[1].trim();
  const last = domain?.split(",").pop()?.split("/");
  const time = last && (last.length >= 2 ? last[1] : last[0]);
  return time && SCAN.test(time) ? Date.parse(time) : undefined;
}

function mapURL(time: number, box: Box, width: number, height: number) {
  const url = new URL(GIBS + "/wms/epsg4326/best/wms.cgi");
  url.search = new URLSearchParams({
    SERVICE: "WMS", REQUEST: "GetMap", VERSION: "1.3.0", LAYERS: LAYER, STYLES: "", CRS: "EPSG:4326",
    BBOX: [box.south, box.west, box.north, box.east].map(n => n.toFixed(3)).join(","),
    WIDTH: String(width), HEIGHT: String(height), FORMAT: "image/png", TIME: iso(time),
  }).toString();
  return url;
}

async function fetchChecked(url: URL | string, signal: AbortSignal, type: RegExp, limit: number, init: RequestInit = {}) {
  const response = await fetch(url, { ...init, signal, cache: "no-store", redirect: "error" });
  if (!response.ok || !type.test(response.headers.get("content-type") ?? "")) {
    void response.body?.cancel().catch(() => {});
    throw Error("provider " + response.status);
  }
  return response;
}

async function ringsAt(time: number, latitude: number, longitude: number, signal: AbortSignal) {
  const { box, width, height } = satelliteBox(latitude, longitude);
  const response = await fetchChecked(mapURL(time, box, width, height), signal, /^image\/png\b/i, 256 * 1024);
  const pixels = await decodePNG(await readBytes(response, 256 * 1024, signal));
  if (pixels.width !== width || pixels.height !== height) throw Error("size");
  return summarize(brightness(pixels), width, height, box, latitude, longitude);
}

function coldShare(rings: SatelliteRing[]) {
  const near = rings.filter(r => r.toKm <= SKY_RINGS_KM[1]);
  const pixels = near.reduce((n, r) => n + r.pixels, 0);
  if (!pixels) return;
  return {
    share: near.reduce((n, r) => n + (r.cold + r.deep) * r.pixels, 0) / pixels,
    coldest: Math.min(...near.map(r => r.coldestC)),
  };
}

// ---------- BMKG CAP ----------

function unescape(text: string) {
  return text.replace(/^\s*<!\[CDATA\[([\s\S]*)\]\]>\s*$/, "$1")
    .replace(/&#(\d{1,6});/g, (_, n) => String.fromCodePoint(Math.min(Number(n), 0x10ffff)))
    .replace(/&#x([0-9a-f]{1,6});/gi, (_, n) => String.fromCodePoint(Math.min(parseInt(n, 16), 0x10ffff)))
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&")
    .replace(/\s+/g, " ").trim();
}

function tags(xml: string, name: string) {
  return Array.from(xml.matchAll(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "g")), m => m[1]);
}
const tag = (xml: string, name: string) => { const v = tags(xml, name)[0]; return v === undefined ? undefined : unescape(v); };

export function parseFeed(xml: string) {
  return tags(xml, "item").map(item => ({ link: tag(item, "link") ?? "", published: Date.parse(tag(item, "pubDate") ?? "") }))
    .filter(item => CAP_LINK.test(item.link) && Number.isFinite(item.published));
}

type Polygon = { points: number[]; south: number; north: number; west: number; east: number };
export type Cap = Omit<WeatherAlert, "distanceKm"> & { polygons: Polygon[] };

export function parseCap(xml: string, link: string): Cap | undefined {
  const status = tag(xml, "status"), type = tag(xml, "msgType");
  if (status !== "Actual" || (type !== "Alert" && type !== "Update")) return;
  const info = tags(xml, "info")[0];
  if (!info) return;
  const effective = Date.parse(tag(info, "effective") ?? ""), expires = Date.parse(tag(info, "expires") ?? "");
  const event = tag(info, "event"), headline = tag(info, "headline");
  if (!Number.isFinite(effective) || !Number.isFinite(expires) || expires <= effective || !event || !headline) return;
  const polygons: Polygon[] = [];
  for (const raw of tags(info, "polygon")) {
    const points = unescape(raw).split(" ").flatMap(pair => pair.split(",").map(Number));
    if (points.length < 6 || points.length % 2 || !points.every(Number.isFinite)) continue;
    const lats = points.filter((_, i) => i % 2 === 0), lons = points.filter((_, i) => i % 2 === 1);
    if (lats.some(v => Math.abs(v) > 90) || lons.some(v => Math.abs(v) > 180)) continue;
    polygons.push({ points, south: Math.min(...lats), north: Math.max(...lats), west: Math.min(...lons), east: Math.max(...lons) });
  }
  const web = tag(info, "web");
  return {
    event: event.slice(0, 80), headline: headline.slice(0, 160), description: (tag(info, "description") ?? "").slice(0, 700),
    effective, expires, link, ...(web && INFOGRAPHIC.test(web) ? { infographic: web } : {}), polygons,
  };
}

// Distance in km from the point to a polygon, 0 inside. Equirectangular near the point.
export function polygonDistance(polygon: Polygon, latitude: number, longitude: number) {
  const kx = 111.32 * Math.cos(latitude * Math.PI / 180), ky = 110.57;
  const { points } = polygon;
  const n = points.length / 2;
  let inside = false, best = Infinity;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const yi = points[2 * i], xi = points[2 * i + 1], yj = points[2 * j], xj = points[2 * j + 1];
    if ((yi > latitude) !== (yj > latitude) && longitude < (xj - xi) * (latitude - yi) / (yj - yi) + xi) inside = !inside;
    const ax = (xi - longitude) * kx, ay = (yi - latitude) * ky, bx = (xj - longitude) * kx, by = (yj - latitude) * ky;
    const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return inside ? 0 : best;
}

export function nearbyAlerts(caps: Cap[], latitude: number, longitude: number, at: number): WeatherAlert[] {
  const margin = MAX_ALERT_DISTANCE_KM / 100;
  return caps.flatMap(cap => {
    if (cap.expires <= at || cap.effective > at + 2 * 3_600_000) return [];
    const near = cap.polygons.filter(p => latitude >= p.south - margin && latitude <= p.north + margin &&
      longitude >= p.west - margin / Math.max(0.2, Math.cos(latitude * Math.PI / 180)) &&
      longitude <= p.east + margin / Math.max(0.2, Math.cos(latitude * Math.PI / 180)));
    if (!near.length) return [];
    const distance = Math.min(...near.map(p => polygonDistance(p, latitude, longitude)));
    if (distance > MAX_ALERT_DISTANCE_KM) return [];
    const { polygons: _polygons, ...alert } = cap;
    void _polygons;
    return [{ ...alert, distanceKm: round1(distance) }];
  }).sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 3);
}

async function pool<T, R>(items: T[], size: number, task: (item: T) => Promise<R>) {
  const results: PromiseSettledResult<R>[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await task(items[i]).then(value => ({ status: "fulfilled", value }) as const,
        reason => ({ status: "rejected", reason }) as const);
    }
  }));
  return results;
}

// ---------- Handler ----------

export function createSkyHandler(timeoutMs = SKY_TIMEOUT_MS) {
  const scans = new Map<string, { rings: SatelliteRing[]; fetchedAt: number }>();
  const caps = new Map<string, { cap?: Cap; fetchedAt: number }>();
  let latest: { time: number; checkedAt: number } | undefined;
  let feed: { items: ReturnType<typeof parseFeed>; fetchedAt: number } | undefined;
  let minuteEnd = 0, dayEnd = 0, attempts = 0, calls = 0, active = 0;

  function budget() {
    if (++calls > 20_000) throw Error("quota");
  }

  async function scanRings(time: number, latitude: number, longitude: number, signal: AbortSignal, now: number) {
    const key = [latitude, longitude, time].join("/");
    const cached = scans.get(key);
    // A scan can be listed before its pixels are ingested. Retry empty ones after 2 minutes.
    if (cached && (cached.rings.length || now - cached.fetchedAt < 2 * MINUTE)) return cached;
    budget();
    const entry = { rings: await ringsAt(time, latitude, longitude, signal), fetchedAt: now };
    if (scans.size >= 128) scans.delete(scans.keys().next().value!);
    scans.set(key, entry);
    return entry;
  }

  async function satellite({ fix, capturedAt }: LiveCapture, signal: AbortSignal, now: number): Promise<SatelliteData> {
    const { latitude, longitude } = fix;
    if (!himawariCovers(latitude, longitude)) throw new RangeError("coverage");
    if (!latest || now - latest.checkedAt >= 2 * MINUTE || latest.time > capturedAt + 10 * MINUTE) {
      budget();
      const start = iso(Math.floor((capturedAt - MAX_SATELLITE_AGE_MS) / 600_000) * 600_000);
      const end = iso(Math.ceil((capturedAt + 10 * MINUTE) / 600_000) * 600_000);
      const url = `${GIBS}/wmts/epsg4326/best/1.0.0/${LAYER}/default/2km/all/${start}--${end}.xml`;
      const response = await fetchChecked(url, signal, /xml/i, 32 * 1024);
      const time = latestScan(await readText(response, 32 * 1024, signal));
      if (time === undefined) throw Error("domain");
      latest = { time, checkedAt: now };
    }
    let time = latest.time;
    if (capturedAt - time > MAX_SATELLITE_AGE_MS || time > capturedAt + 10 * MINUTE) throw Error("stale");
    // Fall back up to 30 minutes when the newest scans are still empty over this area.
    let current = await scanRings(time, latitude, longitude, signal, now);
    for (let step = 1; !current.rings.length && step <= 3; step++) {
      time = latest.time - step * 10 * MINUTE;
      current = await scanRings(time, latitude, longitude, signal, now);
    }
    if (!current.rings.length) throw Error("empty");
    const [earlier] = await Promise.allSettled([scanRings(time - TREND_MINUTES * MINUTE, latitude, longitude, signal, now)]);
    const data: SatelliteData = {
      observedAt: time, fetchedAt: current.fetchedAt, rings: current.rings,
      source: "Himawari-9 AHI kanal 13 (10,4 µm) via NASA GIBS", url: SATELLITE_URL,
    };
    const a = coldShare(current.rings), b = earlier.status === "fulfilled" ? coldShare(earlier.value.rings) : undefined;
    if (a && b) data.trend = { minutes: TREND_MINUTES, coldestChangeC: round1(a.coldest - b.coldest), coldChange: Math.round(a.share - b.share) };
    return data;
  }

  async function bmkg({ fix, capturedAt }: LiveCapture, signal: AbortSignal, now: number) {
    if (!feed || now - feed.fetchedAt >= 3 * MINUTE) {
      budget();
      const response = await fetchChecked(FEED, signal, /xml/i, 512 * 1024, { headers: BMKG_HEADERS });
      feed = { items: parseFeed(await readText(response, 512 * 1024, signal)), fetchedAt: now };
    }
    for (const [link, entry] of caps) if (!entry.cap ? now - entry.fetchedAt > 5 * MINUTE : entry.cap.expires < now - 3_600_000) caps.delete(link);
    const recent = feed.items.filter(item => item.published >= capturedAt - 6 * 3_600_000)
      .sort((a, b) => b.published - a.published).slice(0, MAX_CAP_FETCHES);
    let failed = 0;
    const loaded = await pool(recent, 6, async ({ link }) => {
      const cached = caps.get(link);
      if (cached) return cached.cap;
      budget();
      const response = await fetchChecked(link, signal, /xml/i, 1024 * 1024, { headers: BMKG_HEADERS });
      const cap = parseCap(await readText(response, 1024 * 1024, signal), link);
      if (caps.size >= 256) caps.delete(caps.keys().next().value!);
      caps.set(link, { cap, fetchedAt: now });
      return cap;
    });
    const parsed = loaded.flatMap(r => r.status === "fulfilled" && r.value ? [r.value] : (r.status === "rejected" && failed++, []));
    const data: AlertData = {
      checkedAt: feed.fetchedAt, source: "Peringatan dini cuaca (nowcasting) BMKG",
      url: "https://www.bmkg.go.id/", alerts: nearbyAlerts(parsed, fix.latitude, fix.longitude, capturedAt),
    };
    return { data, partial: failed > 0 };
  }

  return async function handleSky(request: Request, expectedOrigin: string): Promise<Response> {
    const receivedAt = Date.now();
    const rejected = rejectRequest(request, expectedOrigin);
    if (rejected) return rejected;
    if (receivedAt >= minuteEnd) { attempts = 0; minuteEnd = receivedAt + MINUTE; }
    if (receivedAt >= dayEnd) { calls = 0; dayEnd = receivedAt + 1440 * MINUTE; }
    if (++attempts > 60 || active >= 6) return error(429, "busy");

    active++;
    const controller = new AbortController();
    const cancel = () => controller.abort();
    const timer = setTimeout(cancel, timeoutMs);
    const { signal } = controller;
    request.signal.addEventListener("abort", cancel, { once: true });
    try {
      if (request.signal.aborted) return error(408, "cancelled");
      let input: unknown;
      try {
        input = await readJSON(request, 512, signal);
      } catch (cause) {
        if (signal.aborted) return error(408, "timeout");
        return cause instanceof TooLarge ? error(413, "size") : error(400, "json");
      }
      if (!validCapture(input, receivedAt)) return error(422, "capture");
      const [sat, alerts] = await Promise.allSettled([satellite(input, signal, receivedAt), bmkg(input, signal, receivedAt)]);
      const warnings: string[] = [];
      const body: SkyData = { receivedAt, warnings };
      if (sat.status === "fulfilled") {
        body.satellite = sat.value;
        warnings.push("Citra satelit tersedia sekitar 40–60 menit setelah pemindaian. Awan bisa sudah berpindah.");
        if (Math.abs(input.fix.latitude) <= 30) warnings.push("Puncak awan tinggi tampak bergeser beberapa kilometer menjauhi Himawari pada citra (paralaks).");
      } else warnings.push(sat.reason instanceof RangeError ? "Lokasi di luar cakupan Himawari-9."
        : "Citra satelit belum dapat diambil.");
      if (alerts.status === "fulfilled") {
        body.bmkg = alerts.value.data;
        if (alerts.value.partial) warnings.push("Sebagian peringatan BMKG tidak dapat dibaca.");
      } else warnings.push("Peringatan dini BMKG belum dapat diambil.");
      if (!body.satellite && !body.bmkg) return signal.aborted ? error(504, "timeout") : error(502, "provider");
      return Response.json(body, { headers });
    } catch {
      return signal.aborted ? error(504, "timeout") : error(502, "provider");
    } finally {
      clearTimeout(timer);
      request.signal.removeEventListener("abort", cancel);
      active--;
    }
  };
}

export const handleSky = createSkyHandler();
