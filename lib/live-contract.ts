// All times crossing this boundary are milliseconds since the Unix epoch.
export const MAX_CAPTURE_AGE_MS = 15 * 60_000;
export const MAX_FIX_AGE_MS = 60_000;
export const MAX_ACCURACY_M = 1_000;
export const WEATHER_TIMEOUT_MS = 6_000;
export const MAX_FORECAST_OFFSET_MS = 35 * 60_000;
export const MAX_GRID_DISTANCE_KM = 30;
export const SKY_TIMEOUT_MS = 8_000;
// Satellite pixels and warning areas count only within this distance of the rounded fix.
export const SKY_RINGS_KM = [10, 25, 50] as const;
export const MAX_SATELLITE_AGE_MS = 3 * 3_600_000;
export const MAX_ALERT_DISTANCE_KM = 30;

export type LiveFix = { latitude: number; longitude: number; accuracy: number; timestamp: number };
export type LiveCapture = { fix: LiveFix; capturedAt: number };
export type LiveVisual = {
  name?: string;
  alternatives: string[];
  confidence: "kuat" | "terbatas" | "tidak cukup";
  features: string[];
  message: string;
  // A light-hearted remark when the photo does not show the sky.
  quip?: string;
  // Model softmax over the ten genera, before any meteorological reweighting.
  scores?: Record<string, number>;
};
export type WeatherData = {
  validAt: number;
  fetchedAt: number;
  receivedAt: number;
  source: string;
  url: string;
  resolutionKm: number;
  distanceKm: number;
  total: number;
  low: number;
  mid: number;
  high: number;
  precipitation: number;
  isDay: boolean;
  // Two-metre air temperature and dew point (°C). Only used to estimate a convective cloud base.
  temperature?: number;
  dewPoint?: number;
  warnings: string[];
};

// Share of valid satellite pixels per brightness-temperature class, in percent.
// warm ≥ 15 °C, middle 15 to -10, upper -10 to -38, cold -38 to -60, deep below -60.
export type SatelliteRing = {
  fromKm: number;
  toKm: number;
  pixels: number;
  warm: number;
  middle: number;
  upper: number;
  cold: number;
  deep: number;
  medianC: number;
  coldestC: number;
};
export type SatelliteData = {
  observedAt: number;
  fetchedAt: number;
  source: string;
  url: string;
  rings: SatelliteRing[];
  // Change within 25 km since an earlier scan. Positive coldChange means more cold tops.
  trend?: { minutes: number; coldestChangeC: number; coldChange: number };
};
export type WeatherAlert = {
  event: string;
  headline: string;
  description: string;
  effective: number;
  expires: number;
  // 0 when the rounded location lies inside a warning polygon.
  distanceKm: number;
  link: string;
  infographic?: string;
};
export type AlertData = { checkedAt: number; source: string; url: string; alerts: WeatherAlert[] };
export type SkyData = {
  receivedAt: number;
  satellite?: SatelliteData;
  bmkg?: AlertData;
  warnings: string[];
};

export type Certainty = "Yakin" | "Cukup yakin" | "Ragu";
export type Fusion = {
  name: string;
  certainty: Certainty;
  reason: string;
  alternatives: string[];
  // Reweighted shares over the ten genera, summing to 1.
  scores: Record<string, number>;
  // Distance band in km where the chosen genus would sit for the measured camera angle.
  distanceKm?: [number, number];
  changed: boolean;
  evidence: string[];
};
export type CrossCheck = {
  status: "Mendukung" | "Bertentangan" | "Belum dapat memvalidasi";
  explanation: string;
};
export type LiveResult = {
  visual: LiveVisual;
  weather?: WeatherData;
  check: CrossCheck;
  sky?: SkyData;
  fusion?: Fusion;
  unavailable?: string;
};

export function locationIssue(fix: LiveFix, capturedAt: number): string | null {
  if (!Number.isFinite(fix.latitude) || Math.abs(fix.latitude) > 90 ||
      !Number.isFinite(fix.longitude) || Math.abs(fix.longitude) > 180) {
    return "Koordinat tidak valid. Coba baca lokasi kembali.";
  }
  if (!Number.isFinite(fix.accuracy) || fix.accuracy <= 0 || fix.accuracy > MAX_ACCURACY_M) {
    return "Akurasi lokasi belum memadai. Coba di tempat terbuka dan perbarui lokasi.";
  }
  if (!Number.isSafeInteger(fix.timestamp) || !Number.isSafeInteger(capturedAt) ||
      Math.abs(capturedAt - fix.timestamp) > MAX_FIX_AGE_MS) {
    return "Waktu lokasi dan foto terpaut lebih dari satu menit. Perbarui lokasi atau ambil foto baru.";
  }
  return null;
}

// Only this reduced copy may cross the network. Do not serialize the original fix.
export function weatherRequest({ fix, capturedAt }: LiveCapture): LiveCapture {
  return {
    capturedAt,
    fix: {
      latitude: Math.round(fix.latitude * 10) / 10,
      longitude: Math.round(fix.longitude * 10) / 10,
      timestamp: Math.round(fix.timestamp),
      accuracy: Math.ceil(fix.accuracy),
    },
  };
}
