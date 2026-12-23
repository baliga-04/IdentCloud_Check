import assert from "node:assert/strict";
import { test } from "node:test";
import { analyzeLive } from "../lib/live-client";
import type { LiveVisual, WeatherData } from "../lib/live-contract";
import { aimOf, directionText, distanceExample, freshReading, rearLens } from "../lib/live-direction";
import worker from "../worker";

const pose = { alpha: 0, beta: 135, gamma: 0, absolute: true };
test("Sudut kamera belakang memakai sumbu lensa. Kompas relatif dan zenit tidak diberi arah utara", () => {
  const north = rearLens(pose, 1)!;
  assert.equal(Math.round(north.elevation), 45);
  assert.match(directionText(north), /utara/);
  assert.match(distanceExample(north)!, /sekitar 1 km.*sekitar 10 km/);
  assert.equal(aimOf(north), "slanted");
  const east = rearLens({ ...pose, alpha: 270 }, 1)!;
  assert.match(directionText(east), /timur \(90°\)/);
  assert.equal(rearLens({ ...pose, absolute: false }, 1)?.bearing, undefined);
  assert.equal(rearLens({ ...pose, beta: null }, 1), undefined);
  const up = rearLens({ ...pose, beta: -180 }, 1)!;
  assert.equal(aimOf(up), "overhead");
  assert.equal(up.bearing, undefined);
  assert.equal(distanceExample(up), undefined);
  assert.equal(aimOf(rearLens({ ...pose, beta: 90 }, 1)), "horizon");
  assert.equal(aimOf(freshReading(up, 2002)), "unknown");
  assert.equal(aimOf(freshReading(up, 0)), "unknown");
});

const visual: LiveVisual = { name: "Cirrus", alternatives: ["Cirrostratus"], confidence: "terbatas", message: "", features: [] };
const image = {naturalWidth: 720, naturalHeight: 480} as HTMLImageElement;
const signal = new AbortController().signal;

function fixture() {
  const now = Date.now();
  const capture = {capturedAt: now, fix: {latitude: -5.45332, longitude: 105.30201, accuracy: 18.72, timestamp: now}};
  const data: WeatherData = {
    validAt: now, receivedAt: now, fetchedAt: now, source: "Prakiraan GFS sintetis", warnings: [],
    distanceKm: 5, resolutionKm: 13, total: 80, low: 0, mid: 0, high: 80, isDay: true, precipitation: 0,
    url: "https://open-meteo.com/en/docs/gfs-api",
  };
  return {capture, data};
}

test("Prakiraan simulasi yang cocok hanya mendukung arah atas. Pemeriksaan ulang tidak menukar genus", async t => {
  const {capture, data} = fixture();
  const progress: string[] = [];
  const paths: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    paths.push(url);
    const body = JSON.parse(String(init.body));
    assert.deepEqual(body.fix, {latitude: -5.5, longitude: 105.3, accuracy: 19, timestamp: capture.capturedAt});
    assert.deepEqual(Object.keys(body).sort(), ["capturedAt", "fix"]);
    return Response.json(data);
  });
  for (const aim of ["unknown", "slanted", "horizon", "overhead"] as const) {
    const result = await analyzeLive(image, capture, signal, text => progress.push(text), visual, aim);
    assert.equal(result.check.status, aim === "overhead" ? "Mendukung" : "Belum dapat memvalidasi");
    assert.equal(result.visual, visual);
    assert.equal(result.weather?.high, 80);
  }
  assert.doesNotMatch(progress.join(" "), /Cirrus|Cirrostratus|terbatas/);
  // Weather and observations are requested side by side with the same rounded body.
  assert.deepEqual(paths.filter(p => p === "/api/live-weather").length, 4);
  assert.deepEqual(paths.filter(p => p === "/api/live-sky").length, 4);
});

test("Sudut sensor dan skor foto menghasilkan jawaban yang dicek ulang dengan satelit", async t => {
  const {capture, data} = fixture();
  const scores = {Cirrus: .5, Cirrocumulus: .02, Cirrostratus: .08, Altocumulus: .04, Altostratus: .02,
    Nimbostratus: .01, Stratocumulus: .02, Stratus: .01, Cumulus: .28, Cumulonimbus: .02};
  const sky = {receivedAt: capture.capturedAt, warnings: [], satellite: {
    observedAt: capture.capturedAt - 40 * 60_000, fetchedAt: capture.capturedAt, source: "Himawari-9 sintetis",
    url: "https://worldview.earthdata.nasa.gov/?l=Himawari_AHI_Band13_Clean_Infrared",
    rings: [{fromKm: 0, toKm: 10, pixels: 80, warm: 100, middle: 0, upper: 0, cold: 0, deep: 0, medianC: 26, coldestC: 21}],
  }};
  t.mock.method(globalThis, "fetch", async (url: string) =>
    Response.json(url === "/api/live-sky" ? sky : {...data, high: 0, low: 80, total: 80}));
  const reading = {elevation: 80, sampledAt: capture.capturedAt};
  const result = await analyzeLive(image, capture, signal, () => {}, {...visual, scores}, reading);
  assert.equal(result.sky?.satellite?.rings[0].warm, 100);
  assert.equal(result.fusion?.name, "Cumulus");
  assert.equal(result.fusion?.changed, true);
  assert.match(result.fusion!.reason, /paling mirip Cirrus, tetapi satelit/);
  assert.equal(result.check.status, "Bertentangan");
  assert.deepEqual(result.visual.scores, scores);

  // Observation fields that fail validation are dropped instead of trusted.
  t.mock.method(globalThis, "fetch", async (url: string) =>
    Response.json(url === "/api/live-sky" ? {...sky, satellite: {...sky.satellite, url: "https://invalid.example/"}} : data));
  const rejected = await analyzeLive(image, capture, signal, () => {}, {...visual, scores}, reading);
  assert.equal(rejected.sky, undefined);
  assert.equal(rejected.fusion?.name, "Cirrus");
});

test("Data usang, tak lengkap, atau di luar cakupan menghasilkan label foto saja", async t => {
  const {capture, data} = fixture();
  let response: unknown;
  t.mock.method(globalThis, "fetch", async () => Response.json(response));
  for (response of [
    {...data, validAt: data.validAt - 3600000}, {...data, distanceKm: 80},
    {...data, url: "https://invalid.example/"}, {...data, low: null},
  ]) {
    const result = await analyzeLive(image, capture, signal, () => {}, visual, "overhead");
    assert.equal(result.weather, undefined);
    assert.match(result.unavailable!, /hasil ini berdasarkan foto/);
  }
});

test("Worker membatasi cuaca tanpa menyertakan IP, foto atau posisi dalam kunci. Aset tetap tersedia", async () => {
  const keys: string[] = [];
  const env = {
    ASSETS: {fetch: async () => new Response("asset")},
    WEATHER_LIMIT: {limit: async ({key}: {key: string}) => { keys.push(key); return {success: false}; }},
  };
  const asset = await worker.fetch(new Request("https://test.invalid/hero.webp"), env);
  assert.equal(await asset.text(), "asset");
  const denied = await worker.fetch(new Request("https://test.invalid/api/live-weather", {method:"POST"}), env);
  assert.equal(denied.status, 429);
  assert.match(denied.headers.get("cache-control")!, /no-store/);
  assert.deepEqual(keys, ["live-weather"]);
});
