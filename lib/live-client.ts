import {
  locationIssue, weatherRequest, WEATHER_TIMEOUT_MS, MAX_CAPTURE_AGE_MS, MAX_FORECAST_OFFSET_MS,
  MAX_GRID_DISTANCE_KM, MAX_ALERT_DISTANCE_KM, MAX_SATELLITE_AGE_MS, SKY_TIMEOUT_MS,
  type LiveCapture, type LiveResult, type LiveVisual, type SatelliteRing, type SkyData, type WeatherData,
} from "./live-contract";
import { aimOf, aimWarning, type Aim, type Reading } from "./live-direction";
import { fuse } from "./live-fusion";
import { crossCheck } from "./live-reasoning";

const unknown = "Belum dapat memvalidasi";
const fallback = "Pemeriksaan data meteorologi tidak tersedia; hasil ini berdasarkan foto.";
type Progress = (message: string) => void;

function unavailable(visual: LiveVisual, reason: string): LiveResult {
  return { visual, check: {status: unknown, explanation: reason}, unavailable: fallback + " " + reason };
}

function validForecast(data: WeatherData, capturedAt: number) {
  return data && data.url === "https://open-meteo.com/en/docs/gfs-api" &&
    typeof data.source === "string" && data.source.length > 0 &&
    [data.validAt, data.fetchedAt, data.receivedAt].every(Number.isSafeInteger) &&
    Math.abs(data.validAt - capturedAt) <= MAX_FORECAST_OFFSET_MS &&
    Math.abs(data.receivedAt - capturedAt) <= MAX_CAPTURE_AGE_MS &&
    Math.abs(data.receivedAt - data.fetchedAt) <= MAX_CAPTURE_AGE_MS &&
    Number.isFinite(data.distanceKm) && data.distanceKm >= 0 && data.distanceKm <= MAX_GRID_DISTANCE_KM &&
    Number.isFinite(data.resolutionKm) && data.resolutionKm > 0 &&
    [data.low, data.mid, data.high, data.total].every(value => Number.isFinite(value) && value >= 0 && value <= 100) &&
    Number.isFinite(data.precipitation) && data.precipitation >= 0 && typeof data.isDay === "boolean" &&
    Array.isArray(data.warnings) && data.warnings.every(item => typeof item === "string");
}

const percent = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 100;
const temperature = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n > -110 && n < 70;
const text = (n: unknown, max: number) => typeof n === "string" && n.length > 0 && n.length <= max;

function validRing(r: SatelliteRing) {
  return r && [r.fromKm, r.toKm].every(n => Number.isFinite(n) && n >= 0 && n <= 100) && r.toKm > r.fromKm &&
    Number.isSafeInteger(r.pixels) && r.pixels > 0 && [r.warm, r.middle, r.upper, r.cold, r.deep].every(percent) &&
    temperature(r.medianC) && temperature(r.coldestC);
}

// Keeps only the parts of the observation response that pass these checks.
export function validSky(data: SkyData, capturedAt: number): SkyData | undefined {
  if (!data || !Number.isSafeInteger(data.receivedAt) || Math.abs(data.receivedAt - capturedAt) > MAX_CAPTURE_AGE_MS ||
      !Array.isArray(data.warnings) || !data.warnings.every(w => text(w, 300))) return;
  const out: SkyData = { receivedAt: data.receivedAt, warnings: data.warnings };
  const s = data.satellite;
  if (s && Number.isSafeInteger(s.observedAt) && capturedAt - s.observedAt <= MAX_SATELLITE_AGE_MS &&
      s.observedAt <= capturedAt + 15 * 60_000 && Number.isSafeInteger(s.fetchedAt) && text(s.source, 120) &&
      typeof s.url === "string" && s.url.startsWith("https://worldview.earthdata.nasa.gov/") &&
      Array.isArray(s.rings) && s.rings.length > 0 && s.rings.length <= 6 && s.rings.every(validRing) &&
      (s.trend === undefined || (Number.isFinite(s.trend.minutes) && temperature(s.trend.coldestChangeC) &&
        Number.isFinite(s.trend.coldChange) && Math.abs(s.trend.coldChange) <= 100))) out.satellite = s;
  const b = data.bmkg;
  if (b && Number.isSafeInteger(b.checkedAt) && text(b.source, 120) && b.url === "https://www.bmkg.go.id/" &&
      Array.isArray(b.alerts) && b.alerts.length <= 5 && b.alerts.every(a => a && text(a.event, 80) && text(a.headline, 160) &&
        typeof a.description === "string" && a.description.length <= 700 &&
        Number.isSafeInteger(a.effective) && Number.isSafeInteger(a.expires) && a.expires > a.effective &&
        Number.isFinite(a.distanceKm) && a.distanceKm >= 0 && a.distanceKm <= MAX_ALERT_DISTANCE_KM &&
        /^https:\/\/www\.bmkg\.go\.id\/alerts\/nowcast\/id\/[A-Za-z0-9_]+_alert\.xml$/.test(a.link) &&
        (a.infographic === undefined || /^https:\/\/nowcasting\.bmkg\.go\.id\/infografis\/[A-Za-z0-9/_.-]+\.jpg$/.test(a.infographic)))) out.bmkg = b;
  return out.satellite || out.bmkg ? out : undefined;
}

async function fetchSky(capture: LiveCapture, signal: AbortSignal): Promise<SkyData | undefined> {
  try {
    const response = await fetch("/api/live-sky", {
      method: "POST", headers: {"Content-Type": "application/json"},
      body: JSON.stringify(weatherRequest(capture)), cache: "no-store", credentials: "omit",
      redirect: "error", signal: AbortSignal.any([signal, AbortSignal.timeout(SKY_TIMEOUT_MS + 2_000)]),
    });
    if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) return;
    return validSky(await response.json(), capture.capturedAt);
  } catch {
    signal.throwIfAborted();
  }
}

export async function analyzeLive(
  image: HTMLImageElement, capture: LiveCapture, signal: AbortSignal, progress: Progress,
  previous?: LiveVisual, direction: Aim | Reading = "unknown",
): Promise<LiveResult> {
  const aim = typeof direction === "string" ? direction : aimOf(direction);
  const elevation = typeof direction === "string" ? (aim === "overhead" ? 80 : undefined) : direction.elevation;
  signal.throwIfAborted();
  if (Math.min(image.naturalWidth, image.naturalHeight) < 224 ||
      Math.max(image.naturalWidth, image.naturalHeight) > 1920) throw Error("Ukuran gambar kamera tidak sesuai.");
  // Keep the original visual decision on weather retry. No visual output in progress callbacks.
  const visual = previous ?? await (await import("./live-visual")).inspectLivePhoto(image,
    AbortSignal.any([signal, AbortSignal.timeout(180_000)]), progress, { elevation, hour: new Date(capture.capturedAt).getHours() });
  signal.throwIfAborted();
  if (!visual.name && !visual.alternatives.length) {
    return { visual, check: { status: unknown, explanation: visual.message } };
  }
  const issue = locationIssue(capture.fix, capture.capturedAt);
  if (issue) return unavailable(visual, issue);
  if (Date.now() - capture.capturedAt > MAX_CAPTURE_AGE_MS) return unavailable(visual, "Ambil foto baru.");

  progress("Mengecek satelit, BMKG, dan prakiraan cuaca di sekitar Anda…");
  const [forecast, sky] = await Promise.all([fetchWeather(capture, signal), fetchSky(capture, signal)]);
  signal.throwIfAborted();
  progress("Mencocokkan dugaan dengan kondisi sekitar…");
  const weather = "data" in forecast ? forecast.data : undefined;
  const reason = "reason" in forecast ? forecast.reason : "";
  const fusion = fuse(visual, { aim, elevation }, weather, sky);
  if (!weather) {
    if (!sky) return { ...unavailable(visual, reason), ...(fusion ? { fusion } : {}) };
    return { visual, check: { status: unknown, explanation: reason }, sky, ...(fusion ? { fusion } : {}) };
  }
  const warning = aimWarning(aim);
  const check = warning ? { status: unknown, explanation: warning } as const : crossCheck(visual, weather);
  return { visual, weather, check, ...(sky ? { sky } : {}), ...(fusion ? { fusion } : {}) };
}

async function fetchWeather(capture: LiveCapture, signal: AbortSignal): Promise<{ data: WeatherData } | { reason: string }> {
  const deadline = AbortSignal.timeout(WEATHER_TIMEOUT_MS + 2_000);
  try {
    const response = await fetch("/api/live-weather", {
      method: "POST", headers: {"Content-Type": "application/json"},
      body: JSON.stringify(weatherRequest(capture)), cache: "no-store", credentials: "omit",
      redirect: "error", signal: AbortSignal.any([signal, deadline]),
    });
    if (response.status === 429) return { reason: "Batas permintaan tercapai. Tunggu sebentar." };
    if (response.status === 504) return { reason: "Waktu tunggu penyedia habis." };
    if (response.status === 422) return { reason: "Waktu atau lokasi data tidak cocok dengan foto." };
    if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) throw Error();
    const data: WeatherData = await response.json();
    if (!validForecast(data, capture.capturedAt)) {
      return { reason: "Prakiraan tidak lengkap atau terlalu jauh dari waktu atau lokasi foto." };
    }
    if (data.temperature !== undefined && !(temperature(data.temperature) && temperature(data.dewPoint))) {
      delete data.temperature;
      delete data.dewPoint;
    }
    return { data };
  } catch {
    signal.throwIfAborted();
    return { reason: deadline.aborted ? "Batas tunggu 8 detik terlewati." : "Periksa koneksi dan coba lagi." };
  }
}
