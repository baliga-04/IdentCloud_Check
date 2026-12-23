import { ArrowLeft, ArrowUpRight, Camera, Cpu, Database, Lock, Satellite, ShieldAlert, Sparkles } from "lucide-react";
import { asset } from "@/lib/base";

// The "Tentang" page, shown at #tentang. Figures come from docs/verification.md.
export default function AboutPage() {
  return <article className="wrap about" aria-labelledby="about-title">
    <a className="back" href="#identifikasi"><ArrowLeft />Kembali ke beranda</a>
    <p className="mono kicker">Tentang IdentCloud</p>
    <h1 id="about-title" className="disp">Belajar membaca langit, satu foto setiap kali.</h1>
    <p className="lede">IdentCloud adalah proyek edukasi untuk mengenali sepuluh genus awan dari foto. Aplikasi ini menebak jenis awan, lalu mengeceknya dengan citra satelit, peringatan dini BMKG dan prakiraan cuaca di sekitar pemotret sebelum memberi jawaban.</p>

    <section aria-labelledby="about-how">
      <h2 id="about-how" className="disp">Cara kerjanya</h2>
      <ol className="about-steps">
        <li><Camera /><div><h3>Potret langit</h3><p>Foto diambil dari kamera atau galeri. Saat memakai Identifikasi Langsung, aplikasi juga membaca lokasi dan sudut kamera dari sensor ponsel.</p></div></li>
        <li><Cpu /><div><h3>Model menebak di perangkat</h3><p>Model SigLIP 2 dan pengklasifikasi IdentCloud berjalan di peramban dengan ONNX Runtime Web. Foto tidak dikirim ke server.</p></div></li>
        <li><Satellite /><div><h3>Dicek dengan data sekitar</h3><p>Tiap jenis awan punya ketinggian khas. Dengan sudut kamera, ketinggian itu menjadi perkiraan jarak berbentuk cincin di sekeliling Anda. Suhu puncak awan dari Himawari-9 di cincin itu, peringatan BMKG dan prakiraan GFS lalu menaikkan atau menurunkan tiap dugaan.</p></div></li>
        <li><Sparkles /><div><h3>Jawaban dengan alasan</h3><p>Hasil tampil dengan label Yakin, Cukup yakin atau Ragu, satu kalimat alasan, dan dugaan awal foto bila jawabannya berubah.</p></div></li>
      </ol>
    </section>

    <section aria-labelledby="about-data">
      <h2 id="about-data" className="disp">Sumber data</h2>
      <ul className="about-cards">
        <li><Satellite /><h3>Himawari-9 via NASA GIBS</h3><p>Citra inframerah kanal 13 setiap 10 menit, resolusi 2 km, tersedia sekitar 40–60 menit setelah pemindaian.</p></li>
        <li><ShieldAlert /><h3>Peringatan dini BMKG</h3><p>Peringatan nowcasting resmi dalam format CAP, diperiksa terhadap wilayah dalam radius 30 km.</p></li>
        <li><Database /><h3>NOAA GFS via Open-Meteo</h3><p>Prakiraan tutupan awan per lapisan, hujan, suhu dan titik embun untuk memperkirakan dasar awan.</p></li>
      </ul>
    </section>

    <section aria-labelledby="about-privacy">
      <h2 id="about-privacy" className="disp">Privasi</h2>
      <p><Lock className="inline" />Foto dianalisis di perangkat dan tidak disimpan. Untuk pengecekan, server hanya menerima lokasi yang dibulatkan ke 0,1° (sekitar 11 km), akurasi lokasi dan waktu foto. Sudut kamera tetap di perangkat. Jurnal awan hanya tersimpan di peramban Anda.</p>
    </section>

    <section aria-labelledby="about-limits">
      <h2 id="about-limits" className="disp">Keterbatasan</h2>
      <p>Pada 667 foto uji, tebakan pertama model cocok untuk 343 foto (51,4%), dan label benar masuk dua tebakan teratas pada 473 foto. Pengecekan dengan data sekitar memakai bobot dari pengetahuan meteorologi dan belum diuji dengan foto berlabel ahli. Satu foto bisa memuat beberapa jenis awan, dan awan bergerak sementara citra satelit tertinggal hampir satu jam.</p>
      <p className="about-note">Gunakan IdentCloud untuk belajar. Untuk peringatan cuaca, ikuti informasi resmi BMKG.</p>
    </section>

    <section aria-labelledby="about-credits">
      <h2 id="about-credits" className="disp">Kredit</h2>
      <p>Model SigLIP 2 Base berlisensi Apache 2.0. Foto katalog berasal dari berbagai fotografer dengan lisensi terbuka.</p>
      <div className="about-links">
        <a href={asset("/credits.txt")}>Kredit foto<ArrowUpRight /></a>
        <a href={asset("/apache-2.0.txt")}>Lisensi Apache 2.0<ArrowUpRight /></a>
        <a href="https://github.com/baliga-04/IdentCloud_Check" target="_blank" rel="noopener noreferrer">Kode sumber di GitHub<ArrowUpRight /></a>
      </div>
    </section>
  </article>;
}
