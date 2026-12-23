import assert from "node:assert/strict";
import { test } from "node:test";
import type { LiveVisual, SatelliteRing, SkyData, WeatherData } from "../lib/live-contract";
import { cloudBaseKm, distanceBand, fuse, GENERA, heightBand } from "../lib/live-fusion";
import { outlook } from "../lib/live-outlook";

// Synthetic scores, rings and warnings for decision rules only. Not observations.
function scores(top: Record<string, number>) {
  const rest = (1 - Object.values(top).reduce((a, b) => a + b, 0)) / (GENERA.length - Object.keys(top).length);
  return Object.fromEntries(GENERA.map(g => [g, top[g] ?? rest]));
}
function visual(name: string, top: Record<string, number>, confidence: LiveVisual["confidence"] = "terbatas"): LiveVisual {
  return { name, alternatives: [], confidence, features: [], message: "", scores: scores(top) };
}
function ring(fromKm: number, toKm: number, shares: Partial<SatelliteRing>, coldestC = 0, medianC = 5): SatelliteRing {
  return { fromKm, toKm, pixels: 100, warm: 0, middle: 0, upper: 0, cold: 0, deep: 0, medianC, coldestC, ...shares };
}
function sky(rings: SatelliteRing[], extra: Partial<SkyData> = {}, trend?: { minutes: number; coldestChangeC: number; coldChange: number }): SkyData {
  return {
    receivedAt: 0, warnings: [], ...extra,
    satellite: { observedAt: 0, fetchedAt: 0, source: "sintetis", url: "https://worldview.earthdata.nasa.gov/", rings, ...(trend ? { trend } : {}) },
  };
}
const weather: WeatherData = {
  validAt: 0, fetchedAt: 0, receivedAt: 0, source: "sintetis", url: "x", resolutionKm: 13, distanceKm: 4,
  total: 85, low: 74, mid: 54, high: 4, precipitation: 0.2, isDay: true, temperature: 30, dewPoint: 23, warnings: [],
};
const warm = [ring(0, 10, { warm: 100 }, 20, 25), ring(10, 25, { warm: 100 }, 20, 25)];
const cold = [ring(0, 10, { cold: 80, upper: 20 }, -52, -45), ring(10, 25, { cold: 60, warm: 40 }, -50, -20)];

test("Geometri: tinggi per genus dan sudut kamera menjadi pita jarak, tanpa kompas", () => {
  const [near, far] = distanceBand([6, 16], 45);
  assert.ok(Math.abs(near - 6) < 1e-9 && Math.abs(far - 16) < 1e-9);
  assert.ok(distanceBand([6, 16], 80)[1] < 3);
  assert.ok(distanceBand([6, 16], 10)[0] > 30);
  assert.equal(cloudBaseKm(weather), 0.875);
  assert.deepEqual(heightBand("Stratocumulus", weather).map(n => Math.round(n * 100) / 100), [0.61, 1.14]);
  assert.equal(heightBand("Cumulonimbus", weather)[1], 14);
  assert.deepEqual(heightBand("Cirrus", weather), [6, 16]);
});

test("Satelit hangat di atas kepala mengubah Cirrus menjadi Cumulus dan menjelaskan alasannya", () => {
  const before = visual("Cirrus", { Cirrus: .5, Cumulus: .3 });
  const copy = structuredClone(before);
  const result = fuse(before, { aim: "overhead", elevation: 80 }, undefined, sky(warm))!;
  assert.equal(result.name, "Cumulus");
  assert.equal(result.changed, true);
  assert.match(result.reason, /paling mirip Cirrus, tetapi satelit menunjukkan permukaan hangat/);
  assert.ok(Math.abs(Object.values(result.scores).reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.deepEqual(before, copy);
});

test("Satelit dingin mendukung Cirrus. Yakin hanya bila sudut cukup tinggi", () => {
  const v = visual("Cirrus", { Cirrus: .5, Cumulus: .3 });
  const up = fuse(v, { aim: "overhead", elevation: 80 }, undefined, sky(cold))!;
  assert.equal(up.name, "Cirrus");
  assert.equal(up.certainty, "Yakin");
  assert.match(up.reason, /cocok dengan Cirrus, dan satelit menunjukkan puncak awan dingin/);
  assert.equal(fuse(v, { aim: "horizon", elevation: 15 }, undefined, sky(cold))!.certainty === "Yakin", false);
  assert.equal(fuse(v, { aim: "unknown" }, undefined, sky(cold))!.certainty === "Yakin", false);
});

test("Peringatan BMKG, puncak sangat dingin, dan tren mendingin menaikkan Cumulonimbus", () => {
  const v = visual("Cumulus", { Cumulus: .55, Cumulonimbus: .3 });
  const plain = fuse(v, { aim: "slanted", elevation: 30 }, weather, sky([ring(0, 10, { middle: 100 }), ring(10, 25, { middle: 100 })]))!;
  const alert = {
    event: "Hujan Lebat dan Petir", headline: "Hujan Lebat disertai Petir di Lampung", description: "",
    effective: 0, expires: 1, distanceKm: 2.4, link: "x",
  };
  const storm = fuse(v, { aim: "slanted", elevation: 30 }, weather, sky(
    [ring(0, 10, { middle: 60, upper: 40 }, -20, -2), ring(10, 25, { deep: 30, cold: 40, upper: 30 }, -72, -50)],
    { bmkg: { checkedAt: 0, source: "x", url: "x", alerts: [alert] } },
    { minutes: 60, coldestChangeC: -14, coldChange: 18 }))!;
  assert.equal(plain.name, "Cumulus");
  // Neutral surroundings leave a strong photo at "Cukup yakin" at most.
  const neutral = fuse(visual("Cumulus", { Cumulus: .9 }, "kuat"), { aim: "overhead", elevation: 80 }, undefined,
    sky([ring(0, 10, { middle: 100 })]))!;
  assert.equal(neutral.certainty, "Cukup yakin");
  assert.ok(storm.scores.Cumulonimbus > plain.scores.Cumulonimbus * 1.5);
  assert.ok(storm.evidence.some(e => e.includes("Peringatan BMKG")));
  assert.notEqual(storm.certainty, "Yakin");
});

test("Tanpa data sekitar, jawaban tetap dari foto dan tidak pernah Yakin", () => {
  const result = fuse(visual("Stratus", { Stratus: .85 }, "kuat"), { aim: "unknown" })!;
  assert.equal(result.name, "Stratus");
  assert.equal(result.certainty, "Cukup yakin");
  assert.match(result.reason, /belum tersedia/);
  assert.equal(fuse({ ...visual("Stratus", {}), scores: undefined }, { aim: "unknown" }), undefined);
  assert.equal(fuse({ ...visual("Stratus", {}), name: undefined }, { aim: "unknown" }), undefined);
});

test("Ringkasan kondisi menyebut BMKG, satelit, tren, dan kebiasaan genus", () => {
  const alert = {
    event: "Hujan Lebat dan Petir", headline: "Hujan Lebat disertai Petir di Lampung", description: "",
    effective: 0, expires: Date.UTC(2026, 11, 23, 7), distanceKm: 0, link: "x",
  };
  const warn = outlook("Cumulonimbus", weather, sky([ring(0, 10, { deep: 40, cold: 40, upper: 20 }, -75, -55)],
    { bmkg: { checkedAt: 0, source: "x", url: "x", alerts: [alert] } }, { minutes: 60, coldestChangeC: -12, coldChange: 20 }))!;
  assert.equal(warn.tone, "warning");
  assert.match(warn.lines.join(" "), /mencakup wilayah Anda/);
  assert.match(warn.lines.join(" "), /sangat dingin hingga -75 °C/);
  assert.match(warn.lines.join(" "), /cenderung tumbuh/);
  assert.match(warn.lines.join(" "), /hujan lebat, petir/);
  const calm = outlook("Cirrus", undefined, sky(warm, { bmkg: { checkedAt: 0, source: "x", url: "x", alerts: [] } }))!;
  assert.equal(calm.tone, "info");
  assert.match(calm.lines.join(" "), /tidak ada peringatan dini/);
  assert.match(calm.lines.join(" "), /cenderung cerah/);
  assert.equal(outlook(undefined), undefined);
});
