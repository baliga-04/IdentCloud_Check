# Pemeriksaan cuaca Identifikasi Langsung

Saat pengguna menekan **Analisis foto**, peramban memeriksa foto di perangkat. Jika ada kandidat, peramban meminta prakiraan melalui `POST /api/live-weather` dan, bersamaan, pengamatan satelit dan peringatan BMKG melalui `POST /api/live-sky`. Next.js dan Cloudflare Worker menggunakan handler yang sama untuk [cuaca](../lib/live-weather.ts) dan [pengamatan](../lib/live-sky.ts). Validasi bersama ada di [live-http.ts](../lib/live-http.ts). Versi statis tanpa Worker tetap dapat menilai foto saat API tidak tersedia. Jalur galeri dan tombol **Buka kamera** lama tidak memanggil endpoint ini.

## Pemilihan sumber

- **[NOAA GFS Global melalui Open-Meteo](https://open-meteo.com/en/docs/gfs-api)** menyediakan prakiraan per jam untuk titik lintang dan bujur di seluruh dunia. Aplikasi menggunakan pilihan model eksplisit `gfs_global` dengan `cell_selection=nearest`. Resolusi nominal GFS permukaan 0,11° atau sekitar 13 km. Beberapa variabel model, termasuk bidang tekanan, memakai grid 0,25°. Jarak dan luas yang diwakili sel bergantung pada lokasi. Resolusi ini tidak menjamin kondisi tepat di atas kamera.
- **Himawari-9 AHI kanal 13 (10,4 µm) melalui [NASA GIBS](https://nasa-gibs.github.io/gibs-api-docs/)** menyediakan citra inframerah tiap 10 menit dengan resolusi 2 km, tanpa kunci API. Server meminta waktu pemindaian terakhir lewat layanan *Domains* WMTS, lalu potongan PNG lewat WMS `GetMap` untuk kotak sekitar 100 × 100 km di sekitar titik bulat. Warna dikonversi ke suhu puncak awan dengan [colormap resmi layer tersebut](https://gibs.earthdata.nasa.gov/colormaps/v1.3/Clean_Longwave_Infrared_Window_Band.xml), yang tersimpan di [himawari-palette.ts](../lib/himawari-palette.ts). Pemindaian satu jam sebelumnya dipakai untuk tren. Citra visual BMKG di halaman satelitnya tidak dipakai karena tidak menyediakan sampel numerik.
- **[Peringatan dini cuaca BMKG](https://www.bmkg.go.id/)** (nowcasting) tersedia sebagai RSS di `https://www.bmkg.go.id/alerts/nowcast/id`. Tiap butir menautkan berkas CAP 1.2 berisi waktu berlaku, kejadian, uraian dan poligon wilayah. Server hanya mengikuti tautan CAP yang cocok dengan pola `https://www.bmkg.go.id/alerts/nowcast/id/<kode>_alert.xml`, memeriksa apakah titik bulat berada di dalam poligon atau dalam radius 30 km, dan mengembalikan paling banyak tiga peringatan yang masih berlaku pada waktu foto. Permintaan ke BMKG tidak memuat lokasi.
- **[Prakiraan BMKG](https://www.bmkg.go.id/)** per desa memerlukan kode wilayah adm4. Pemetaan titik ke kode itu belum tersedia di aplikasi, dan parameternya tidak mencakup tutupan tiga lapisan, sehingga belum dipakai.

`/api/live-weather` hanya mengembalikan **prakiraan model**. Respons menambahkan suhu udara dan titik embun 2 m bila keduanya tersedia dalam satuan °C. Jika tidak, kedua kolom itu dihilangkan tanpa menggagalkan respons. `/api/live-sky` mengembalikan **pengamatan satelit** dan **peringatan resmi** yang masing-masing dapat gagal sendiri. Tidak ada observasi stasiun, pengukuran tinggi awan, ataupun verifikasi genus dari BMKG. Kecocokan lapisan cuaca mendukung konteks visual secara terbatas. Lihat [definisi variabel Open-Meteo](https://open-meteo.com/en/docs). Tutupan total, rendah, menengah dan tinggi adalah persentase area model pada jam berlaku. Ketiga lapisan bisa tumpang tindih. Presipitasi merupakan akumulasi model dalam milimeter selama satu jam yang berakhir pada jam berlaku. `is_day` menunjukkan kondisi siang menurut penyedia pada jam dan titik grid tersebut.

## Kontrak dan waktu

Kirim JSON `{capturedAt, fix: {latitude, longitude, accuracy, timestamp}}`. Koordinat dibulatkan ke 0,1° di peramban. Akurasi lokasi dalam meter dibulatkan ke atas. Server hanya meneruskan koordinat yang sudah dibulatkan dan parameter prakiraan tetap ke `https://api.open-meteo.com/v1/forecast`. Akurasi, waktu foto dan waktu lokasi tidak diteruskan. Tidak ada foto, alamat IP pengguna atau pengenal akun di payload prakiraan.

Semua timestamp dalam kontrak IdentCloud menggunakan milidetik sejak epoch Unix. Kolom sumber `hourly.time` memakai detik UTC. `receivedAt` menunjukkan waktu server menerima permintaan setelah analisis visual. `fetchedAt` menunjukkan saat respons prakiraan selesai dibaca. `validAt` menunjukkan jam berlaku terdekat ke waktu foto. Jika dua jam sama dekat, pilih jam yang lebih awal. Waktu berlaku dapat berada sesudah waktu foto dan aplikasi menandainya. Respons sumber ini tidak memuat waktu inisialisasi model. Umur siklus GFS aktual tidak dapat dipastikan dari tiga timestamp tersebut. Jam perangkat, kamera dan lokasi peramban bisa dimanipulasi.

Batas berikut adalah keputusan operasional. Ubah [konfigurasi bersama](../lib/live-contract.ts) lalu bangun ulang kedua target.

| Kontrol | Nilai dan tindakan |
| --- | --- |
| Lokasi | Maksimal 1.000 m dan selisih waktu lokasi terhadap foto maksimal 60 detik. Tampilkan peringatan saat ketelitian melebihi 250 m. |
| Foto | Maksimal 15 menit pada saat permintaan, termasuk upaya ulang. Tolak foto atau lokasi lebih dari 60 detik di masa depan menurut jam server. |
| Prakiraan | Minta 2 jam sebelumnya dan 3 jam mulai jam kini. Tolak selisih lebih dari 35 menit terhadap foto dan beri peringatan sejak 20 menit. Tolak jarak lebih dari 30 km dari titik yang dibulatkan ke grid sumber. Jarak dihitung dengan rumus haversine. |
| Kualitas | Periksa tanggal UTC per jam, koordinat grid, panjang deret, satuan, angka hingga, tutupan 0–100%, presipitasi nonnegatif dan status siang 0 atau 1. Nilai kosong tidak dianggap nol. |
| Batas waktu | 6 detik di server termasuk menerima badan permintaan dan membaca respons. Peramban menyediakan 8 detik termasuk perjalanan jaringan. |
| Privasi | Maksimal 512 byte JSON masuk dan 16 KiB JSON dari penyedia. Wajib berasal dari situs yang sama. HTTPS untuk publik, HTTP terbatas ke loopback saat pengembangan. Tujuan tetap tanpa pengalihan. Semua respons handler memakai `private, no-store`. |

Memori instans menampung paling banyak 128 entri prakiraan pada kunci titik yang dibulatkan dan jam berlaku. Masa pakai 5 menit. Entri kedaluwarsa dibuang saat permintaan valid berikutnya. Waktu permintaan dan peringatan akurasi dihitung ulang untuk tiap pengguna. Kesalahan tidak disimpan. Handler membatasi satu instans ke 60 permintaan per menit, 6 proses serentak dan 5.000 panggilan penyedia per 24 jam. Beberapa replika, pergantian proses dan isolat Worker memiliki penghitung masing-masing. Pasang kuota terpusat untuk trafik publik besar.

Respons 422 menandakan waktu, lokasi, atau prakiraan tidak sesuai. Respons 429 menandakan batas pemakaian. Respons 502 atau 504 menandakan layanan gagal atau tenggat habis. Pengguna tetap menerima hasil foto berlabel dan dapat mengulang pemeriksaan cuaca selagi foto memenuhi batas waktu. Tidak ada penggantian otomatis dengan lokasi IP atau data contoh.

## Endpoint pengamatan

`POST /api/live-sky` menerima isi yang sama persis dengan `/api/live-weather` dan menerapkan pemeriksaan asal, ukuran, waktu dan lokasi yang sama. Respons berisi `receivedAt`, `warnings`, serta opsional `satellite` dan `bmkg`. Jika keduanya gagal, respons bernilai 502 atau 504.

| Bagian | Isi |
| --- | --- |
| `satellite` | `observedAt` (waktu pemindaian), `fetchedAt`, `source`, `url` Worldview, `rings` untuk cincin 0–10, 10–25 dan 25–50 km. Tiap cincin memuat jumlah piksel, persentase lima kelas suhu, median dan suhu terdingin dalam °C. `trend` opsional membandingkan cincin ≤25 km dengan pemindaian 60 menit sebelumnya. |
| `bmkg` | `checkedAt`, `source`, `url`, dan `alerts` berisi kejadian, judul, uraian (dipotong 700 karakter), `effective`, `expires`, `distanceKm` (0 bila di dalam poligon), tautan CAP dan tautan infografis opsional dari `nowcasting.bmkg.go.id`. |

| Kontrol | Nilai |
| --- | --- |
| Cakupan | Satelit hanya bila titik berada dalam sekitar 70° dari titik subsatelit 140,7° BT. Pemindaian harus paling lama 3 jam sebelum foto. GIBS kadang sudah mencantumkan pemindaian yang pikselnya belum masuk untuk wilayah tertentu. Dalam kasus itu server mundur 10 menit, paling jauh 30 menit. |
| Ukuran | Domain WMTS maksimal 32 KiB, PNG maksimal 256 KiB dan 65.536 piksel, RSS 512 KiB, tiap CAP 1 MiB. Paling banyak 30 berkas CAP dari 6 jam terakhir, 6 serentak. |
| Batas waktu | 8 detik di server, 10 detik di peramban. Permintaan berjalan sejajar dengan prakiraan. |
| Cache instans | Waktu pemindaian 2 menit, ringkasan cincin per titik dan waktu maksimal 128 entri (pemindaian kosong dicoba ulang setelah 2 menit), RSS 3 menit, CAP sampai satu jam setelah kedaluwarsa (maksimal 256). |
| Validasi peramban | [live-client.ts](../lib/live-client.ts) membuang bagian respons yang waktunya, persentase, suhu, sumber atau tautannya tidak sesuai. |

Atribusi sumber ditampilkan pada hasil. NASA GIBS menyediakan citra secara terbuka. Peringatan BMKG ditampilkan apa adanya dengan tautan ke berkas resminya.

## Konfigurasi dan pengujian

API terbuka digunakan untuk proyek edukasi **nonkomersial** sesuai [ketentuan Open-Meteo](https://open-meteo.com/en/terms). Atribusi NOAA GFS dan tautan Open-Meteo tersedia pada hasil. Pantau gabungan seluruh instans agar tetap di bawah batas penyedia, termasuk 600 panggilan per menit, 5.000 per jam, 10.000 per hari dan 300.000 per bulan. Untuk penggunaan komersial, siapkan langganan dan adapter server khusus sebelum penerbitan. Adapter saat ini tidak memiliki kunci, mode berbayar atau URL yang dapat diganti pengguna.

Jalankan `npm run dev` untuk Next.js di loopback. Untuk Next.js publik, isi `APP_ORIGIN` dengan asal HTTPS terverifikasi dan teruskan header Host melalui proksi. Pada Worker, origin berasal dari URL permintaan. Tidak diperlukan token cuaca untuk pengujian. Jalankan `node --import tsx --test tests/live-weather.test.ts tests/live-sky.test.ts` untuk pengujian dengan data sintetis terpisah dari aplikasi.

Uji integrasi langsung pada 21 Desember 2026 memanggil handler POST Next.js dengan titik contoh di Lampung. Server menerima permintaan pukul 10.16.39 WIB dan selesai membaca data pada 10.16.40 WIB. Respons HTTP 200 memuat prakiraan berlaku 10.00 WIB dengan jarak grid 7,8 km dari titik contoh. Uji ini memverifikasi koneksi dan waktu berlaku data dari Open-Meteo. Uji ini tidak mengukur akurasi klasifikasi atau menjamin ketersediaan layanan pada waktu lain.

Uji integrasi langsung pada 23 Desember 2026 memanggil handler `/api/live-sky` dengan titik contoh di Lampung (−5,4; 105,3) sekitar pukul 12.10 WIB. Respons HTTP 200 tiba dalam 3,8 detik. Pemindaian Himawari-9 terakhir bertanda 11.40 WIB. Ketiga cincin didominasi puncak awan sekitar 0 °C, dan puncak terdingin dalam 25 km turun 3,4 °C dalam satu jam. Peringatan BMKG "Hujan Lebat disertai Petir di Lampung" terdeteksi 2,4 km dari titik contoh, berlaku hingga 14.00 WIB. Uji ini memverifikasi koneksi, pembacaan colormap dan poligon. Uji ini tidak mengukur akurasi identifikasi.
