import { useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { asset } from "@/lib/base";

const spots = [
  { x: 64, y: 44, name: "Cumulus", note: "Dasar rata, puncak seperti kembang kol.", height: "dasar ≈ 0,9 km", detail: true },
  { x: 80, y: 20, name: "Puncak yang tumbuh", note: "Jika terus menjulang, bisa menjadi Cumulonimbus.", height: "puncak ≈ 4 km", detail: false },
  { x: 22, y: 70, name: "Celah langit biru", note: "Bagian tanpa awan di lapisan rendah.", height: "tutupan ≈ 30%", detail: false },
];

// Hero photo with points to explore. The pointer adds a little depth; the photo drifts slowly.
export default function SkyCard({ onDetail }: { onDetail: () => void }) {
  const card = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const spot = spots[active];

  function look(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = event.currentTarget.getBoundingClientRect();
    card.current?.style.setProperty("--px", ((event.clientX - box.left) / box.width - 0.5).toFixed(3));
    card.current?.style.setProperty("--py", ((event.clientY - box.top) / box.height - 0.5).toFixed(3));
  }
  function reset() {
    card.current?.style.setProperty("--px", "0");
    card.current?.style.setProperty("--py", "0");
  }

  return <div className="sky-card" ref={card} onPointerMove={look} onPointerLeave={reset}>
    <div className="sky-layer photo-layer">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={asset("/hero.webp")} alt="Langit biru dengan awan Cumulus" width={1600} height={1067} />
    </div>
    <div className="sky-tint" aria-hidden="true" />
    <div className="sky-layer spot-layer">
      {spots.map((item, i) => <button key={item.name} className="sky-spot" aria-pressed={i === active}
        aria-label={"Tunjukkan " + item.name} style={{ left: item.x + "%", top: item.y + "%" }} onClick={() => setActive(i)} />)}
    </div>
    <div className="sky-callout" aria-live="polite">
      <div>
        <strong className="disp">{spot.name}</strong>
        <span>{spot.note}</span>
      </div>
      <div className="sky-callout-side">
        <span className="mono">{spot.height}</span>
        {spot.detail && <button className="sky-more" onClick={onDetail}>Kenali Cumulus<ArrowUpRight /></button>}
      </div>
    </div>
  </div>;
}
