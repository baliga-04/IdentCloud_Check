# Identifikasi Langsung

## Cara mencoba

1. Buka beranda. Pilih **Identifikasi Langsung** di bawah foto langit. **Unggah foto** dan **Buka kamera** tetap menjalankan alur lama tanpa pemeriksaan cuaca atau izin lokasi.
2. Baca penjelasan lalu tekan **Izinkan kamera dan lokasi**. Ketukan yang sama meminta izin sensor gerak pada peramban yang memerlukannya, misalnya Safari iOS. Arahkan bagian tengah bingkai ke awan dan hindari matahari langsung. Indikator sudut di bawah kamera menunjukkan elevasi dan saran singkat. Indikator ini tidak pernah mengunci tombol foto.
3. Tekan **Ambil foto**. Kamera berhenti sesudah pemotretan. Peramban meminta lokasi baru. Pratinjau menampilkan sudut kamera saat memotret, atau keterangan bahwa sudut tidak terbaca. Tidak ada pilihan arah manual. Pilih **Ambil ulang** untuk mengganti foto.
4. Tekan **Analisis foto**. Pada penggunaan pertama peramban mungkin perlu mengunduh sekitar 110 MB aset model. Nama awan hanya muncul sesudah pengecekan dengan satelit, BMKG dan prakiraan selesai atau dinyatakan tidak tersedia. Foto yang kurang layak dapat ditolak sebelum permintaan data dilakukan.
5. Baca jawaban akhir, label **Yakin**, **Cukup yakin** atau **Ragu**, dan alasan satu kalimat. Jika jawaban berbeda dari dugaan awal foto, hal itu disebutkan. Kartu **Kondisi awan menurut satelit & BMKG** merangkum peringatan dini, suhu puncak awan di sekitar Anda, perubahannya dalam satu jam, dan prakiraan hujan. Buka **Bagaimana hasil ini dicek?** untuk skor sebelum dan sesudah pengecekan. Jika penyedia gagal, **Coba periksa lagi** mengulangi permintaan tanpa menghitung ulang prediksi foto. Setelah 15 menit, ambil foto baru.

## Arah pandang dan jarak

Posisi perangkat adalah lokasi pengamat. Satu foto tanpa ketinggian atau pengukuran pembanding tidak menentukan jarak absolut awan. Untuk bagian awan yang tepat di tengah foto, pendekatan bidang datar memberi jarak mendatar `d = h / tan(e)` dengan `h` berupa tinggi relatif terhadap kamera dan `e` elevasi di atas cakrawala. Awan berbeda bisa memenuhi garis pandang yang sama.

| Elevasi kamera | Jika tinggi 1 km | Jika tinggi 10 km | Keputusan |
| --- | ---: | ---: | --- |
| 20° | 2,7 km | 27,5 km | Cincin satelit jauh, bobot satelit 0,5 |
| 45° | 1 km | 10 km | Cincin satelit sesuai genus, bobot 0,8 |
| 70° | 0,36 km | 3,64 km | Cincin terdekat, bobot penuh. Pemeriksaan lapisan GFS boleh menilai kecocokan |
| 90° | 0 km | 0 km | Arah mata angin tidak terdefinisi |

Angka pada tabel adalah contoh geometri untuk sumbu lensa. Aplikasi tidak mengukur `h` dan tidak menggeser koordinat ke lokasi awan rekaan. Sebagai gantinya, setiap genus diperlakukan sebagai hipotesis dengan rentang tinggi khasnya. Rentang itu, bersama elevasi, memberi pita jarak di sekeliling pemotret. Karena pita berbentuk cincin, kompas tidak diperlukan. Data satelit di cincin itu lalu diperiksa. Rinciannya ada di [batas ilmiah](live-science.md#penyesuaian-dengan-data-di-sekitar-pemotret). Batas 70° untuk pemeriksaan lapisan GFS tetap merupakan keputusan konservatif yang belum dikalibrasi dengan pengamatan lapangan.

- [Perhitungan arah](../lib/live-direction.ts) memakai arah sumbu kamera belakang menurut [W3C, lampiran A.1](https://www.w3.org/TR/orientation-event/#worked-example). Lensa harus dikenali sebagai `environment`. Peramban dapat [meminta izin sensor melalui tindakan pengguna](https://developer.mozilla.org/en-US/docs/Web/API/DeviceOrientationEvent/requestPermission_static).
- Aplikasi hanya memakai bacaan yang diterima dalam 2 detik sebelum pemotretan. Kompas memerlukan orientasi absolut dan proyeksi horizontal yang cukup. Arah mata angin disembunyikan pada elevasi absolut 85° atau lebih. Galat sensor dan gangguan magnetik tetap mungkin terjadi.
- Jika tidak ada sensor yang sesuai, sudut dianggap tidak diketahui. Satelit lalu diperiksa di seluruh radius 50 km dengan bobot lebih kecil, dan label tertinggi dibatasi pada **Cukup yakin**. Hal yang sama berlaku untuk bidikan di bawah 25°. Pemeriksaan lapisan GFS untuk bidikan yang tidak hampir tegak tetap menghasilkan **Belum dapat memvalidasi**.
- Kamera virtual, jam perangkat, arah pilihan pengguna dan koordinat dapat dimanipulasi. Waktu server merekam penerimaan permintaan cuaca. Fitur ini tidak membuktikan lokasi atau waktu foto.

## Arsitektur dan privasi

[LiveView](../components/LiveView.tsx) mengambil gambar kamera dengan `getUserMedia`. Peramban membuat JPEG dari kanvas dengan sisi terpendek minimal 224 piksel, sisi terpanjang maksimal 1.920 piksel, maksimal 3.686.400 piksel dan 6 MiB. Lokasi dan jam tidak dibaca dari EXIF. [Pengendali analisis](../lib/live-client.ts) menjalankan [analisis visual](live-science.md) di peramban, baik melalui Next.js maupun Worker. Tidak ada panggilan ke Roboflow pada jalur ini. Objek foto, prediksi awal, arah dan lokasi lengkap hanya berada dalam memori panel. Menutup panel menghentikan kamera, melepaskan URL foto dan membatalkan permintaan yang sedang berjalan.

Hanya titik yang dibulatkan ke 0,1°, akurasi dalam meter, waktu lokasi dan waktu foto yang dikirim dalam isi POST ke `/api/live-weather` dan `/api/live-sky`. Isi kedua permintaan sama. Pembulatan tetap mengungkap perkiraan wilayah. [Server cuaca](../lib/live-weather.ts) mengambil prakiraan GFS dengan titik bulat dan parameter tetap. [Server pengamatan](../lib/live-sky.ts) meminta potongan citra Himawari-9 ke NASA GIBS dengan kotak di sekitar titik bulat, serta daftar peringatan BMKG yang sama untuk semua pengguna. BMKG tidak menerima lokasi. Sudut kamera tetap di perangkat dan dipakai di peramban untuk penyesuaian. Tidak ada inferensi di penyedia data. Lihat [kontrak, parameter, perbandingan sumber dan batas kuota](live-weather.md), [kebijakan privasi dan pengujian](security-live.md), serta [aturan pemeriksaan silang](live-science.md).

Batas kualitas dan waktu dapat diubah di [live-contract.ts](../lib/live-contract.ts) sebelum build. Pembacaan lokasi meminta `maximumAge: 0`, akurasi tinggi dan tenggat 12 detik. Akurasi harus positif dan maksimal 1.000 m. Selisih antara waktu lokasi dan waktu foto maksimal 60 detik. Ambil foto baru bila jendela ini telah terlewati. Proses visual menggunakan sinyal pembatalan setelah 180 detik. Komputasi WASM yang sedang berjalan dapat selesai lebih dahulu sebelum pembatalan diproses. Tenggat cuaca 6 detik di server dan 8 detik di peramban.

## Menjalankan dan menguji di Windows

Gunakan Node.js sesuai `package.json`, npm dan Chrome. Jalankan `npm.cmd ci` pada salinan baru. Tidak perlu token cuaca untuk pemakaian pendidikan nonkomersial. Lihat [.env.example](../.env.example) dan [ketentuan Open-Meteo](https://open-meteo.com/en/terms). Untuk penggunaan komersial, siapkan layanan dan lisensi yang sesuai terlebih dahulu.

```powershell
npm.cmd run build:server
npm.cmd run start -- -p 3210
```

Buka [Next.js lokal](http://127.0.0.1:3210/). Untuk simulasi Worker dengan aset produksi, jalankan dari akar repo di terminal tersendiri.

```powershell
npm.cmd run build:worker
npx.cmd wrangler dev --local --ip 127.0.0.1 --port 8787
```

Buka [Worker lokal](http://127.0.0.1:8787/). Akses publik membutuhkan HTTPS. HTTP loopback hanya berlaku pada perangkat yang menjalankan server. Alamat IP laptop melalui HTTP di ponsel tidak menyediakan konteks aman. Penerbitan belum dilakukan. Konfigurasi Worker menggunakan [rute khusus API](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/), [batas bersama per lokasi Cloudflare](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) dan penolakan pengalihan. Batas bukan kuota global. Pantau trafik gabungan dan persiapkan pembatasan terpusat sebelum penggunaan berskala besar.

Jalankan pengujian dari terminal terpisah. Untuk pengujian foto Howard opsional pada Next.js, arahkan `IDENTCLOUD_TEST_DIR` ke folder uji yang berisi subfolder Cirrus dan Cumulonimbus.

```powershell
npm.cmd test
npm.cmd run test:pages
# Memerlukan server Next.js lokal di port 3210
node --import tsx --test tests/security.http.ts
# Uji opt-in dengan Open-Meteo sungguhan dan posisi serta video sintetis
$env:LIVE_WEATHER_TEST = "1"
npm.cmd run e2e
$env:PAGES_TEST_URL = "http://127.0.0.1:8787"
npm.cmd run test:pages -- -g "koneksi GFS"
Remove-Item Env:LIVE_WEATHER_TEST, Env:PAGES_TEST_URL
```

Pengujian biasa memisahkan data sintetis dari layanan produksi. Nilai `1` membatasi uji koneksi ke loopback. Untuk verifikasi setelah rilis, ikuti [prosedur produksi](deploy.md). Hasil dan keterbatasan tercatat di [laporan pengujian](verification.md).
