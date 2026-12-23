import { useEffect, useState } from "react";

// The page's palette follows the sky at the visitor's local time. Visitors can switch it.
export const skyTimes = [
  { id: "pagi", label: "Pagi", angle: 160, sun: "#F07F3C" },
  { id: "siang", label: "Siang", angle: 90, sun: "#F5B03A" },
  { id: "senja", label: "Senja", angle: 22, sun: "#F07F3C" },
  { id: "malam", label: "Malam", angle: 90, sun: "#CFE0FF" },
] as const;
export type SkyTime = typeof skyTimes[number]["id"];

export function timeOfHour(hour: number): SkyTime {
  if (hour >= 5 && hour < 10) return "pagi";
  if (hour >= 10 && hour < 16) return "siang";
  if (hour >= 16 && hour < 19) return "senja";
  return "malam";
}

const clockText = () => new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZoneName: "short" });

// Server and first client render use "siang"; the effect then reads the device clock.
export function useSkyTime() {
  const [time, setTime] = useState<SkyTime>("siang");
  const [clock, setClock] = useState("");
  const [chosen, setChosen] = useState(false);
  useEffect(() => {
    const tick = () => {
      setClock(clockText());
      if (!chosen) setTime(timeOfHour(new Date().getHours()));
    };
    tick();
    const timer = window.setInterval(tick, 60_000);
    return () => window.clearInterval(timer);
  }, [chosen]);
  useEffect(() => { document.documentElement.dataset.time = time; }, [time]);
  return { time, clock, choose: (next: SkyTime) => { setChosen(true); setTime(next); } };
}

export function TimeSwitch({ time, clock, choose }: ReturnType<typeof useSkyTime>) {
  const current = skyTimes.find(item => item.id === time)!;
  const angle = current.angle * Math.PI / 180;
  return <div className="sky-time">
    <svg aria-hidden="true" viewBox="0 0 64 30" className="sun-arc">
      <path d="M4 27 A 28 28 0 0 1 60 27" fill="none" strokeDasharray="3 4" />
      <line x1="0" y1="27" x2="64" y2="27" />
      <circle r="6" style={{ cx: 32 + 28 * Math.cos(angle), cy: 27 - 28 * Math.sin(angle), fill: current.sun } as React.CSSProperties} />
    </svg>
    <span className="mono">{clock ? "Langit pukul " + clock : "Langit hari ini"}</span>
    <div className="segmented" role="group" aria-label="Warna halaman menurut waktu">
      {skyTimes.map(item => <button key={item.id} aria-pressed={item.id === time} onClick={() => choose(item.id)}>{item.label}</button>)}
    </div>
  </div>;
}
