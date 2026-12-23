import Image from "next/image";
import { ArrowLeft, ArrowRight, Columns2, Droplets, Lightbulb, Mountain, ScanLine, Snowflake, Umbrella } from "lucide-react";
import { catalog, type Cloud } from "@/lib/catalog";
import { details, slug } from "@/lib/catalog-detail";
import { asset } from "@/lib/base";

// Highest étage first, then the clouds that grow through several layers.
const order = ["Cirrus", "Cirrocumulus", "Cirrostratus", "Altocumulus", "Altostratus", "Nimbostratus",
  "Stratocumulus", "Stratus", "Cumulus", "Cumulonimbus"];
const levelText = (cloud: Cloud) => cloud.level === "Vertikal" ? "Tumbuh vertikal" : "Awan " + cloud.level.toLowerCase();

function Genus({ cloud, onTry, onCompare }: { cloud: Cloud; onTry: (cloud: Cloud) => void; onCompare: (names: string[]) => void }) {
  const d = details[cloud.name];
  return <section id={slug(cloud.name)} className="genus" aria-labelledby={slug(cloud.name) + "-title"}>
    <div className="genus-head">
      <span className="genus-abbr mono" aria-hidden="true">{d.abbr}</span>
      <div>
        <span className="level">{levelText(cloud)}</span>
        <h2 id={slug(cloud.name) + "-title"} className="disp">{cloud.name} <span className="sr-only">({d.abbr})</span></h2>
        <p className="genus-latin">{d.latin}</p>
      </div>
    </div>
    <ul className="genus-photos" aria-label={"Foto " + cloud.name}>
      {d.photos.map((photo, i) => <li key={photo.src}>
        <figure>
          <Image unoptimized src={asset(photo.src)} width={720} height={480} alt={i === 0 ? cloud.description : "Contoh lain " + cloud.name} />
          <figcaption>Foto: <a href={photo.source} target="_blank" rel="noopener noreferrer">{photo.credit}</a> · {photo.license}</figcaption>
        </figure>
      </li>)}
    </ul>
    <p className="genus-lede">{cloud.detail}</p>
    <dl className="genus-facts">
      <div><dt><Mountain aria-hidden />Ketinggian di tropis</dt><dd className="mono">{d.height}</dd></div>
      <div><dt>{d.made.includes("es") ? <Snowflake aria-hidden /> : <Droplets aria-hidden />}Tersusun dari</dt><dd>{d.made}</dd></div>
      <div className="wide"><dt><Umbrella aria-hidden />Cuaca yang menyertai</dt><dd>{d.weather}</dd></div>
    </dl>
    <div className="genus-cols">
      <div>
        <h3>Ciri yang bisa dicari</h3>
        <ul className="features">{cloud.features.map(text => <li key={text}>{text}</li>)}</ul>
        {d.species.length > 0 && <>
          <h3>Spesies menurut WMO</h3>
          <ul className="species">{d.species.map(name => <li key={name}><i>{name}</i></li>)}</ul>
        </>}
      </div>
      <div>
        <h3>Sering tertukar dengan</h3>
        <ul className="lookalikes">{d.lookalikes.map(item => <li key={item.name}>
          <a href={"#" + slug(item.name)}>{item.name}<ArrowRight aria-hidden /></a>
          <p>{item.how}</p>
        </li>)}</ul>
      </div>
    </div>
    <p className="genus-fact"><Lightbulb aria-hidden /><span><strong>Tahukah kamu?</strong> {d.fact}</span></p>
    <div className="genus-actions">
      <button className="pill primary" onClick={() => onTry(cloud)}><ScanLine />Coba identifikasi foto ini</button>
      <button className="link-button" onClick={() => onCompare([cloud.name, d.lookalikes[0].name])}><Columns2 />Bandingkan dengan {d.lookalikes[0].name}</button>
    </div>
  </section>;
}

// The Katalog page, shown at #katalog and at #awan-<genus>.
export default function CatalogPage({ onTry, onCompare }: { onTry: (cloud: Cloud) => void; onCompare: (names: string[]) => void }) {
  const clouds = order.map(name => catalog.find(cloud => cloud.name === name)!);
  return <article className="wrap catalog-page" aria-labelledby="catalog-page-title">
    <a className="back" href="#identifikasi"><ArrowLeft />Kembali ke beranda</a>
    <p className="mono kicker">Katalog awan · 10 genus WMO</p>
    <h1 id="catalog-page-title" className="disp">Mengenal sepuluh jenis awan</h1>
    <p className="lede">Setiap awan dikelompokkan menurut ketinggian tempat ia terbentuk dan bentuknya. Pelajari cirinya, kapan biasanya muncul, cuaca yang menyertainya, dan cara membedakannya dari awan yang mirip.</p>
    <nav className="genus-index" aria-label="Lompat ke jenis awan">
      {clouds.map(cloud => <a key={cloud.name} href={"#" + slug(cloud.name)}>
        <Image unoptimized src={asset(`/clouds/thumbs/${cloud.name.toLowerCase()}.webp`)} width={680} height={460} alt="" />
        <span><b className="mono">{details[cloud.name].abbr}</b>{cloud.name}</span>
      </a>)}
    </nav>
    <div className="genus-list">
      {clouds.map(cloud => <Genus key={cloud.name} cloud={cloud} onTry={onTry} onCompare={onCompare} />)}
    </div>
    <p className="legend">Sumber istilah: World Meteorological Organization, International Cloud Atlas. Ketinggian adalah kisaran umum di daerah tropis dan bisa berbeda dari hari ke hari.</p>
  </article>;
}
