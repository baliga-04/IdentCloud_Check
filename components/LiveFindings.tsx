import { ArrowUpRight, CloudSun, TriangleAlert } from "lucide-react";
import type { Fusion, LiveResult, LiveVisual, SkyData, WeatherData } from "@/lib/live-contract";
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

function visualTop(visual: LiveVisual) {
  return visual.name ?? visual.alternatives[0];
}

function Answer({ fusion, visual }: { fusion: Fusion; visual: LiveVisual }) {
  const before = visual.scores ?? {};
  const rows = Object.entries(fusion.scores).sort((a, b) => b[1] - a[1]).slice(0, 3);
  return <div className="live-genus">
    <span className="live-certainty" data-level={fusion.certainty}>{fusion.certainty}</span>
    <h3>{fusion.name}</h3>
    <p>{fusion.reason}</p>
    {fusion.alternatives.length > 0 && <p><strong>Kemungkinan lain</strong> · {fusion.alternatives.join(", ")}</p>}
    {fusion.changed && <p className="fine">Dugaan awal dari foto: {visualTop(visual)}. Jawaban diubah setelah dicek dengan data di sekitar Anda.</p>}
    {fusion.distanceKm && <p className="fine">Jika benar {fusion.name}, awan yang Anda potret kira-kira {km(fusion.distanceKm[0])}–{km(fusion.distanceKm[1])} km dari Anda.</p>}
    <details>
      <summary>Bagaimana hasil ini dicek?</summary>
      <dl className="live-scores">
        {rows.map(([name, value]) => <div key={name}>
          <dt>{name}</dt>
          <dd>foto {percent(before[name] ?? 0)} → setelah dicek {percent(value)}</dd>
        </div>)}
      </dl>
      <ul className="features">{fusion.evidence.map(text => <li key={text}>{text}</li>)}</ul>
      <p className="fine">Persentase ini skor pembanding yang belum dikalibrasi sebagai peluang benar. Bobot data sekitar ditetapkan dari pengetahuan meteorologi dan belum diuji dengan foto berlabel ahli.</p>
    </details>
  </div>;
}

export default function LiveFindings({ result }: { result: LiveResult }) {
  const { visual, weather, check, unavailable, sky, fusion } = result;
  if (!visual.name && !visual.alternatives.length) {
    return <p className="notice" role="alert">{visual.message}</p>;
  }

  return <>
    {fusion ? <Answer fusion={fusion} visual={visual} /> : <div className="live-genus">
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
