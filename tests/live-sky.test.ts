import assert from "node:assert/strict";
import { test } from "node:test";
import { deflateSync } from "node:zlib";
import type { SkyData } from "../lib/live-contract";
import {
  brightness, createSkyHandler, himawariCovers, latestScan, nearbyAlerts, parseCap, parseFeed,
  polygonDistance, satelliteBox, summarize,
} from "../lib/live-sky";
import { decodePNG } from "../lib/png";

// Synthetic fixtures only. Times, polygons and pixels are not actual observations.
const origin = "https://test.invalid";
const now = Date.UTC(2026, 11, 23, 5, 10);
const input = { capturedAt: now, fix: { latitude: -5.4, longitude: 105.3, accuracy: 17, timestamp: now - 400 } };

function crc(bytes: Uint8Array) {
  let c = ~0;
  for (const b of bytes) { c ^= b; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; }
  return ~c >>> 0;
}
function chunk(name: string, data: Uint8Array) {
  const out = new Uint8Array(12 + data.length), view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(Buffer.from(name, "latin1"), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc(out.subarray(4, 8 + data.length)));
  return out;
}
// RGBA, filter "sub" on odd rows to exercise unfiltering.
function png(width: number, height: number, pixel: (x: number, y: number) => number[]) {
  const raw: number[] = [];
  for (let y = 0; y < height; y++) {
    const row = Array.from({ length: width }, (_, x) => pixel(x, y)).flat();
    if (y % 2) raw.push(1, ...row.map((v, i) => (v - (i >= 4 ? row[i - 4] : 0)) & 255));
    else raw.push(0, ...row);
  }
  const header = new Uint8Array(13), view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.from(raw))), chunk("IEND", new Uint8Array())]);
}
const gray = (v: number) => [v, v, v, 255];

test("PNG kecil terbaca, termasuk filter baris. Gambar besar atau rusak ditolak", async () => {
  const image = await decodePNG(png(3, 2, (x, y) => [x * 50, y * 80, 200, 255]));
  assert.deepEqual([image.width, image.height], [3, 2]);
  assert.deepEqual([...image.rgba.subarray(4 * 4, 4 * 5)], [50, 80, 200, 255]);
  await assert.rejects(decodePNG(png(300, 300, () => gray(0))), /Ukuran/);
  await assert.rejects(decodePNG(new Uint8Array(40)), /Bukan PNG/);
});

test("Warna citra kanal 13 diterjemahkan ke suhu puncak awan", async () => {
  // Warm gray, colder gray, light blue (-24 °C), red (-60 °C), cold gray beside red, unknown colour.
  const colors = [gray(100), gray(170), [0, 128, 185, 255], [255, 0, 0, 255], gray(129), [12, 200, 90, 255], gray(129)];
  const temps = brightness(await decodePNG(png(colors.length, 1, x => colors[x])));
  assert.ok(temps[0] > 18 && temps[0] < 20);
  assert.ok(temps[1] > -9 && temps[1] < -7);
  const near = (value: number, expected: number) => assert.ok(Math.abs(value - expected) < 1e-3, `${value} ≠ ${expected}`);
  near(temps[2], -24.35);
  near(temps[3], -60.6);
  near(temps[4], -75.6);
  assert.ok(Number.isNaN(temps[5]));
  // The same gray away from very cold pixels is an ordinary cloud top.
  assert.ok(temps[6] > 5 && temps[6] < 10, String(temps[6]));
});

test("Cincin jarak, cakupan Himawari dan waktu pemindaian terakhir", () => {
  const { box, width, height } = satelliteBox(-5.4, 105.3);
  assert.ok(width > 40 && width < 60 && height > 40 && height < 60);
  const temps = new Float32Array(width * height).map((_, i) => {
    const x = i % width, y = Math.floor(i / width);
    return Math.hypot(x - width / 2, y - height / 2) < 3 ? -70 : 25;
  });
  const rings = summarize(temps, width, height, box, -5.4, 105.3);
  assert.deepEqual(rings.map(r => [r.fromKm, r.toKm]), [[0, 10], [10, 25], [25, 50]]);
  assert.ok(rings[0].deep > 20 && rings[0].coldestC === -70);
  assert.equal(rings[2].warm, 100);
  assert.equal(himawariCovers(-6.2, 106.8), true);
  assert.equal(himawariCovers(51.5, -0.1), false);
  assert.equal(latestScan("<Domain>2026-12-23T02:00:00Z/2026-12-23T03:00:00Z/PT10M,2026-12-23T03:20:00Z/2026-12-23T04:30:00Z/PT10M</Domain>"),
    Date.UTC(2026, 11, 23, 4, 30));
  assert.equal(latestScan("<Domain>bukan waktu</Domain>"), undefined);
});

const square = "-5.45,105.25 -5.45,105.35 -5.35,105.35 -5.35,105.25 -5.45,105.25";
function cap(polygon = square, extra = "") {
  return `<?xml version="1.0"?><alert xmlns="urn:oasis:names:tc:emergency:cap:1.2"><status>Actual</status><msgType>Alert</msgType>
  <info><event>Hujan Lebat dan Petir</event><effective>2026-12-23T11:40:00+07:00</effective><expires>2026-12-23T14:00:00+07:00</expires>
  <headline>Hujan Lebat disertai Petir di Lampung</headline><description>Uji &amp; simulasi.</description>
  <web>https://nowcasting.bmkg.go.id/infografis/CLG/2026/12/23/infografis.jpg</web>${extra}
  <area><areaDesc>Lampung</areaDesc><polygon>${polygon}</polygon></area></info></alert>`;
}
const feed = `<rss><channel><item><link>https://www.bmkg.go.id/alerts/nowcast/id/CLG20261223002_alert.xml</link>
  <pubDate>Wed, 23 Dec 2026 11:30:00 +0700</pubDate></item>
  <item><link>https://evil.example/alert.xml</link><pubDate>Wed, 23 Dec 2026 11:30:00 +0700</pubDate></item></channel></rss>`;

test("Peringatan BMKG: hanya tautan CAP resmi, poligon di sekitar lokasi, dan masa berlaku", () => {
  assert.deepEqual(parseFeed(feed).map(i => i.link), ["https://www.bmkg.go.id/alerts/nowcast/id/CLG20261223002_alert.xml"]);
  const parsed = parseCap(cap(), "https://www.bmkg.go.id/alerts/nowcast/id/CLG20261223002_alert.xml")!;
  assert.equal(parsed.description, "Uji & simulasi.");
  assert.equal(parsed.expires, Date.UTC(2026, 11, 23, 7));
  assert.match(parsed.infographic!, /^https:\/\/nowcasting\.bmkg\.go\.id\//);
  assert.equal(polygonDistance(parsed.polygons[0], -5.4, 105.3), 0);
  assert.ok(Math.abs(polygonDistance(parsed.polygons[0], -5.4, 105.5) - 16.7) < 0.5);
  assert.equal(nearbyAlerts([parsed], -5.4, 105.3, now)[0].distanceKm, 0);
  assert.equal(nearbyAlerts([parsed], -5.4, 106.3, now).length, 0);
  assert.equal(nearbyAlerts([parsed], -5.4, 105.3, Date.UTC(2026, 11, 23, 7, 1)).length, 0);
  assert.equal(parseCap(cap().replace("Actual", "Exercise"), "x"), undefined);
  assert.equal(parseCap(cap().replace("nowcasting.bmkg.go.id", "evil.example"), "x")!.infographic, undefined);
});

function request(body: unknown = input) {
  return new Request(origin + "/api/live-sky", {
    method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body),
  });
}

test("Endpoint pengamatan: lokasi tetap dibulatkan, sumber gagal sendiri-sendiri, cache dipakai ulang", async t => {
  t.mock.method(Date, "now", () => now);
  const urls: URL[] = [];
  let bmkgDown = false;
  const upstream = t.mock.method(globalThis, "fetch", async (target: URL | string, init: RequestInit) => {
    const url = new URL(target);
    urls.push(url);
    assert.equal(init.redirect, "error");
    if (url.pathname.endsWith(".xml") && url.hostname === "gibs.earthdata.nasa.gov") {
      return new Response("<Domains><Domain>2026-12-23T02:20:00Z/2026-12-23T04:30:00Z/PT10M</Domain></Domains>", { headers: { "content-type": "text/xml" } });
    }
    if (url.hostname === "gibs.earthdata.nasa.gov") {
      const cold = url.searchParams.get("TIME") === "2026-12-23T04:30:00Z";
      const w = Number(url.searchParams.get("WIDTH")), h = Number(url.searchParams.get("HEIGHT"));
      return new Response(png(w, h, (x, y) => cold && Math.hypot(x - w / 2, y - h / 2) < 4 ? [255, 0, 0, 255] : gray(150)),
        { headers: { "content-type": "image/png" } });
    }
    if (bmkgDown) return new Response("{}", { status: 403, headers: { "content-type": "application/json" } });
    assert.equal(url.hostname, "www.bmkg.go.id");
    assert.doesNotMatch(url.href, /105|5\.4/);
    return new Response(url.pathname.endsWith("/id") ? feed : cap(), { headers: { "content-type": "application/xml" } });
  });
  const handler = createSkyHandler();
  const response = await handler(request(), origin);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  const data: SkyData = await response.json();
  assert.equal(data.satellite!.observedAt, Date.UTC(2026, 11, 23, 4, 30));
  assert.ok(data.satellite!.rings[0].cold + data.satellite!.rings[0].deep > 0);
  assert.equal(data.satellite!.trend!.minutes, 60);
  assert.ok(data.satellite!.trend!.coldestChangeC < -50);
  assert.equal(data.bmkg!.alerts[0].distanceKm, 0);
  assert.doesNotMatch(JSON.stringify(data), /latitude|longitude|105\.3/);
  const map = urls.find(u => u.searchParams.get("REQUEST") === "GetMap")!;
  const bbox = map.searchParams.get("BBOX")!.split(",").map(Number);
  assert.ok(Math.abs((bbox[0] + bbox[2]) / 2 + 5.4) < 1e-3 && Math.abs((bbox[1] + bbox[3]) / 2 - 105.3) < 1e-3);
  assert.ok(urls.filter(u => u.hostname === "evil.example").length === 0);

  const calls = upstream.mock.callCount();
  await handler(request(), origin);
  assert.ok(upstream.mock.callCount() - calls <= 1, "Satellite scans and CAP files come from the cache");

  bmkgDown = true;
  const partial: SkyData = await (await createSkyHandler()(request(), origin)).json();
  assert.ok(partial.satellite && !partial.bmkg);
  assert.ok(partial.warnings.some(w => w.includes("BMKG")));
});

test("Pemindaian terbaru yang belum berisi piksel diganti pemindaian sebelumnya", async t => {
  t.mock.method(Date, "now", () => now);
  const times: string[] = [];
  t.mock.method(globalThis, "fetch", async (target: URL | string) => {
    const url = new URL(target);
    if (url.hostname === "www.bmkg.go.id") return new Response("", { status: 403 });
    if (url.pathname.endsWith(".xml")) {
      return new Response("<Domain>2026-12-23T02:20:00Z/2026-12-23T04:30:00Z/PT10M</Domain>", { headers: { "content-type": "text/xml" } });
    }
    const time = url.searchParams.get("TIME")!;
    times.push(time);
    const w = Number(url.searchParams.get("WIDTH")), h = Number(url.searchParams.get("HEIGHT"));
    const empty = time === "2026-12-23T04:30:00Z";
    return new Response(png(w, h, () => empty ? [0, 0, 0, 0] : gray(150)), { headers: { "content-type": "image/png" } });
  });
  const data: SkyData = await (await createSkyHandler()(request(), origin)).json();
  assert.equal(data.satellite!.observedAt, Date.UTC(2026, 11, 23, 4, 20));
  assert.deepEqual(times.slice(0, 2), ["2026-12-23T04:30:00Z", "2026-12-23T04:20:00Z"]);
  assert.equal(data.satellite!.trend!.coldChange, 0);
});

test("Endpoint pengamatan menolak input tidak valid dan lokasi di luar cakupan tanpa satelit", async t => {
  t.mock.method(Date, "now", () => now);
  const upstream = t.mock.method(globalThis, "fetch", async () => new Response("", { status: 500 }));
  const handler = createSkyHandler();
  assert.equal((await handler(request({ ...input, fix: { ...input.fix, latitude: -5.44 } }), origin)).status, 422);
  assert.equal((await handler(new Request(origin + "/api/live-sky", { method: "POST", body: "{}" }), origin)).status, 403);
  assert.equal(upstream.mock.callCount(), 0);
  assert.equal((await handler(request({ ...input, fix: { ...input.fix, latitude: 51.5, longitude: -0.1 } }), origin)).status, 502);
  assert.ok(upstream.mock.calls.every(call => !String(call.arguments[0]).includes("gibs")));
});
