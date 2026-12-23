"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  ArrowUp, ArrowUpRight, BookOpen, Camera, CircleHelp, CloudSun, Columns2,
  Download, Focus, GraduationCap, ImageUp, LoaderCircle, Menu, ScanEye, ScanLine, Sun, Upload, X,
} from "lucide-react";
import { catalog, type Cloud } from "@/lib/catalog";
import CameraView from "@/components/CameraView";
import LiveView from "@/components/LiveView";
import PhotoView, { Features } from "@/components/PhotoView";
import Dialog from "@/components/Dialog";
import Compare from "@/components/Compare";
import Quiz from "@/components/Quiz";
import Offline from "@/components/Offline";
import Journal from "@/components/Journal";
import type { Analysis } from "@/lib/contract";
import { asset } from "@/lib/base";
import SkyCard from "@/components/SkyCard";
import Logo from "@/components/Logo";
import Readouts from "@/components/Readouts";
import AltitudeCatalog from "@/components/AltitudeCatalog";
import AboutPage from "@/components/AboutPage";
import CatalogPage from "@/components/CatalogPage";
import { TimeSwitch, useSkyTime } from "@/components/SkyTime";

type Panel = "camera" | "live" | "guide" | "about" | "example" | { photo: File; id: number; reference?: Cloud } | { error: string };
const groups = ["Semua", "Tinggi", "Menengah", "Rendah", "Vertikal"] as const;
const photoUrl = (cloud: Cloud) => asset("/clouds/" + cloud.name.toLowerCase() + ".webp");

type Draft = { photo: File; analysis: Analysis; area?: string };

function Brand() {
  return <a className="brand" href="#identifikasi"><Logo />IdentCloud</a>;
}

function About({ onPick, guide, roboflow }: { onPick: () => void; guide: boolean; roboflow: boolean }) {
  return (
    <>
      <h2 id="panel-title">{guide ? "Panduan foto" : "Cara kerja"}</h2>
      <div className="panel-body">
      {guide ? (
        <>
          <h3><Sun />Pilih cahaya yang merata</h3>
          <p>Hindari silau. Posisikan matahari di belakang Anda saat memotret.</p>
          <h3><CloudSun />Isi bingkai dengan langit</h3>
          <p>Masukkan bentuk utuh awan. Sisakan sedikit ruang di sekelilingnya dan kurangi bangunan atau pepohonan.</p>
          <h3><Focus />Pastikan tepi awan terlihat</h3>
          <p>Bersihkan lensa, tahan kamera tetap stabil, dan gunakan foto asli tanpa filter.</p>
        </>
      ) : (
        <>
          <h3>1. Pilih satu foto langit</h3>
          <p>Pilih foto dari galeri atau izinkan kamera. {process.env.NEXT_PUBLIC_BROWSER_INFERENCE === "1" ? "Foto dianalisis di perangkat Anda. Analisis pertama mengunduh model sekitar 110 MB." : "Foto tetap di perangkat sampai Anda memulai analisis. Secara bawaan, hanya server IdentCloud yang memproses foto, tanpa menyimpannya."}</p>
          {roboflow && <p>Roboflow adalah layanan eksternal opsional. Jika Anda mencentang persetujuan lalu memilih “Analisis via Roboflow”, server meneruskan salinan foto tanpa metadata. Kebijakan data Roboflow berlaku atas salinan itu.</p>}
          <h3>2. Periksa perkiraan genus</h3>
          <p>Model membandingkan pola visual dengan sepuluh genus awan. Jika cirinya samar atau beberapa genus tampak bertumpuk, IdentCloud bisa menahan perkiraan dan menampilkan pilihan untuk dibandingkan.</p>
          <p>Centang <strong>Mode ketat</strong> di pratinjau untuk mengurangi tebakan. Mode ini lebih sering menahan jawaban. Skor model belum menunjukkan peluang benar, jadi hasil tampil tanpa persentase.</p>
          <h3>3. Cocokkan cirinya</h3>
          <p>Genus adalah kelompok utama awan. Spesies membedakan bentuk dalam satu genus. Foto saja tidak cukup untuk memastikan spesies atau ketinggian.</p>
          <h3>4. Catat pengamatan</h3>
          <p>Pilih Simpan ke jurnal untuk menambahkan koreksi, waktu dan lokasi. Jurnal hanya ada di peramban ini. Ekspor salinannya sebelum menghapus data situs.</p>
          <p className="fine">Gunakan untuk belajar mengenali langit. Untuk peringatan cuaca, ikuti informasi resmi BMKG.</p>
        </>
      )}
      </div>
      <div className="panel-actions"><button className="pill primary" onClick={onPick}><Upload />Unggah foto</button></div>
    </>
  );
}

export default function Home() {
  const inBrowser = process.env.NEXT_PUBLIC_BROWSER_INFERENCE === "1";
  const [practice, setPractice] = useState<string[]>([]);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [detail, setDetail] = useState<Cloud | null>(null);
  const [tool, setTool] = useState<"quiz" | "offline" | null>(null);
  const [journal, setJournal] = useState<{draft?: Draft} | null>(null);
  const [comparison, setComparison] = useState<{names: string[]; photo?: File} | null>(null);
  const compare = (names: string[], photo?: File) => setComparison({names, photo});
  const [filter, setFilter] = useState<typeof groups[number]>("Semua");
  const [menu, setMenu] = useState(false);
  const [drag, setDrag] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const pending = useRef<AbortController | null>(null);
  const nextId = useRef(0);
  const entries = catalog.filter((cloud) => filter === "Semua" || cloud.level === filter);
  const sky = useSkyTime();
  // #tentang shows the About page; every other address shows the home page.
  // #katalog and #awan-<genus> show the Katalog page.
  const [view, setView] = useState<"home" | "tentang" | "katalog">("home");
  useEffect(() => {
    const follow = () => {
      const hash = location.hash;
      const next = hash === "#tentang" ? "tentang" : hash === "#katalog" || hash.startsWith("#awan-") ? "katalog" : "home";
      setView(previous => {
        if (previous !== next) window.scrollTo({ top: 0 });
        return next;
      });
      // The section exists only after the Katalog page renders, so wait a moment before scrolling.
      if (hash.startsWith("#awan-")) window.setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView(), 80);
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);
  // Panels only open in response to a user action after hydration.
  const roboflow = !!panel && document.body.dataset.roboflow === "yes";

  useEffect(() => {
    // Opening a dropped file in the same tab would discard an in-progress analysis.
    const preventFileNavigation = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
    };
    window.addEventListener("drop", preventFileNavigation);
    window.addEventListener("dragover", preventFileNavigation);
    return () => {
      window.removeEventListener("drop", preventFileNavigation);
      window.removeEventListener("dragover", preventFileNavigation);
    };
  }, []);

  function close() {
    pending.current?.abort();
    setPanel(null);
  }

  function pick() {
    fileInput.current?.click();
  }

  function receive(file: File, reference?: Cloud) {
    // A few mobile galleries omit the MIME type. The server still checks the file contents.
    if (!file.type || file.type === "application/octet-stream" || file.type === "image/jpg") {
      const type = /\.jpe?g$/i.test(file.name) ? "image/jpeg"
        : /\.png$/i.test(file.name) ? "image/png"
        : /\.webp$/i.test(file.name) ? "image/webp" : "";
      if (type) file = new File([file], file.name, { type });
    }
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setPanel({ error: "Format belum didukung. Pilih foto JPG, PNG, atau WebP." });
    } else if (file.size > 8 * 1024 * 1024 || !file.size) {
      setPanel({ error: file.size ? "Ukuran foto melebihi 8 MB. Pilih foto yang lebih kecil." : "Berkas kosong. Pilih foto lain." });
    } else {
      setPanel({ photo: file, id: ++nextId.current, reference });
    }
  }

  async function example(cloud: Cloud) {
    setDetail(null);
    setPanel("example");
    const controller = new AbortController();
    pending.current = controller;
    const timeout = setTimeout(() => controller.abort("timeout"), 12_000);
    try {
      const response = await fetch(photoUrl(cloud), { signal: controller.signal });
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      if (!controller.signal.aborted) receive(new File([blob], cloud.name + ".webp", { type: blob.type }), cloud);
    } catch {
      if (!controller.signal.aborted || controller.signal.reason === "timeout") {
        setPanel({ error: "Contoh foto gagal dimuat. Periksa koneksi atau pilih foto sendiri." });
      }
    } finally {
      clearTimeout(timeout);
    }
  }

  function picker() {
    return <input type="file" ref={fileInput} hidden accept="image/jpeg,image/png,image/webp"
      aria-label="Pilih berkas foto" onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) receive(file);
      }} />;
  }

  return (
    <>
      <a className="skip" href="#unggah">Langsung ke unggah foto</a>
      {!panel && picker()}
      <div className="wrap topbar">
        <header onKeyDown={(event) => {
          if (event.key === "Escape" && menu) { setMenu(false); menuButton.current?.focus(); }
        }} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setMenu(false); }}>
          <Brand />
          <button ref={menuButton} aria-expanded={menu} aria-controls="navigation" className="menu"
            aria-label={menu ? "Tutup menu" : "Buka menu"} onClick={() => setMenu(!menu)}>
            {menu ? <X /> : <Menu />}
          </button>
          <nav id="navigation" aria-label="Utama" className={menu ? "open" : ""}
            onClick={(event) => {
              if (menu && (event.target as Element).closest("button")) menuButton.current?.focus();
              setMenu(false);
            }}>
            <a href="#identifikasi" className={view === "home" ? "current" : undefined}>Identifikasi</a>
            <a href="#katalog" className={view === "katalog" ? "current" : undefined}>Katalog awan</a>
            <a href="#tentang" className={view === "tentang" ? "current" : undefined}>Tentang</a>
            <a href="https://baliga-04.github.io/website/" target="_blank" rel="noopener noreferrer" className="weather-link">Peta Cuaca<ArrowUpRight /></a>
            <button onClick={() => setPanel("about")}>Cara kerja</button>
            <button className="guide" onClick={() => setPanel("guide")}><CircleHelp />Panduan foto</button>
          </nav>
        </header>
      </div>
      {view === "tentang" ? <main><AboutPage /></main>
        : view === "katalog" ? <main><CatalogPage onTry={example} onCompare={names => compare(names)} /></main> : <main>
        <section className="hero" id="identifikasi" aria-labelledby="title"
          onDragOver={(event) => { event.preventDefault(); if (event.dataTransfer.types.includes("Files")) setDrag(true); }}
          onDragLeave={(event) => { if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDrag(false); }}
          onDrop={(event) => {
            event.preventDefault();
            setDrag(false);
            if (event.dataTransfer.files.length === 1) receive(event.dataTransfer.files[0]);
            else setPanel({ error: "Pilih satu berkas foto untuk setiap analisis." });
          }}>
          <div className="wrap hero-grid">
            <div className="intro">
              <TimeSwitch {...sky} />
              <h1 id="title" className="disp">Awan apa di atasmu sekarang?</h1>
              <p>Potret atau unggah foto langit. IdentCloud menebak jenis awannya, lalu mencocokkan dengan citra satelit Himawari dan peringatan BMKG di sekitarmu.</p>
              <div className="actions">
                <button id="unggah" className="pill primary" onClick={pick}><Upload />Unggah foto</button>
                <button className="pill outline" onClick={() => setPanel("camera")}><Camera />Buka kamera</button>
              </div>
              <small><span>atau seret foto ke sini <b>·</b> </span>JPG, PNG, WebP hingga 8 MB</small>
            </div>
            <SkyCard onDetail={() => setDetail(catalog.find((cloud) => cloud.name === "Cumulus")!)} />
          </div>
          {drag && <div className="drop"><ImageUp />Lepaskan foto di sini</div>}
        </section>
        <Readouts />

        <section className="wrap shortcuts" aria-label="Alat pengamatan">
          <button className="live-entry" onClick={() => setPanel("live")}>
            <ScanEye aria-hidden />
            <span>Identifikasi Langsung<small>Kamera dan prakiraan cuaca</small></span>
          </button>
          <button onClick={() => compare([])}><Columns2 />Bandingkan awan</button>
          <button onClick={() => setJournal({})}><BookOpen />Jurnal awan</button>
          <button onClick={() => { setPractice([]); setTool("quiz"); }}><GraduationCap />Kuis awan</button>
          {inBrowser && <button onClick={() => setTool("offline")}><Download />Mode offline</button>}
        </section>
        <section id="sekilas-katalog" className="wrap catalog" aria-labelledby="catalog-title">
          <div className="catalog-head">
            <div>
              <h2 id="catalog-title" className="disp">Katalog awan</h2>
              <p className="catalog-lede">Disusun menurut ketinggian. Semakin ke atas, semakin tinggi lapisannya.</p>
              <a className="see-all" href="#katalog">Lihat katalog lengkap<ArrowUpRight /></a>
            </div>
            <div className="filters" role="group" aria-label="Saring kelompok awan">
              {groups.map((item) => (
                <button key={item} className="chip" aria-pressed={item === filter} onClick={() => setFilter(item)}>{item}</button>
              ))}
            </div>
          </div>
          <p className="sr-only" role="status">{entries.length} genus ditampilkan</p>
          <AltitudeCatalog filter={filter} onDetail={setDetail} />
          <p className="legend">Tinggi, menengah, dan rendah mengacu pada lapisan tempat awan biasanya terbentuk di daerah tropis. Kelompok vertikal mencakup awan yang dapat tumbuh melintasi beberapa lapisan.</p>
        </section>
      </main>}
      <footer className="wrap">
        <Brand />
        <a href="#tentang">Tentang</a>
        <a href={asset("/credits.txt")}>Kredit foto</a>
        <a href="#identifikasi">Ke atas<ArrowUp /></a>
      </footer>

      {panel && (
        <Dialog key={typeof panel === "string" ? panel : "photo" in panel ? panel.id : "error"} close={close}>
          {picker()}
          {panel === "camera" && <CameraView onPhoto={receive} onPick={pick} />}
          {panel === "live" && <LiveView onPick={pick} />}
          {(panel === "guide" || panel === "about") && <About onPick={pick} guide={panel === "guide"} roboflow={roboflow} />}
          {panel === "example" && <h2 id="panel-title" role="status"><LoaderCircle className="spin" /> Memuat contoh…</h2>}
          {typeof panel === "object" && ("photo" in panel
            ? <PhotoView photo={panel.photo} reference={panel.reference} roboflow={roboflow} onPick={pick} onDetail={setDetail}
                onCompare={compare} onSave={(photo,analysis,area) => setJournal({draft:{photo,analysis,area}})} />
            : <>
                <h2 id="panel-title">Foto belum bisa diproses</h2>
                <div className="panel-body"><p role="alert">{panel.error}</p></div>
                <div className="panel-actions"><button className="pill primary" onClick={pick}><Upload />Pilih foto lain</button></div>
              </>)}
        </Dialog>
      )}
      {detail && (
        <Dialog close={() => setDetail(null)} title="cloud-title">
          <span className="eyebrow">{detail.level === "Vertikal" ? "Tumbuh vertikal" : "Awan " + detail.level.toLowerCase()}</span>
          <h2 id="cloud-title">{detail.name}</h2>
          <div className="panel-body">
            <Image unoptimized className="detail-photo" src={photoUrl(detail)} alt={detail.description} width={720} height={480} />
            <p>{detail.detail}</p>
            <h3>Ciri visual</h3>
            <Features cloud={detail} />
          </div>
          <div className="panel-actions">
            <button className="link-button" onClick={() => compare([detail.name])}><Columns2 />Bandingkan</button>
            {panel ? <button className="link-button" onClick={() => setDetail(null)}>Kembali ke hasil</button>
              : <button className="pill primary" onClick={() => example(detail)}><ScanLine />Coba foto ini</button>}
          </div>
        </Dialog>
      )}
      {tool === "quiz" && <Dialog close={() => setTool(null)} title="quiz-title" variant="quiz">
        <Quiz onCompare={compare} practice={practice} />
      </Dialog>}
      {inBrowser && tool === "offline" && <Dialog close={() => setTool(null)}><Offline /></Dialog>}
      {journal && <Dialog close={() => setJournal(null)} title="journal-title" variant="journal">
        <Journal draft={journal.draft} onClose={() => setJournal(null)} onCompare={compare} />
      </Dialog>}
      {comparison && <Dialog close={() => setComparison(null)} title="compare-title" variant="compare">
        <Compare {...comparison} onQuiz={tool === "quiz" ? undefined : pair => {
          setComparison(null);
          setPractice(pair);
          setTool("quiz");
        }} />
      </Dialog>}
    </>
  );
}
