import { useEffect, useRef, useState } from "react";
import { Camera, LoaderCircle, MapPin, RefreshCw, ScanLine, ShieldCheck } from "lucide-react";
import { locationIssue, MAX_CAPTURE_AGE_MS, type LiveFix, type LiveResult } from "@/lib/live-contract";
import { analyzeLive } from "@/lib/live-client";
import { directionText, distanceExample, freshReading, OVERHEAD_DEGREES, rearLens, type Reading } from "@/lib/live-direction";
import LiveFindings, { localTime } from "./LiveFindings";

type Snapshot = { photo: Blob; capturedAt: number; reading?: Reading };

type SensorClass = typeof DeviceOrientationEvent & { requestPermission?: (absolute?: boolean) => Promise<PermissionState> };
// iOS asks for motion access only inside a tap. Ask together with camera and location.
let motion: Promise<boolean> = Promise.resolve(true);
function askMotion() {
  const sensor = (typeof window !== "undefined" ? window.DeviceOrientationEvent : undefined) as SensorClass | undefined;
  if (!sensor) motion = Promise.resolve(false);
  else if (sensor.requestPermission) motion = sensor.requestPermission(true).then(state => state === "granted", () => false);
  else motion = Promise.resolve(true);
}

// Instrument-style arc: a quarter circle from the horizon (0°) to the zenith (90°).
function TiltArc({ elevation }: { elevation: number }) {
  const e = Math.max(0, Math.min(90, elevation));
  const point = (d: number) => [8 + 84 * Math.cos(d * Math.PI / 180), 92 - 84 * Math.sin(d * Math.PI / 180)].map(n => n.toFixed(1));
  const [x, y] = point(e), [zx, zy] = point(OVERHEAD_DEGREES);
  const zone = e >= OVERHEAD_DEGREES ? "good" : e >= 25 ? "ok" : "low";
  return <div className="tilt-arc" data-zone={zone}>
    <svg aria-hidden="true" viewBox="0 0 100 100">
      <path d="M 92 92 A 84 84 0 0 0 8 8" className="track" />
      <path d={`M ${zx} ${zy} A 84 84 0 0 0 8 8`} className="target" />
      {e > 0 && <path d={`M 92 92 A 84 84 0 0 0 ${x} ${y}`} className="value" />}
      <line x1="8" y1="92" x2={x} y2={y} className="needle" />
      <circle cx="8" cy="92" r="4" />
    </svg>
    <span className="mono">{Math.round(e)}°</span>
  </div>;
}

function tiltHint(reading?: Reading) {
  if (!reading) return "Arahkan kamera ke awan. Sudut kamera dibaca otomatis bila ponsel punya sensor gerak.";
  const quality = reading.elevation >= OVERHEAD_DEGREES ? "Bagus, hampir tegak ke atas"
    : reading.elevation >= 25 ? "Bisa dipakai. Makin tegak, makin akurat" : "Terlalu dekat cakrawala. Arahkan lebih ke atas";
  return directionText(reading) + " · " + quality;
}

function readLocation(): Promise<LiveFix> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(({ coords, timestamp }) => {
      resolve({ latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy, timestamp: Math.round(timestamp) });
    }, error => reject(new Error(error.code === 1
      ? "Akses lokasi ditolak. Izinkan lokasi di pengaturan situs lalu coba lagi."
      : "Lokasi belum terbaca. Aktifkan layanan lokasi dan coba di tempat terbuka.")),
    { maximumAge: 0, enableHighAccuracy: true, timeout: 12_000 });
  });
}

function stop(stream: MediaStream | null) {
  stream?.getTracks().forEach(track => track.stop());
}

function LiveLens({ onPhoto, onPick, retry }: {
  onPhoto: (shot: Snapshot) => void;
  onPick: () => void;
  retry: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const direction = useRef<Reading | undefined>(undefined);
  const [sensor, setSensor] = useState(false);
  const [reading, setReading] = useState<Reading>();
  const aligned = useRef(false);
  // A short buzz once the aim reaches the overhead zone, where supported.
  useEffect(() => {
    const good = !!reading && reading.elevation >= OVERHEAD_DEGREES;
    if (good && !aligned.current) navigator.vibrate?.(25);
    aligned.current = good;
  }, [reading]);
  const zone = !reading ? "" : reading.elevation >= OVERHEAD_DEGREES ? "good" : reading.elevation >= 25 ? "ok" : "low";
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("Menunggu izin kamera…");

  useEffect(() => {
    let active = true;
    void motion.then(allowed => { if (active) setSensor(allowed); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!sensor || error || progress) return;
    const rear = () => {
      const camera = (video.current?.srcObject as MediaStream | null)?.getVideoTracks()[0];
      return camera?.getSettings?.().facingMode === "environment";
    };
    function sample(event: DeviceOrientationEvent) {
      // A laptop or front camera does not look along the phone's rear axis.
      if (!rear()) return;
      const current = freshReading(direction.current, Date.now());
      if (!event.absolute && current?.bearing !== undefined && Date.now() - current.sampledAt < 300) return;
      const next = rearLens(event, Date.now());
      if (next) direction.current = next;
    }
    window.addEventListener("deviceorientationabsolute", sample);
    window.addEventListener("deviceorientation", sample);
    const refresh = window.setInterval(() => setReading(freshReading(direction.current, Date.now())), 250);
    return () => {
      window.removeEventListener("deviceorientationabsolute", sample);
      window.removeEventListener("deviceorientation", sample);
      window.clearInterval(refresh);
    };
  }, [sensor, error, progress]);

  useEffect(() => {
    const el = video.current!;
    let stream: MediaStream | null = null;
    let closed = false;

    function close() {
      closed = true;
      stop(stream);
      el.srcObject = null;
    }

    function interrupt() {
      if (closed) return;
      close();
      setError("Kamera dihentikan. Buka kembali kamera saat Anda siap memotret.");
    }

    function pause() {
      if (document.hidden) interrupt();
    }

    async function open() {
      if (closed) return;
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || !navigator.geolocation) {
        setError("Buka IdentCloud lewat HTTPS di peramban yang mendukung kamera dan lokasi.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
        if (closed) return stop(stream);
        stream.getVideoTracks()[0].onended = interrupt;
        el.srcObject = stream;
        await el.play();
      } catch (e) {
        if (closed) return;
        close();
        setError(e instanceof DOMException && e.name === "NotAllowedError"
          ? "Akses kamera ditolak. Izinkan kamera di pengaturan situs lalu coba lagi."
          : "Kamera tidak dapat dibuka. Pastikan kamera tidak sedang dipakai aplikasi lain.");
        return;
      }
      if (closed) return;
      setProgress("Meminta akses lokasi…");
      try {
        // A permission check only. The photo needs a new reading at shutter time.
        await readLocation();
        if (!closed) setProgress("");
      } catch (e) {
        if (closed) return;
        close();
        setError(e instanceof Error ? e.message : "Lokasi belum terbaca. Coba lagi.");
      }
    }

    document.addEventListener("visibilitychange", pause);
    window.addEventListener("pagehide", interrupt);
    // Avoid a second permission request during React's development remount.
    queueMicrotask(open);
    return () => {
      close();
      document.removeEventListener("visibilitychange", pause);
      window.removeEventListener("pagehide", interrupt);
    };
  }, []);

  function capture() {
    const el = video.current;
    if (!el || progress || error) return;
    setProgress("Menyiapkan foto…");
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1920 / Math.max(el.videoWidth, el.videoHeight));
    canvas.width = Math.round(el.videoWidth * scale);
    canvas.height = Math.round(el.videoHeight * scale);
    try {
      const ctx = canvas.getContext("2d");
      if (!ctx || el.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || Math.min(canvas.width, canvas.height) < 224) {
        setError("Gambar kamera belum jelas atau terlalu kecil. Buka kamera lagi.");
        return;
      }
      const capturedAt = Date.now();
      const reading = freshReading(direction.current, capturedAt);
      ctx.drawImage(el, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(photo => {
        if (video.current !== el) return;
        if (photo?.type === "image/jpeg" && photo.size > 0 && photo.size <= 6 * 1024 * 1024) onPhoto({ photo, capturedAt, reading });
        else setError("Foto gagal dibuat. Coba ambil foto lagi.");
      }, "image/jpeg", 0.94);
    } catch {
      setError("Foto gagal dibuat. Coba ambil foto lagi.");
    } finally {
      stop(el.srcObject as MediaStream | null);
    }
  }

  return <>
    <h2 id="panel-title">Bidik langit</h2>
    <div className="panel-body">
      <div className="live-frame" hidden={!!error}>
        <video ref={video} className="preview live-lens" muted playsInline autoPlay aria-label="Pratinjau kamera" />
        {!progress && <span className="live-target" data-zone={zone} aria-hidden />}
      </div>
      {error ? <p role="alert" className="notice">{error}</p>
        : progress ? <p role="status"><LoaderCircle className="spin" /> {progress}</p>
        : <>
          <p>Letakkan awan di tengah bingkai dan hindari silau matahari. Bidikan yang lebih tegak ke atas memberi hasil lebih akurat.</p>
          <div className="live-tilt" data-good={!!reading && reading.elevation >= 25}>
            {reading && <TiltArc elevation={reading.elevation} />}
            {reading && <meter min={0} max={90} low={25} high={OVERHEAD_DEGREES} optimum={90}
              value={Math.round(Math.max(0, Math.min(90, reading.elevation)))} aria-label="Sudut kamera dari cakrawala" />}
            <p className="fine" aria-live="off">{tiltHint(reading)}</p>
          </div>
        </>}
    </div>
    <div className="panel-actions">
      {error ? <>
        <button className="pill primary" onClick={retry}><RefreshCw />Coba lagi</button>
        <button className="link-button" onClick={onPick}>Pilih foto dari perangkat</button>
      </> : <button disabled={!!progress} className="pill primary" onClick={capture}><Camera />Ambil foto</button>}
    </div>
  </>;
}

function LivePreview({ shot, retake }: { shot: Snapshot; retake: () => void }) {
  const image = useRef<HTMLImageElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController | null>(null);
  const [ready, setReady] = useState(false);
  const [fix, setFix] = useState<LiveFix>();
  const [attempt, setAttempt] = useState(0);
  const [expired, setExpired] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");
  const [result, setResult] = useState<LiveResult>();

  useEffect(() => {
    const url = URL.createObjectURL(shot.photo);
    image.current!.src = url;
    const timer = window.setTimeout(() => setExpired(true), shot.capturedAt + MAX_CAPTURE_AGE_MS - Date.now());
    return () => {
      window.clearTimeout(timer);
      URL.revokeObjectURL(url);
      request.current?.abort();
    };
  }, [shot]);

  useEffect(() => {
    let active = true;
    queueMicrotask(async () => {
      if (!active) return;
      try {
        const position = await readLocation();
        if (!active) return;
        const issue = locationIssue(position, shot.capturedAt);
        if (issue) setError(issue);
        else setFix(position);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "Lokasi belum terbaca. Coba lagi.");
      }
    });
    return () => { active = false; };
  }, [shot, attempt]);

  useEffect(() => {
    if (!progress && (result || error)) {
      body.current?.scrollTo(0, 0);
      title.current?.focus();
    }
  }, [progress, result, error]);

  async function analyze() {
    if (!image.current || !ready || !fix || request.current) return;
    if (Date.now() - shot.capturedAt > MAX_CAPTURE_AGE_MS) return setExpired(true);
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    setError("");
    setProgress(result ? "Memeriksa ulang data di sekitar Anda…" : "Menganalisis foto langit…");
    try {
      const data = await analyzeLive(image.current, { fix, capturedAt: shot.capturedAt }, signal,
        message => { if (!signal.aborted) setProgress(message); }, result?.visual, shot.reading ?? "unknown");
      if (!signal.aborted) setResult(data);
    } catch {
      if (!signal.aborted) setError("Foto belum bisa dianalisis. Periksa koneksi dan coba lagi.");
    } finally {
      request.current = null;
      if (!signal.aborted) setProgress("");
    }
  }

  const findings = progress ? undefined : result;
  const canCheck = !findings || !!findings.unavailable;
  const locating = !fix && !error;
  return <>
    <h2 id="panel-title" ref={title} tabIndex={-1} aria-live="polite">
      {findings ? "Hasil identifikasi" : "Pratinjau foto"}
    </h2>
    <div ref={body} className="panel-body live-review" data-complete={!!findings}>
      {error && <p role="alert" className="notice">{error}</p>}
      <div className="live-shot">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="preview" ref={image} alt="Foto langit dari kamera" onLoad={() => setReady(true)}
          onError={() => setError("Foto tidak dapat dibaca. Ambil ulang foto.")} />
        <p className="fine">Foto · {localTime(shot.capturedAt)}
          {fix && <><br />Lokasi ±{Math.ceil(fix.accuracy).toLocaleString("id-ID")} m · {new Date(fix.timestamp).toLocaleTimeString("id-ID")}</>}
        </p>
      </div>
      {locating && <p role="status"><LoaderCircle className="spin" /> Memperbarui lokasi foto…</p>}
      {!progress && <div className="live-aim">
        <p className="fine">{shot.reading ? "Sudut kamera · " + directionText(shot.reading)
          : "Sudut kamera tidak terbaca. Hasil tetap dicek dengan data di sekitar Anda, tetapi kurang tajam."}</p>
        {shot.reading && distanceExample(shot.reading) && <details><summary>Mengapa sudut penting?</summary>
          <p className="fine">{distanceExample(shot.reading)}</p>
        </details>}
      </div>}
      {findings && <LiveFindings result={findings} />}
      {expired && canCheck && !progress && <p className="notice">Foto sudah lebih dari 15 menit. Ambil foto baru untuk pemeriksaan cuaca.</p>}
    </div>
    <div className="panel-actions">
      {progress ? <p role="status" className="live-progress"><LoaderCircle className="spin" />{progress}</p> : <>
        {canCheck && !expired && fix && ready && <button className="pill primary" onClick={analyze}>
          {findings ? <><RefreshCw />Coba periksa lagi</> : <><ScanLine />{error ? "Coba lagi" : "Analisis foto"}</>}
        </button>}
        {!fix && error && ready && !expired && <button className="pill primary" onClick={() => {
          setError("");
          setAttempt(attempt + 1);
        }}><MapPin />Perbarui lokasi</button>}
        <button className={canCheck && !expired ? "link-button" : "pill primary"} onClick={retake}>
          <Camera />Ambil ulang
        </button>
      </>}
    </div>
  </>;
}

export default function LiveView({ onPick }: { onPick: () => void }) {
  const [attempt, setAttempt] = useState(0);
  const [shot, setShot] = useState<Snapshot>();
  function start() {
    askMotion();
    setShot(undefined);
    setAttempt(attempt + 1);
  }

  if (shot) return <LivePreview shot={shot} retake={start} />;
  if (attempt > 0) return <LiveLens key={attempt} onPhoto={setShot} onPick={onPick} retry={start} />;
  return <>
    <h2 id="panel-title">Identifikasi Langsung</h2>
    <div className="panel-body">
      <h3><Camera />Potret langit sekarang</h3>
      <p>Satu ketukan meminta izin kamera, lokasi, dan sensor gerak. Saat Anda memotret, IdentCloud mencatat waktu, membaca ulang lokasi, dan membaca sudut kamera bila ada sensor. Sudut kamera tetap di perangkat.</p>
      <h3><MapPin />Dicek dengan satelit, BMKG, dan prakiraan</h3>
      <p>Saat Anda memilih analisis, server menerima lokasi yang dibulatkan ke 0,1°, akurasi dan waktu. Dugaan dari foto belum ditampilkan sebelum dicek dengan citra satelit Himawari-9, peringatan dini BMKG, dan prakiraan GFS dari Open-Meteo di sekitar Anda.</p>
      <p className="privacy"><ShieldCheck />Foto dianalisis di perangkat dan tidak disimpan. Analisis pertama mengunduh model sekitar 110 MB.</p>
      <button className="link-button" onClick={onPick}>Unggah dari galeri tanpa lokasi</button>
    </div>
    <div className="panel-actions">
      <button className="pill primary" onClick={start}>Izinkan kamera dan lokasi</button>
    </div>
  </>;
}
