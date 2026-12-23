import { useEffect, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { asset } from "@/lib/base";

const spots = [
  { x: 62, y: 40, name: "Cumulus", note: "Dasar rata, puncak seperti kembang kol.", height: "dasar ≈ 0,9 km", detail: true },
  { x: 80, y: 20, name: "Puncak yang tumbuh", note: "Jika terus menjulang, bisa menjadi Cumulonimbus.", height: "puncak ≈ 4 km", detail: false },
  { x: 20, y: 28, name: "Celah langit biru", note: "Bagian tanpa awan di lapisan rendah.", height: "tutupan ≈ 30%", detail: false },
];

// Hero photo with points to explore. The pointer adds a little depth; the photo drifts slowly.
export default function SkyCard({ onDetail }: { onDetail: () => void }) {
  const card = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [touched, setTouched] = useState(false);
  const spot = spots[active];

  // Until the visitor picks a point, walk through them so the photo explains itself.
  useEffect(() => {
    if (touched || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setActive(i => (i + 1) % spots.length), 4500);
    return () => window.clearInterval(timer);
  }, [touched]);

  // On phones, tilting the device moves the layers. No permission prompt: where the browser
  // asks for one (iOS), the card simply stays still.
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !matchMedia("(pointer: coarse)").matches) return;
    let base: { beta: number; gamma: number } | undefined;
    const tilt = (event: DeviceOrientationEvent) => {
      if (event.beta == null || event.gamma == null) return;
      base ??= { beta: event.beta, gamma: event.gamma };
      const clamp = (n: number) => Math.max(-0.5, Math.min(0.5, n));
      card.current?.style.setProperty("--px", clamp((event.gamma - base.gamma) / 40).toFixed(3));
      card.current?.style.setProperty("--py", clamp((event.beta - base.beta) / 40).toFixed(3));
    };
    window.addEventListener("deviceorientation", tilt);
    return () => window.removeEventListener("deviceorientation", tilt);
  }, []);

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
        aria-label={"Tunjukkan " + item.name} style={{ left: item.x + "%", top: item.y + "%" }}
        onClick={() => { setTouched(true); setActive(i); }} />)}
    </div>
    <div className="sky-callout" aria-live={touched ? "polite" : "off"}>
      <div key={spot.name} className="sky-callout-text">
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
