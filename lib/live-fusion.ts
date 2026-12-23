// Reweights the visual genus scores with observations around the user. No compass:
// each genus implies a typical base height, and the camera elevation turns that
// height into a distance band (distance = height / tan(elevation)). Satellite pixels
// inside that band say whether such a cloud is plausible there.
//
// The factors below are documented modelling choices (docs/live-science.md), not
// fitted parameters. No paired evaluation shows an accuracy gain yet.
import { SKY_RINGS_KM, type Certainty, type Fusion, type LiveVisual, type SatelliteRing, type SkyData, type WeatherData } from "./live-contract";
import type { Aim } from "./live-direction";

export const GENERA = [
  "Cirrus", "Cirrocumulus", "Cirrostratus", "Altocumulus", "Altostratus",
  "Nimbostratus", "Stratocumulus", "Stratus", "Cumulus", "Cumulonimbus",
] as const;
type Genus = typeof GENERA[number];

// Heights of the part a camera sees, in the tropics, km. WMO International Cloud Atlas
// étages for tropical regions: high 6–18 km, middle 2–8 km, low from the surface to 2 km.
// Sheets and layers are seen at their base. Cumulus and Cumulonimbus are seen anywhere
// from base to top, so their bands reach typical congestus and storm-top heights.
export const HEIGHT_KM: Record<Genus, [number, number]> = {
  Cirrus: [6, 16], Cirrocumulus: [6, 14], Cirrostratus: [6, 14],
  Altocumulus: [2, 8], Altostratus: [2, 8], Nimbostratus: [0.5, 3],
  Stratocumulus: [0.4, 2], Stratus: [0.05, 0.8], Cumulus: [0.4, 4], Cumulonimbus: [0.4, 14],
};
const CONVECTIVE: Genus[] = ["Cumulus", "Stratocumulus", "Cumulonimbus"];

// How compatible a cloud-top class seen from above is with each genus seen from below:
// [warm ≥15 °C, middle 15…−10, upper −10…−38, cold −38…−60, deep <−60]. Low genera keep
// at least 0.2 for cold classes because a higher layer can hide them from the satellite.
const TOPS: Record<Genus, number[]> = {
  Cirrus: [0.25, 0.5, 0.9, 1, 0.6], Cirrocumulus: [0.25, 0.5, 0.9, 1, 0.6], Cirrostratus: [0.25, 0.5, 0.9, 1, 0.6],
  Altocumulus: [0.35, 1, 0.9, 0.5, 0.3], Altostratus: [0.3, 1, 0.9, 0.6, 0.3],
  Nimbostratus: [0.15, 0.7, 1, 0.8, 0.6],
  Stratocumulus: [1, 0.8, 0.35, 0.2, 0.2], Stratus: [1, 0.6, 0.3, 0.2, 0.2], Cumulus: [1, 0.8, 0.4, 0.2, 0.2],
  Cumulonimbus: [0.05, 0.2, 0.5, 0.9, 1],
};
const CLASS_TEXT = ["permukaan hangat atau awan rendah dangkal", "puncak awan rendah–menengah",
  "puncak awan menengah–tinggi", "puncak awan dingin setinggi awan tinggi", "puncak awan sangat dingin (awan badai)"];

export type Direction = { aim: Aim; elevation?: number };

const rad = Math.PI / 180;
const fmt = (n: number, digits = 0) => n.toLocaleString("id-ID", { maximumFractionDigits: digits });

export function cloudBaseKm(weather?: WeatherData) {
  if (weather?.temperature === undefined || weather.dewPoint === undefined) return;
  // Espy approximation for a surface-based convective base: about 125 m per °C of spread.
  const base = 0.125 * Math.max(0, weather.temperature - weather.dewPoint);
  return Math.min(3, Math.max(0.2, base));
}

// A forecast convective base narrows the lower end; Stratocumulus also stays near it.
export function heightBand(genus: Genus, weather?: WeatherData): [number, number] {
  const [low, high] = HEIGHT_KM[genus];
  const base = cloudBaseKm(weather);
  if (base === undefined || !CONVECTIVE.includes(genus)) return [low, high];
  const bottom = base * 0.7;
  return [bottom, genus === "Stratocumulus" ? Math.max(bottom + 0.3, base * 1.3) : Math.max(bottom + 0.3, high)];
}

// Horizontal distance band for a cloud part at these heights, seen at this elevation.
export function distanceBand([low, high]: [number, number], elevation: number): [number, number] {
  const e = Math.min(89, Math.max(3, elevation));
  return [low / Math.tan(e * rad), high / Math.tan(e * rad)];
}

function ringsFor(rings: SatelliteRing[], band?: [number, number]) {
  if (!band) return rings;
  return rings.filter(r => r.fromKm < band[1] && r.toKm > band[0]);
}

function topLikelihood(genus: Genus, rings: SatelliteRing[]) {
  const pixels = rings.reduce((n, r) => n + r.pixels, 0);
  if (!pixels) return;
  const shares = [0, 0, 0, 0, 0];
  for (const r of rings) [r.warm, r.middle, r.upper, r.cold, r.deep].forEach((v, i) => { shares[i] += v * r.pixels / pixels / 100; });
  const total = shares.reduce((a, b) => a + b, 0) || 1;
  return { value: shares.reduce((sum, s, i) => sum + s / total * TOPS[genus][i], 0), shares };
}

function layerCover(genus: Genus, w: WeatherData) {
  if (genus.startsWith("Cirr")) return w.high;
  if (genus === "Altocumulus" || genus === "Altostratus" || genus === "Nimbostratus") return w.mid;
  if (genus === "Cumulonimbus") return Math.max(w.low, w.mid);
  return w.low;
}

function stormAlert(sky?: SkyData) {
  return sky?.bmkg?.alerts.find(a => /petir|hujan|angin/i.test(a.event + " " + a.headline));
}

type Factors = { satellite: number; forecast: number; alert: number; trend: number };

export function fuse(visual: LiveVisual, direction: Direction, weather?: WeatherData, sky?: SkyData): Fusion | undefined {
  const prior = visual.scores;
  if (!prior || (!visual.name && !visual.alternatives.length)) return;
  const priorSum = GENERA.reduce((s, g) => s + (prior[g] ?? 0), 0);
  if (!(priorSum > 0)) return;

  const { elevation } = direction;
  const known = elevation !== undefined && Number.isFinite(elevation) && elevation > 0;
  const overhead = known && elevation >= 70;
  const satWeight = !known ? 0.5 : overhead ? 1 : elevation >= 25 ? 0.8 : 0.5;
  const rings = sky?.satellite?.rings ?? [];
  const alert = stormAlert(sky);
  const trend = sky?.satellite?.trend;
  const growing = !!trend && (trend.coldestChangeC <= -10 || trend.coldChange >= 10);

  const factors = {} as Record<Genus, Factors>;
  const bands = {} as Record<Genus, [number, number] | undefined>;
  const covered = {} as Record<Genus, SatelliteRing[]>;
  for (const g of GENERA) {
    const band = known ? distanceBand(heightBand(g, weather), elevation) : undefined;
    bands[g] = band;
    const near = ringsFor(rings, band);
    covered[g] = near;
    const top = topLikelihood(g, near);
    const satellite = top ? top.value ** satWeight : 1;
    let forecast = 1;
    if (weather) {
      const gfsWeight = !known ? 0.3 : overhead || (band && band[1] <= 15) ? 0.5 : 0.25;
      let f = 0.4 + 0.6 * layerCover(g, weather) / 100;
      if (g === "Nimbostratus" || g === "Cumulonimbus") f *= weather.precipitation > 0 ? 1 : 0.6;
      forecast = f ** gfsWeight;
    }
    let alertFactor = 1;
    if (alert && g === "Cumulonimbus") alertFactor = alert.distanceKm <= 10 ? 1.8 : 1.3;
    else if (alert && g === "Nimbostratus" && alert.distanceKm <= 10) alertFactor = 1.3;
    const trendFactor = growing ? (g === "Cumulonimbus" ? 1.3 : g === "Cumulus" ? 1.1 : 1) : 1;
    factors[g] = { satellite, forecast, alert: alertFactor, trend: trendFactor };
  }

  const product = (g: Genus) => { const f = factors[g]; return f.satellite * f.forecast * f.alert * f.trend; };
  const posterior = {} as Record<string, number>;
  let total = 0;
  for (const g of GENERA) { posterior[g] = (prior[g] ?? 0) / priorSum * product(g); total += posterior[g]; }
  if (!(total > 0)) return;
  for (const g of GENERA) posterior[g] /= total;

  const ranked = [...GENERA].sort((a, b) => posterior[b] - posterior[a]);
  const [first, second] = ranked;
  const visualTop = [...GENERA].sort((a, b) => (prior[b] ?? 0) - (prior[a] ?? 0))[0];
  // Support: the chosen genus's factor against the prior-weighted average factor.
  // "Yakin" needs the surroundings to favour the answer, not merely leave it alone.
  const mean = GENERA.reduce((s, g) => s + (prior[g] ?? 0) / priorSum * product(g), 0);
  const support = product(first) / mean;
  const sources = (rings.length ? 1 : 0) + (weather ? 1 : 0) + (alert ? 1 : 0);

  const p1 = posterior[first], gap = p1 - posterior[second];
  let certainty: Certainty = p1 >= 0.6 && gap >= 0.25 && support >= 1.05 && sources > 0 ? "Yakin"
    : p1 >= 0.4 && gap >= 0.1 ? "Cukup yakin" : "Ragu";
  const capped = certainty === "Yakin" && (!known || elevation < 25 || visual.confidence === "tidak cukup");
  if (capped) certainty = "Cukup yakin";

  const evidence = describeEvidence(first, covered[first], bands[first], weather, sky, known);
  const changed = first !== visualTop;
  const reason = explain(first, visualTop, changed, factors, covered, weather, alert, support, sources);
  return {
    name: first, certainty, reason,
    alternatives: ranked.slice(1).filter(g => posterior[g] >= 0.08).slice(0, 2),
    scores: posterior, changed, evidence,
    ...(bands[first] ? { distanceKm: bands[first]!.map(v => Math.round(v * 10) / 10) as [number, number] } : {}),
  };
}

function dominant(rings: SatelliteRing[]) {
  const top = topLikelihood("Cirrus", rings);
  if (!top) return;
  const i = top.shares.indexOf(Math.max(...top.shares));
  return { index: i, share: Math.round(top.shares[i] * 100), coldest: Math.min(...rings.map(r => r.coldestC)) };
}

function where(rings: SatelliteRing[]) {
  const from = Math.min(...rings.map(r => r.fromKm)), to = Math.max(...rings.map(r => r.toKm));
  return from === 0 ? `dalam radius ${to} km` : `pada jarak ${from}–${to} km`;
}

function satelliteSays(rings: SatelliteRing[]) {
  const d = dominant(rings);
  if (!d) return;
  return `satelit menunjukkan ${CLASS_TEXT[d.index]} (${d.share}% piksel) ${where(rings)}`;
}

function explain(first: Genus, visualTop: Genus, changed: boolean, factors: Record<Genus, Factors>,
  covered: Record<Genus, SatelliteRing[]>, weather: WeatherData | undefined, alert: ReturnType<typeof stormAlert>,
  support: number, sources: number): string {
  if (!sources) return `Berdasarkan bentuk awan di foto. Data satelit, prakiraan, dan peringatan BMKG belum tersedia untuk mengecek ulang.`;
  const reasons = (g: Genus) => {
    const out: string[] = [];
    const sat = satelliteSays(covered[g]);
    if (sat) out.push(sat);
    if (alert && g === "Cumulonimbus") out.push(`BMKG sedang memperingatkan ${alert.event.toLowerCase()} ${alert.distanceKm === 0 ? "di wilayah Anda" : `sekitar ${fmt(alert.distanceKm)} km dari Anda`}`);
    if (weather && factors[g].forecast !== 1) out.push(`prakiraan GFS memberi tutupan lapisan ${layerName(g)} ${fmt(layerCover(g, weather))}%`);
    return out;
  };
  if (changed) {
    const lost = factors[visualTop], won = factors[first];
    const key = (["satellite", "alert", "forecast", "trend"] as Array<keyof Factors>)
      .sort((a, b) => won[b] / lost[b] - won[a] / lost[a])[0];
    const why = key === "satellite" ? (satelliteSays(covered[visualTop]) ?? "data satelit di jarak yang sesuai")
      : key === "alert" ? "ada peringatan dini BMKG di sekitar Anda"
      : key === "trend" ? "puncak awan di sekitar Anda sedang mendingin cepat"
      : `prakiraan GFS kurang mendukung lapisan ${layerName(visualTop)}`;
    return `Bentuk di foto paling mirip ${visualTop}, tetapi ${why}. ${first} lebih sesuai dengan kondisi itu.`;
  }
  const list = reasons(first);
  if (support >= 1.05 && list.length) return `Bentuk di foto cocok dengan ${first}, dan ${list[0]}.`;
  if (support < 0.85 && list.length) return `Bentuk di foto paling mirip ${first}, meskipun ${list[0]}, yang kurang mendukung.`;
  return `Bentuk di foto paling mirip ${first}. Data di sekitar Anda belum banyak membedakan kandidat.`;
}

function layerName(g: Genus) {
  if (g.startsWith("Cirr")) return "tinggi";
  if (g === "Altocumulus" || g === "Altostratus" || g === "Nimbostratus") return "menengah";
  return "rendah";
}

function describeEvidence(g: Genus, rings: SatelliteRing[], band: [number, number] | undefined,
  weather: WeatherData | undefined, sky: SkyData | undefined, known: boolean): string[] {
  const out: string[] = [];
  const [low, high] = heightBand(g, weather);
  const heights = `${fmt(low, 1)}–${fmt(high, 1)} km`;
  const part = g === "Cumulus" || g === "Cumulonimbus" ? "bagian awan setinggi" : "dasar awan setinggi";
  if (band) {
    out.push(band[0] >= SKY_RINGS_KM[SKY_RINGS_KM.length - 1]
      ? `Pada sudut kamera ini, ${part} ${heights} untuk ${g} berada lebih dari ${SKY_RINGS_KM[SKY_RINGS_KM.length - 1]} km dari Anda, di luar area satelit yang diperiksa.`
      : `Pada sudut kamera ini, ${part} ${heights} untuk ${g} berada sekitar ${fmt(band[0], 1)}–${fmt(band[1], 1)} km dari Anda.`);
  } else if (!known) out.push("Sudut kamera tidak terbaca, jadi satelit diperiksa di seluruh radius 50 km dengan bobot lebih kecil.");
  const sat = satelliteSays(rings);
  if (sat) out.push(sat[0].toUpperCase() + sat.slice(1) + ".");
  const base = cloudBaseKm(weather);
  if (base !== undefined && CONVECTIVE.includes(g)) out.push(`Selisih suhu dan titik embun prakiraan memberi dasar awan konvektif sekitar ${fmt(Math.round(base * 10) * 100)} m.`);
  const alert = stormAlert(sky);
  if (alert) out.push(`Peringatan BMKG: ${alert.headline}.`);
  return out;
}
