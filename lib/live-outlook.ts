// Plain-language summary of what satellite, BMKG and the forecast say about the sky
// around the user, plus what that usually means for the identified genus.
import type { SatelliteRing, SkyData, WeatherData } from "./live-contract";

export type Outlook = { title: string; lines: string[]; tone: "info" | "watch" | "warning" };

const fmt = (n: number, digits = 0) => n.toLocaleString("id-ID", { maximumFractionDigits: digits });
const clock = (t: number) => new Date(t).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZoneName: "short" });

function ringText(r: SatelliteRing) {
  const cold = r.cold + r.deep;
  const place = r.fromKm === 0 ? `Di atas Anda (radius ${r.toKm} km)` : `Pada ${r.fromKm}–${r.toKm} km`;
  if (r.warm >= 70) return `${place} satelit hampir tidak melihat puncak awan dingin; langit cenderung cerah atau hanya berawan rendah tipis.`;
  if (r.deep >= 10) return `${place} ada puncak awan sangat dingin hingga ${fmt(r.coldestC)} °C (${r.deep}% area), ciri awan badai Cumulonimbus.`;
  if (cold >= 20) return `${place} ${cold}% area tertutup puncak awan dingin (terdingin ${fmt(r.coldestC)} °C): awan tinggi atau awan konvektif tebal.`;
  if (r.upper >= 30) return `${place} sebagian besar puncak awan sekitar ${fmt(r.medianC)} °C, setinggi lapisan awan menengah–tinggi.`;
  return `${place} puncak awan umumnya sekitar ${fmt(r.medianC)} °C, setinggi awan rendah–menengah.`;
}

function trendText(trend: NonNullable<NonNullable<SkyData["satellite"]>["trend"]>) {
  const { minutes, coldestChangeC: dt, coldChange: dc } = trend;
  if (dt <= -5 || dc >= 5) return `Dalam ${minutes} menit terakhir puncak awan terdingin di sekitar Anda turun ${fmt(Math.abs(dt), 1)} °C: awan cenderung tumbuh lebih tinggi.`;
  if (dt >= 5 || dc <= -5) return `Dalam ${minutes} menit terakhir puncak awan di sekitar Anda menghangat ${fmt(Math.abs(dt), 1)} °C: awan cenderung melemah.`;
  return `Dalam ${minutes} menit terakhir puncak awan di sekitar Anda relatif stabil.`;
}

const habits: Record<string, string> = {
  Cirrus: "Cirrus sendiri tidak menurunkan hujan. Jika makin menebal menjadi Cirrostratus, cuaca bisa berubah dalam 12–24 jam.",
  Cirrocumulus: "Cirrocumulus tidak menurunkan hujan dan biasanya cepat berubah bentuk.",
  Cirrostratus: "Cirrostratus tidak menurunkan hujan, tetapi sering mendahului lapisan awan yang lebih rendah dan tebal.",
  Altocumulus: "Altocumulus jarang menurunkan hujan. Altocumulus menara pada pagi hari bisa menandakan potensi badai sore.",
  Altostratus: "Altostratus dapat menebal menjadi Nimbostratus dan membawa hujan merata.",
  Nimbostratus: "Nimbostratus membawa hujan atau gerimis merata yang bisa berlangsung lama.",
  Stratocumulus: "Stratocumulus umumnya hanya membawa gerimis ringan.",
  Stratus: "Stratus dapat membawa gerimis dan mengurangi jarak pandang.",
  Cumulus: "Cumulus cerah tidak menurunkan hujan, tetapi dapat tumbuh menjadi Cumulonimbus bila udara labil.",
  Cumulonimbus: "Cumulonimbus dapat membawa hujan lebat, petir, angin kencang, dan kadang hujan es.",
};

export function outlook(name: string | undefined, weather?: WeatherData, sky?: SkyData): Outlook | undefined {
  const lines: string[] = [];
  let tone: Outlook["tone"] = "info";
  const alerts = sky?.bmkg?.alerts ?? [];
  for (const a of alerts) {
    lines.push(`BMKG: ${a.headline}, ${a.distanceKm === 0 ? "mencakup wilayah Anda" : `sekitar ${fmt(a.distanceKm)} km dari lokasi Anda`}, berlaku hingga ${clock(a.expires)}.`);
    tone = a.distanceKm <= 10 ? "warning" : "watch";
  }
  if (sky?.bmkg && !alerts.length) lines.push("BMKG: tidak ada peringatan dini cuaca yang aktif dalam radius 30 km dari lokasi Anda.");
  const sat = sky?.satellite;
  if (sat) {
    const near = sat.rings.find(r => r.fromKm === 0) ?? sat.rings[0];
    if (near) lines.push(`Satelit Himawari-9 (${clock(sat.observedAt)}): ${ringText(near)}`);
    const around = sat.rings.find(r => r.fromKm > 0 && r !== near);
    if (around && (around.deep >= 10 || around.cold + around.deep >= 20)) lines.push(ringText(around));
    if (sat.trend) {
      lines.push(trendText(sat.trend));
      if ((sat.trend.coldestChangeC <= -10 || sat.trend.coldChange >= 10) && tone === "info") tone = "watch";
    }
  }
  if (weather) {
    lines.push(weather.precipitation > 0
      ? `Prakiraan GFS: hujan sekitar ${fmt(weather.precipitation, 1)} mm dalam satu jam di sekitar Anda.`
      : `Prakiraan GFS: tidak ada hujan pada jam ini, tutupan awan ${fmt(weather.total)}%.`);
  }
  if (name && habits[name]) lines.push(habits[name]);
  if (!lines.length) return;
  return {
    title: tone === "warning" ? "Waspada: ada peringatan cuaca di sekitar Anda" : tone === "watch" ? "Perhatikan perkembangan awan" : "Kondisi awan di sekitar Anda",
    lines, tone,
  };
}
