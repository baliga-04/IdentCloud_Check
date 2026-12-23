import {
  MAX_FORECAST_OFFSET_MS, MAX_GRID_DISTANCE_KM, WEATHER_TIMEOUT_MS, type LiveCapture, type WeatherData,
} from "./live-contract";
import {
  error, haversineKm, headers, MINUTE, readJSON, record, rejectRequest, TooLarge, validCapture,
} from "./live-http";

const CACHE_TTL = 5 * MINUTE;
const fields = ["cloud_cover", "cloud_cover_low", "cloud_cover_mid", "cloud_cover_high", "precipitation", "is_day"];
// Optional: a missing or malformed pair only omits the cloud-base estimate.
const extras = ["temperature_2m", "dew_point_2m"];

function distanceKm(lat: number, lon: number, capture: LiveCapture) {
  return haversineKm(lat, lon, capture.fix.latitude, capture.fix.longitude);
}

// The cache retains only the validated forecast for the rounded cell and hour.
type Forecast = Omit<WeatherData, "receivedAt" | "warnings">;
function forecast(data: unknown, capture: LiveCapture, fetchedAt: number): Forecast | null {
  if (!record(data) || !record(data.hourly) || !record(data.hourly_units) || data.utc_offset_seconds !== 0) return null;
  const { hourly, hourly_units: units, latitude, longitude } = data;
  if (typeof latitude !== "number" || !(Math.abs(latitude) <= 90) ||
      typeof longitude !== "number" || !(Math.abs(longitude) <= 180)) return null;
  const distance = distanceKm(latitude, longitude, capture);
  if (distance > MAX_GRID_DISTANCE_KM) return null;

  const times = hourly.time;
  if (units.time !== "unixtime" || !Array.isArray(times) || !times.length ||
      !times.every((t, i) => Number.isSafeInteger(t) && t % 3600 === 0 && (!i || t === times[i - 1] + 3600))) return null;
  let index = 0;
  const offset = (i: number) => Math.abs(times[i] * 1000 - capture.capturedAt);
  for (let i = 1; i < times.length; i++) if (offset(i) < offset(index)) index = i;
  if (offset(index) > MAX_FORECAST_OFFSET_MS) return null;
  const values = fields.map((field, i) => {
    const series = hourly[field];
    const unit = i < 4 ? "%" : i === 4 ? "mm" : "";
    return Array.isArray(series) && series.length === times.length && units[field] === unit ? series[index] : null;
  });
  const [total, low, mid, high, precipitation, day] = values;
  if (!values.every(Number.isFinite) || values.slice(0, 4).some(v => v < 0 || v > 100) ||
      precipitation < 0 || (day !== 0 && day !== 1)) return null;
  const [temperature, dewPoint] = extras.map(field => {
    const series = hourly[field];
    const value = Array.isArray(series) && series.length === times.length && units[field] === "°C" ? series[index] : null;
    return typeof value === "number" && Number.isFinite(value) && value > -90 && value < 60 ? value : undefined;
  });
  const surface = temperature !== undefined && dewPoint !== undefined && dewPoint <= temperature + 0.5
    ? { temperature, dewPoint } : {};
  return {
    validAt: times[index] * 1000, fetchedAt, source: "Prakiraan NOAA GFS global via Open-Meteo",
    url: "https://open-meteo.com/en/docs/gfs-api", resolutionKm: 13,
    distanceKm: Math.round(distance * 10) / 10, total, low, mid, high, precipitation, isDay: day === 1,
    ...surface,
  };
}

function weatherURL({ fix }: LiveCapture) {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: String(fix.latitude), longitude: String(fix.longitude),
    models: "gfs_global", hourly: [...fields, ...extras].join(","), past_hours: "2", forecast_hours: "3",
    timeformat: "unixtime", cell_selection: "nearest",
  }).toString();
  return url;
}

function describe(data: Forecast, capture: LiveCapture, receivedAt: number): WeatherData {
  const warnings = ["Grid prakiraan mencakup wilayah luas. Awan di sekitar Anda bisa berbeda."];
  if (capture.fix.accuracy > 250) warnings.push("Akurasi lokasi terbatas. Jarak grid dihitung dari lokasi yang dibulatkan.");
  if (data.distanceKm > data.resolutionKm) warnings.push("Pusat grid cukup jauh dari lokasi yang dibulatkan.");
  if (Math.abs(data.validAt - capture.capturedAt) >= 20 * MINUTE) warnings.push("Selisih waktu mencapai 20 menit atau lebih. Awan bisa berpindah.");
  if (data.validAt > capture.capturedAt) warnings.push("Jam berlaku prakiraan sesudah waktu foto.");
  return { ...data, receivedAt, warnings };
}

export function createWeatherHandler(timeoutMs = WEATHER_TIMEOUT_MS) {
  const cache = new Map<string, Forecast>();
  let minuteEnd = 0, dayEnd = 0, attempts = 0, calls = 0, active = 0;
  return async function handleWeather(request: Request, expectedOrigin: string): Promise<Response> {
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
      const hour = Math.ceil(input.capturedAt / 3_600_000 - 0.5);
      const key = [input.fix.latitude, input.fix.longitude, hour].join("/");
      for (const [id, entry] of cache) if (receivedAt - entry.fetchedAt >= CACHE_TTL) cache.delete(id);
      let data = cache.get(key);
      if (!data) {
        if (++calls > 5000) return error(429, "quota");
        const response = await fetch(weatherURL(input), { signal, cache: "no-store", redirect: "error" });
        if (!response.ok || !/^application\/json\b/i.test(response.headers.get("content-type") ?? "")) {
          void response.body?.cancel().catch(() => {});
          return error(502, "provider");
        }
        const json = await readJSON(response, 16_384, signal);
        const parsed = forecast(json, input, Date.now());
        if (!parsed) return error(422, "forecast");
        data = parsed;
        if (data.validAt === hour * 3_600_000) {
          if (cache.size >= 128) cache.delete(cache.keys().next().value!);
          cache.set(key, data);
        }
      }
      return Response.json(describe(data, input, receivedAt), { headers });
    } catch {
      return signal.aborted ? error(504, "timeout") : error(502, "provider");
    } finally {
      clearTimeout(timer);
      request.signal.removeEventListener("abort", cancel);
      active--;
    }
  };
}

export const handleWeather = createWeatherHandler();
