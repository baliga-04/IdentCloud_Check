import { ArrowUpRight, Check, CloudSun, Minus, TriangleAlert } from "lucide-react";
import type { Fusion, LiveResult, LiveVisual, SatelliteRing, SkyData, WeatherData } from "@/lib/live-contract";
import { outlook } from "@/lib/live-outlook";

export function localTime(timestamp: number) {
  return new Date(timestamp).toLocaleString("id-ID", {
    day: "numeric", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", second: "2-digit", timeZoneName: "short",
  });
}

const clock = (t: number) => new Date(t).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZoneName: "short" });
const km = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 1 });
const percent = (n: number) => Math.round(n * 100) + "%";

function Forecast({ data }: { data: WeatherData }) {
  return <div className="live-forecast">
    <p>Prakiraan model cuaca berlaku {localTime(data.validAt)}.</p>
    <a className="link-button" href={data.url} target="_blank" rel="noopener noreferrer">
      {data.source}<ArrowUpRight aria-hidden />
    </a>
    {data.warnings.map(text => <p key={text} className="notice">{text}</p>)}
    <details>
      <summary>Rincian prakiraan</summary>
      <dl>
        <dt>Tutupan awan</dt><dd>{data.total}%</dd>
        <dt>Lapisan rendah</dt><dd>{data.low}%</dd>
        <dt>Lapisan menengah</dt><dd>{data.mid}%</dd>
        <dt>Lapisan tinggi</dt><dd>{data.high}%</dd>
        <dt>Presipitasi satu jam</dt><dd>{data.precipitation.toLocaleString("id-ID")} mm</dd>
        {data.temperature !== undefined && data.dewPoint !== undefined && <>
          <dt>Suhu / titik embun</dt><dd>{km(data.temperature)} / {km(data.dewPoint)} °C</dd>
        </>}
      </dl>
      <p className="fine">Tutupan tiap lapisan dapat bertumpuk. Presipitasi mencakup satu jam hingga waktu prakiraan.</p>
      <p className="fine">Model GFS mencakup seluruh dunia. Jarak titik prakiraan dari lokasi yang dibulatkan sekitar {data.distanceKm.toLocaleString("id-ID", { maximumFractionDigits: 1 })} km. Resolusi sekitar {data.resolutionKm} km, bergantung pada parameter.</p>
      <p className="fine">Server menerima permintaan pada {localTime(data.receivedAt)}. Prakiraan diambil pada {localTime(data.fetchedAt)}.</p>
    </details>
  </div>;
}

function Sky({ name, weather, sky }: { name?: string; weather?: WeatherData; sky?: SkyData }) {
  const summary = outlook(name, weather, sky);
  if (!summary) return null;
  const alert = summary.tone === "warning";
  return <section className="live-sky" data-tone={summary.tone} aria-label="Kondisi awan menurut satelit dan BMKG">
    <span className="eyebrow">Kondisi awan menurut satelit &amp; BMKG</span>
    <h3>{alert ? <TriangleAlert aria-hidden /> : <CloudSun aria-hidden />}{summary.title}</h3>
    <ul>{summary.lines.map(text => <li key={text}>{text}</li>)}</ul>
    {sky && <div className="live-sources">
      {sky.bmkg?.alerts.map(a => <a key={a.link} className="link-button" href={a.link} target="_blank" rel="noopener noreferrer">
        Peringatan BMKG hingga {clock(a.expires)}<ArrowUpRight aria-hidden />
      </a>)}
      {sky.bmkg?.alerts.filter(a => a.infographic).slice(0, 1).map(a =>
        <a key={a.infographic} className="link-button" href={a.infographic} target="_blank" rel="noopener noreferrer">
          Infografis BMKG<ArrowUpRight aria-hidden />
        </a>)}
      {sky.satellite && <a className="link-button" href={sky.satellite.url} target="_blank" rel="noopener noreferrer">
        Citra {sky.satellite.source}<ArrowUpRight aria-hidden />
      </a>}
    </div>}
    {sky && sky.warnings.length > 0 && <details>
      <summary>Batas data pengamatan</summary>
      {sky.warnings.map(text => <p key={text} className="fine">{text}</p>)}
      {sky.satellite && <p className="fine">Pemindaian satelit {localTime(sky.satellite.observedAt)}. Suhu puncak awan dibaca dari warna citra inframerah kanal 13 dalam radius 50 km dari lokasi yang dibulatkan.</p>}
      {sky.bmkg && <p className="fine">Daftar peringatan BMKG diperiksa {localTime(sky.bmkg.checkedAt)}.</p>}
    </details>}
  </section>;
}

function CheckSteps({ weather, sky }: { weather?: WeatherData; sky?: SkyData }) {
  const steps = [
    { label: "Foto", ok: true }, { label: "Satelit", ok: !!sky?.satellite },
    { label: "BMKG", ok: !!sky?.bmkg }, { label: "Prakiraan", ok: !!weather },
  ];
  return <ol className="check-steps" aria-label="Tahap pengecekan">
    {steps.map((step, i) => <li key={step.label} data-ok={step.ok}>
      <span className="bar"><span style={{ animationDelay: i * 0.25 + "s" }} /></span>
      <span className="label">{step.ok ? <Check aria-hidden /> : <Minus aria-hidden />}{step.label}
        <span className="sr-only">{step.ok ? " tersedia" : " tidak tersedia"}</span></span>
    </li>)}
  </ol>;
}

const RING_R = (km: number) => 160 * Math.sqrt(Math.min(km, 50) / 50);
const CLASS_COLOR = ["#EDE3CF", "#C6D6E8", "#A9C0DB", "#5B7DB3"];
function ringColor(ring: SatelliteRing) {
  const shares = [ring.warm, ring.middle, ring.upper, ring.cold + ring.deep];
  return CLASS_COLOR[shares.indexOf(Math.max(...shares))];
}

// Satellite cloud-top classes per ring around the user, with the chosen genus's distance band.
function RingMap({ rings, band, name }: { rings: SatelliteRing[]; band?: [number, number]; name: string }) {
  const sorted = [...rings].sort((a, b) => b.toKm - a.toKm);
  const r1 = band ? RING_R(band[0]) : 0, r2 = band ? RING_R(band[1]) : 0;
  return <figure>
    <svg className="ring-map" viewBox="0 0 340 340" role="img"
      aria-label={"Diagram cincin suhu puncak awan" + (band ? `; ${name} kira-kira ${km(band[0])}–${km(band[1])} km dari Anda` : "")}>
      <g className="rings">
        {sorted.map(ring => {
          const outer = RING_R(ring.toKm), inner = RING_R(ring.fromKm), mid = (outer + inner) / 2;
          const deep = ring.deep / 100 * 2 * Math.PI * mid;
          return <g key={ring.toKm}>
            <circle cx="170" cy="170" r={outer} fill={ringColor(ring)} stroke="#fff" strokeWidth="2" />
            {ring.deep > 0 && <circle cx="170" cy="170" r={mid} fill="none" stroke="#E2672E" strokeWidth={outer - inner}
              strokeDasharray={`${deep.toFixed(1)} 2000`} transform="rotate(-70 170 170)" />}
          </g>;
        })}
      </g>
      <g className="sweep" aria-hidden="true">
        <path d="M170 170 L330 170 A160 160 0 0 0 320.4 115.3 Z" fill="#0752ba" fillOpacity=".16" />
        <line x1="170" y1="170" x2="330" y2="170" stroke="#0752ba" strokeOpacity=".6" strokeWidth="1.5" />
      </g>
      {band && <>
        <circle cx="170" cy="170" r={(r1 + r2) / 2} fill="none" stroke="#102947" strokeOpacity=".18" strokeWidth={Math.max(2, r2 - r1)} />
        <circle cx="170" cy="170" r={r1} fill="none" stroke="#102947" strokeWidth="1.5" strokeDasharray="4 4" />
        <circle cx="170" cy="170" r={r2} fill="none" stroke="#102947" strokeWidth="1.5" strokeDasharray="4 4" />
      </>}
      <circle cx="170" cy="170" r="6" fill="#0752ba" stroke="#fff" strokeWidth="2.5" />
      {sorted.map(ring => <text key={ring.toKm} x="170" y={170 - RING_R(ring.toKm) + 12} textAnchor="middle">{ring.toKm} km</text>)}
    </svg>
    <figcaption className="ring-legend">
      <span><i style={{ background: CLASS_COLOR[0] }} />Hangat</span>
      <span><i style={{ background: CLASS_COLOR[1] }} />Rendah–menengah</span>
      <span><i style={{ background: CLASS_COLOR[2] }} />Menengah–tinggi</span>
      <span><i style={{ background: CLASS_COLOR[3] }} />Dingin</span>
      <span><i style={{ background: "#E2672E" }} />Sangat dingin</span>
    </figcaption>
  </figure>;
}

function visualTop(visual: LiveVisual) {
  return visual.name ?? visual.alternatives[0];
}

function Answer({ fusion, visual, weather, sky }: { fusion: Fusion; visual: LiveVisual; weather?: WeatherData; sky?: SkyData }) {
  const before = visual.scores ?? {};
  const rows = Object.entries(fusion.scores).sort((a, b) => b[1] - a[1]).slice(0, 3);
  return <div className="live-genus">
    <CheckSteps weather={weather} sky={sky} />
    <span className="live-certainty" data-level={fusion.certainty}>{fusion.certainty}</span>
    <h3>{fusion.name}</h3>
    <p>{fusion.reason}</p>
    {fusion.alternatives.length > 0 && <p><strong>Kemungkinan lain</strong> · {fusion.alternatives.join(", ")}</p>}
    {fusion.changed && <p className="fine">Dugaan awal dari foto: {visualTop(visual)}. Jawaban diubah setelah dicek dengan data di sekitar Anda.</p>}
    {fusion.distanceKm && <p className="fine">Jika benar {fusion.name}, awan yang Anda potret kira-kira {km(fusion.distanceKm[0])}–{km(fusion.distanceKm[1])} km dari Anda.</p>}
    {sky?.satellite && <RingMap rings={sky.satellite.rings} band={fusion.distanceKm} name={fusion.name} />}
    <div className="score-bars" aria-label="Skor sebelum dan sesudah dicek">
      {rows.map(([name, value], i) => <div key={name}>
        <div className="row-head"><span>{name}</span><span className="mono">foto {percent(before[name] ?? 0)} → {percent(value)}</span></div>
        <div className="track" aria-hidden="true">
          <span className="before" style={{ width: percent(before[name] ?? 0) }} />
          <span className="after" style={{ width: percent(value), animationDelay: 0.6 + i * 0.15 + "s" }} />
        </div>
      </div>)}
    </div>
    <details>
      <summary>Bagaimana hasil ini dicek?</summary>
      <ul className="features">{fusion.evidence.map(text => <li key={text}>{text}</li>)}</ul>
      <p className="fine">Persentase ini skor pembanding yang belum dikalibrasi sebagai peluang benar. Bobot data sekitar ditetapkan dari pengetahuan meteorologi dan belum diuji dengan foto berlabel ahli.</p>
    </details>
  </div>;
}

export default function LiveFindings({ result }: { result: LiveResult }) {
  const { visual, weather, check, unavailable, sky, fusion } = result;
  if (!visual.name && !visual.alternatives.length) {
    return <div role="alert">
      {visual.quip && <p className="quip">{visual.quip}</p>}
      <p className="notice">{visual.message}</p>
    </div>;
  }

  return <>
    {fusion ? <Answer fusion={fusion} visual={visual} weather={weather} sky={sky} /> : <div className="live-genus">
      <h3>{visual.name || "Beberapa kemungkinan"}</h3>
      <p>Keyakinan visual {visual.confidence}. {visual.message}</p>
      {visual.alternatives.length > 0 && <p>
        <strong>{visual.name ? "Kemungkinan lain" : "Kandidat awan"}</strong> · {visual.alternatives.join(", ")}
      </p>}
    </div>}
    <Sky name={fusion?.name ?? visual.name} weather={weather} sky={sky} />
    <section className="live-check" aria-label="Pemeriksaan meteorologi">
      <span className="eyebrow">Pemeriksaan lapisan prakiraan</span>
      <h3>{check.status}</h3>
      {unavailable ? <p className="notice">{unavailable}</p> : <p>{check.explanation}</p>}
      {weather && <Forecast data={weather} />}
    </section>
    {visual.features.length > 0 && <div>
      <h3>Ciri yang bisa Anda cocokkan</h3>
      <ul className="features">{visual.features.map(text => <li key={text}>{text}</li>)}</ul>
    </div>}
    <p className="fine">Satu foto bisa memuat beberapa jenis awan. Gunakan hasil ini sebagai perkiraan untuk belajar. Untuk peringatan cuaca, ikuti informasi resmi BMKG.</p>
  </>;
}
