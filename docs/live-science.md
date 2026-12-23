# Cara Identifikasi Langsung menilai foto

Foto dari kamera diproses di perangkat dengan [model IdentCloud](model.md). Jalur ini memakai SigLIP 2 dan pengklasifikasi yang sama dengan galeri versi Cloudflare. Pemeriksaan tambahan hanya berjalan pada Identifikasi Langsung. Perangkat menyimpan dugaan awal selama proses berlangsung. Pengguna melihatnya setelah pemeriksaan cuaca selesai atau dinyatakan tidak tersedia.

## Apa yang dapat dilihat dari foto

1. Aplikasi memperkecil bingkai menjadi RGB 224 × 224. Jika lebih dari sepertiga piksel sangat gelap (luminans di bawah 45 dari 255) atau hampir putih (di atas 250), pengguna diminta memotret lagi. Penyaring warna dan ketajaman memeriksa bidang yang tampak tertutup objek, langit biru rata, kontras, dan detail tepi. Pada jalur langsung, pemeriksaan fokus juga berlaku ketika hampir seluruh gambar berwarna biru.
2. Model menghitung vektor 768 fitur dari 196 bagian gambar. Aplikasi membandingkan arah vektor ini dengan rata-rata vektor latih menggunakan kemiripan kosinus. Foto yang sangat berbeda dari contoh langit ditahan. Ini penyaring kasar. Dinding, air, layar yang menampilkan awan, kabut, atau pantulan masih bisa lolos. Foto langit asli juga bisa tertahan.
3. Pada foto yang lolos, pengklasifikasi membandingkan sepuluh genus dan jejak pesawat. Seperti di galeri, satu genus dipilih jika skor pertama minimal 0,45 dan selisih dari peringkat kedua minimal 0,15. Label **kuat** mensyaratkan skor pertama minimal 0,80. Label **terbatas** menunjukkan pilihan yang lolos batas biasa. Label **tidak cukup** berarti model menahan pilihan tunggal. Skor ini belum dikalibrasi sebagai peluang benar. Jejak pesawat tidak diberi genus.
4. Untuk mencari kemungkinan beberapa jenis awan, aplikasi membandingkan dua bagian terpisah pada sisi terpanjang foto. Jika bagian pertama gagal melewati syarat kualitas atau mode ketat, pengecekan bagian kedua tidak diperlukan. Hanya dua dugaan kuat yang berbeda yang dapat memunculkan keterangan per area. Jika demikian, keyakinan pada satu genus dibatasi. Urutan alternatif mendahulukan kemungkinan tambahan dari kedua area, lalu genus pesaing dari foto utuh dengan skor setidaknya 0,05. Maksimal dua alternatif ditampilkan. Dua kelas yang berdekatan skornya saja belum menunjukkan dua awan.
5. Aplikasi menyebut warna yang dominan dan membandingkan kecerahan bagian atas dan bawah foto. Selisih rata-rata minimal 20 tingkat dari 255 dilaporkan sebagai perbedaan terang. Keterangan **ciri pembanding** berasal dari katalog agar pengguna dapat memeriksa bentuk awan sendiri. Model tidak mengukur tinggi awan atau menelusuri garis batas tiap objek.

## Cara membaca pemeriksaan cuaca

[Open-Meteo untuk NOAA GFS](https://open-meteo.com/en/docs/gfs-api) menyediakan **prakiraan** tutupan awan pada jam berlaku, dengan kelompok rendah hingga sekitar 3 km, menengah 3–8 km, dan tinggi di atas 8 km. Presipitasi merupakan akumulasi untuk satu jam yang berakhir pada jam berlaku. Waktu berlaku dapat jatuh setelah foto diambil. Indikator siang atau malam mengacu pada waktu prakiraan. Data ini tidak mengukur langsung hujan atau awan di tempat pemotret.

[International Cloud Atlas WMO](https://cloudatlas.wmo.int/en/useful-concepts.html) menjelaskan bahwa lapisan awan saling tumpang tindih dan batasnya berubah menurut lintang. Misalnya, di daerah tropis awan tinggi dapat muncul mulai sekitar 6 km. Pembagian model hanya memberi petunjuk kasar.

Pemeriksaan lapisan ini memerlukan waktu dan posisi yang lolos validasi, bidikan ke atas, satu dugaan visual yang memenuhi syarat, dan kondisi siang menurut model. Jika syarat itu terpenuhi, aplikasi membandingkan pola di bawah. Istilah **luas** berarti tutupan setidaknya separuh petak prakiraan pada lapisan tersebut. Status ini tidak mengubah skor. Penyesuaian skor dijelaskan terpisah di bagian berikutnya.

| Dugaan visual | Kondisi prakiraan yang mendukung |
| --- | --- |
| Cirrus, Cirrocumulus, Cirrostratus | Hanya lapisan tinggi yang luas |
| Altocumulus, Altostratus | Hanya lapisan menengah yang luas |
| Stratus, Stratocumulus, Cumulus | Hanya lapisan rendah yang luas, sesuai dengan kemungkinan dasar awan rendah |
| Nimbostratus | Lapisan menengah luas dan ada presipitasi |
| Cumulonimbus | Ketiga lapisan luas dan ada presipitasi |

**Mendukung** menunjukkan bahwa pola prakiraan sesuai dengan salah satu ciri yang diharapkan. Beberapa genus dapat menempati lapisan yang sama. Lapisan yang terpisah bisa menyerupai awan menjulang dalam data model. Prakiraan ini tidak membuktikan konveksi, petir, atau badai.

**Bertentangan** muncul bila prakiraan memberi nol untuk semua tutupan dan presipitasi. Untuk tiga genus tinggi, kondisi yang hanya menunjukkan lapisan rendah luas juga dianggap bertentangan. Aturan sebaliknya berlaku untuk Stratus, Stratocumulus, dan Cumulus. Hasil visual dan alternatif tetap sama.

**Belum dapat memvalidasi** dipakai ketika bukti belum memadai, termasuk banyak lapisan yang saling menutupi, cahaya malam, dan arah bidik yang meragukan. Kamera melihat dari bawah dan dapat menangkap awan di luar petak prakiraan. Awan juga bergerak antara waktu foto dan jam model.

## Penyesuaian dengan data di sekitar pemotret

Jarak pemotret ke awan tidak diketahui. Aplikasi tidak menebaknya. Setiap genus diperlakukan sebagai hipotesis dengan rentang tinggi khas di daerah tropis, mengikuti étage [WMO](https://cloudatlas.wmo.int/en/useful-concepts.html): tinggi 6–18 km, menengah 2–8 km, rendah hingga 2 km. Untuk lapisan dan lembaran, yang terlihat adalah dasar awan. Cumulus dan Cumulonimbus terlihat dari dasar hingga puncak, sehingga rentangnya 0,4–4 km dan 0,4–14 km. Jika prakiraan memuat suhu dan titik embun, dasar awan konvektif diperkirakan dengan pendekatan Espy, sekitar 125 m per °C selisih, dan dipakai sebagai batas bawah Cumulus, Stratocumulus dan Cumulonimbus.

Dengan elevasi kamera `e`, rentang tinggi `[h1, h2]` menjadi pita jarak `[h1/tan e, h2/tan e]`. Pita ini berbentuk cincin di sekeliling pemotret sehingga kompas tidak diperlukan. Server merangkum citra inframerah Himawari-9 kanal 13 dalam tiga cincin, 0–10, 10–25 dan 25–50 km dari titik bulat. Tiap piksel dikelompokkan menurut suhu puncak awan: hangat (≥15 °C), rendah–menengah (15 hingga −10 °C), menengah–tinggi (−10 hingga −38 °C), dingin (−38 hingga −60 °C) dan sangat dingin (di bawah −60 °C). Batas ini mengasumsikan profil suhu tropis dengan lapisan beku sekitar 5 km.

Untuk tiap genus, aplikasi mengambil cincin yang beririsan dengan pita jaraknya dan menghitung rata-rata kecocokan kelas suhu dengan tabel di [live-fusion.ts](../lib/live-fusion.ts). Contohnya, Cirrus cocok dengan puncak dingin, Cumulus dengan puncak hangat, dan Cumulonimbus dengan puncak sangat dingin. Genus rendah tetap diberi kecocokan minimal 0,2 untuk puncak dingin karena lapisan lebih tinggi dapat menutupinya dari pandangan satelit. Faktor satelit dipangkatkan dengan bobot 1 untuk elevasi ≥70°, 0,8 untuk 25–70°, dan 0,5 untuk elevasi lebih rendah atau tidak diketahui.

Faktor lain bersifat lebih lemah. Tutupan GFS pada lapisan genus memberi `0,4 + 0,6 × tutupan`, dengan bobot 0,25–0,5. Nimbostratus dan Cumulonimbus dikalikan 0,6 bila tidak ada presipitasi. Peringatan dini BMKG tentang hujan, petir atau angin dalam radius 10 km mengalikan Cumulonimbus 1,8 dan Nimbostratus 1,3. Dalam radius 10–30 km, Cumulonimbus dikalikan 1,3. Puncak awan yang mendingin setidaknya 10 °C atau bertambah 10 poin persentase puncak dingin dalam satu jam mengalikan Cumulonimbus 1,3 dan Cumulus 1,1. Skor foto dikalikan dengan semua faktor lalu dinormalkan kembali.

| Label | Syarat |
| --- | --- |
| **Yakin** | Skor teratas ≥0,6, selisih dari peringkat kedua ≥0,25, data sekitar menaikkan jawaban (faktornya minimal 5% di atas rata-rata berbobot skor foto), ada setidaknya satu sumber, elevasi ≥25° diketahui, dan model visual tidak menahan jawaban |
| **Cukup yakin** | Skor teratas ≥0,4 dan selisih ≥0,1 |
| **Ragu** | Selain itu |

Semua angka di atas adalah pilihan pemodelan berdasarkan pengetahuan meteorologi umum. Angka-angka itu belum disetel dengan data. Belum ada evaluasi berpasangan antara foto, data sekitar dan label ahli yang menunjukkan bahwa penyesuaian ini meningkatkan akurasi. Dugaan awal foto tetap disimpan dan ditampilkan bila jawaban berubah.

Batas yang perlu diingat:

- Citra GIBS tersedia sekitar 40–60 menit setelah pemindaian. Awan dapat berpindah atau tumbuh.
- Suhu dibaca dari warna citra memakai [colormap GIBS](https://gibs.earthdata.nasa.gov/colormaps/v1.3/Clean_Longwave_Infrared_Window_Band.xml), bukan dari nilai radiansi asli. Beberapa tingkat abu-abu dipakai bersama untuk −80 hingga −70 °C dan untuk awan biasa. Tingkat itu hanya dianggap sangat dingin bila bersebelahan dengan piksel sangat dingin.
- Awan cirrus tipis tampak lebih hangat daripada suhu sebenarnya karena satelit juga menangkap panas dari bawahnya.
- Puncak awan tinggi tampak bergeser beberapa kilometer menjauhi titik subsatelit Himawari (140,7° BT) karena paralaks. Pergeseran ini tidak dikoreksi. Cincin 10–25 km yang lebar membantu menampungnya.
- Lokasi dibulatkan ke 0,1°, sekitar 11 km. Cincin 0–10 km karena itu mewakili wilayah, bukan titik tepat di atas kepala.
- Peringatan BMKG hanya menunjukkan potensi cuaca ekstrem. Ketiadaan peringatan tidak dianggap bukti bahwa Cumulonimbus tidak ada.

Ringkasan **Kondisi awan menurut satelit & BMKG** memakai data yang sama. Ringkasan itu menyebut peringatan aktif dalam radius 30 km beserta masa berlakunya, kelas suhu yang dominan di cincin terdekat, cincin di sekitarnya bila ada puncak dingin, perubahan puncak terdingin dalam satu jam, presipitasi GFS, dan kebiasaan umum genus yang dipilih. Untuk peringatan resmi, pengguna diarahkan ke halaman CAP BMKG.

## Reproduksi dan batas evaluasi

[Skrip pelatihan](../scripts/train.py) mencetak ambang kemiripan kamera, sekitar 0,874974, dari persentil 2,5 pada 2.757 foto latih. Pilihan persentil dibuat selama pengembangan setelah melihat beberapa contoh katalog. Hitung ulang dan perbarui `MIN_SIMILARITY` di [classifier.ts](../lib/classifier.ts) bila model atau data latih berubah. Penyaring yang sama kini juga dipakai pada unggahan galeri, di peramban maupun server.

## Respons untuk foto yang bukan langit

Jika foto ditolak sebagai bukan langit, aplikasi menampilkan satu kalimat jenaka di atas saran praktisnya. [sass.ts](../lib/sass.ts) menebak konteksnya dari statistik warna sederhana, sudut kamera, dan jam: kamera menunduk 15° atau lebih, gelap (malam bila pukul 19.00–05.00), silau, warna kulit terkumpul di tengah bingkai (swafoto), dominan hijau, warna hangat tanpa biru (sering makanan), netral tanpa biru yang terang, halus, dan rata (plafon) atau yang lebih gelap dan bertekstur (lantai atau barang), kamera mendatar, atau umum. Setiap konteks punya beberapa kalimat yang dipilih acak tanpa mengulang kalimat sebelumnya, dan sebagian menyisipkan jam atau sudut kamera. Ini tebakan heuristik tentang isi foto, bukan penilaian atas orangnya. Kalimatnya sengaja tidak menyinggung penampilan.

Pada vektor uji yang tersedia, penyaring kemiripan ini sendiri menahan 17 dari 706 contoh, termasuk 7 dari 667 foto berlabel genus awan. Angka ini mengukur banyaknya contoh yang tertahan. Data uji tersebut tidak mengukur keberhasilan menyaring semua foto nonlangit atau akurasi pemeriksaan cuaca.

Jalankan `node --import tsx --test tests/live-visual.test.ts tests/live-fusion.test.ts tests/live-sky.test.ts` dari akar proyek. Tes memakai model ONNX asli pada foto Cumulus, Cirrus, dan pola papan catur sintetis. Uji keputusan menggunakan skor serta prakiraan buatan berlabel khusus di direktori tes. Uji fusi memakai skor, cincin satelit dan peringatan sintetis untuk memeriksa arah perubahan. Uji ini tidak mengukur akurasi. Belum ada evaluasi berpasangan antara hasil kamera, kondisi meteorologi setempat, dan label ahli yang menunjukkan peningkatan akurasi.
