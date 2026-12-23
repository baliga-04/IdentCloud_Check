import Image from "next/image";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { catalog, type Cloud } from "@/lib/catalog";
import { asset } from "@/lib/base";

// Rows follow the tropical étages of the WMO Cloud Atlas, highest first. Cumulus sits with the
// low row where its base is; Cumulonimbus spans every row.
const rows = [
  { band: "Tinggi", range: "7–14 km", names: ["Cirrus", "Cirrocumulus", "Cirrostratus"] },
  { band: "Menengah", range: "2–7 km", names: ["Altocumulus", "Altostratus", "Nimbostratus"] },
  { band: "Rendah", range: "0–2 km", names: ["Stratocumulus", "Stratus", "Cumulus"] },
];
const heights: Record<string, string> = {
  Cirrus: "7–14 km", Cirrocumulus: "7–12 km", Cirrostratus: "7–12 km", Altocumulus: "2–7 km", Altostratus: "2–7 km",
  Nimbostratus: "0,5–3 km", Stratocumulus: "0,4–2 km", Stratus: "0–0,8 km", Cumulus: "0,4–4 km", Cumulonimbus: "0,4–14 km",
};
const levelText = (cloud: Cloud) => cloud.level === "Vertikal" ? "Tumbuh vertikal" : "Awan " + cloud.level.toLowerCase();
const byName = (name: string) => catalog.find(cloud => cloud.name === name)!;

function Entry({ cloud, onDetail }: { cloud: Cloud; onDetail: (cloud: Cloud) => void }) {
  return <li>
    <button className="entry" onClick={() => onDetail(cloud)}>
      <span className="photo">
        <Image unoptimized src={asset(`/clouds/thumbs/${cloud.name.toLowerCase()}.webp`)} width={680} height={460} alt="" />
      </span>
      <span className="entry-top"><span className="level">{levelText(cloud)}</span><span className="mono height">{heights[cloud.name]}</span></span>
      <span className="entry-name">{cloud.name}<ArrowUpRight /></span>
      <span className="description">{cloud.description}</span>
    </button>
  </li>;
}

export default function AltitudeCatalog({ filter, onDetail }: { filter: string; onDetail: (cloud: Cloud) => void }) {
  const shown = (cloud: Cloud) => filter === "Semua" || cloud.level === filter;
  const storm = byName("Cumulonimbus");
  return <div className="altitude">
    <div className="ruler mono" aria-hidden="true"><span>14 km</span><span>10</span><span>7</span><span>4</span><span>2</span><span>0</span></div>
    <div className="bands">
      {rows.map(row => {
        const clouds = row.names.map(byName).filter(shown);
        return clouds.length > 0 && <section key={row.band} className="band" data-band={row.band} aria-label={"Lapisan " + row.band.toLowerCase()}>
          <h3><span className="disp">{row.band}</span><span className="mono">{row.range}</span>
            {clouds.length > 1 && <span className="swipe-hint" aria-hidden="true">geser<ArrowRight /></span>}</h3>
          <ul className="gallery">{clouds.map(cloud => <Entry key={cloud.name} cloud={cloud} onDetail={onDetail} />)}</ul>
        </section>;
      })}
    </div>
    {shown(storm) && <ul className="storm">
      <li>
        <button className="entry tower" onClick={() => onDetail(storm)}>
          <span className="photo">
            <Image unoptimized src={asset("/clouds/cumulonimbus.webp")} width={720} height={480} alt="" />
          </span>
          <span className="tower-text">
            <span className="entry-top"><span className="level">{levelText(storm)}</span><span className="mono height">{heights.Cumulonimbus}</span></span>
            <span className="entry-name">{storm.name}<ArrowUpRight /></span>
            <span className="description">{storm.description}</span>
          </span>
        </button>
      </li>
    </ul>}
  </div>;
}
