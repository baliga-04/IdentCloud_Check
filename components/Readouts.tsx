import { useEffect, useRef, useState } from "react";

// A worked example of what the live check reads, from the integration test of 23 Dec 2026.
const reads = [
  { label: "Puncak terdingin", value: -55.6, digits: 1, unit: " °C", source: "Himawari-9 · radius 50 km" },
  { label: "Dasar awan", value: 900, digits: 0, unit: " m", prefix: "≈ ", source: "Suhu − titik embun (GFS)" },
  { label: "Peringatan BMKG", value: 2.4, digits: 1, unit: " km", source: "Hujan lebat & petir · s.d. 14.00", warn: true },
  { label: "Tren 1 jam", value: -3.4, digits: 1, unit: " °C", source: "Puncak awan mendingin" },
];

export default function Readouts() {
  const [t, setT] = useState(1);
  const box = useRef<HTMLElement>(null);
  // Counts up when the strip scrolls into view, which on phones is after the hero.
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    let frame = 0;
    const run = () => {
      const start = performance.now();
      const step = (now: number) => {
        const k = Math.min(1, (now - start) / 1400);
        setT(1 - Math.pow(1 - k, 3));
        if (k < 1) frame = requestAnimationFrame(step);
      };
      setT(0);
      frame = requestAnimationFrame(step);
    };
    const watch = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { watch.disconnect(); run(); }
    }, { threshold: 0.4 });
    if (box.current) watch.observe(box.current);
    return () => { watch.disconnect(); cancelAnimationFrame(frame); };
  }, []);
  const show = (value: number, digits: number) => (value < 0 ? "−" : "") +
    Math.abs(value * t).toLocaleString("id-ID", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return <section ref={box} className="wrap readouts" aria-labelledby="readouts-title">
    <h2 id="readouts-title" className="sr-only">Contoh pengecekan langit</h2>
    <dl>
      {reads.map(item => <div key={item.label}>
        <dt>{item.label}</dt>
        <dd className={"mono" + (item.warn ? " warn" : "")}>{(item.prefix ?? "") + show(item.value, item.digits) + item.unit}</dd>
        <dd className="source">{item.source}</dd>
      </div>)}
    </dl>
    <p className="mono readouts-note"><span className="live-dot" aria-hidden="true" />Contoh hasil pengecekan · Lampung, 23 Des 2026 11.40 WIB</p>
  </section>;
}
