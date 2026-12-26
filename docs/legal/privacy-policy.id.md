# Kebijakan Privasi Travelo

Versi 25 Desember 2026. Dokumen ini adalah terjemahan; jika ada perbedaan, versi bahasa Polandia yang berlaku.

Kebijakan ini menjelaskan data pribadi apa yang diproses oleh aplikasi seluler Travelo ("Aplikasi"), untuk apa, berapa lama, dan apa saja hak Anda.

## 1. Pengendali data

Pengendali data pribadi Anda adalah **Kacper Bartłomiejczak**, perorangan yang menjalankan kegiatan usaha tidak terdaftar (działalność nierejestrowana), alamat korespondensi: **ul. Różana 28/3, 62-600 Koło**, Polandia ("kami", "Pengendali").

Untuk segala hal terkait data pribadi, tulis ke: **kacperbartlomiejczak@proton.me**.

Kami tidak menunjuk petugas pelindungan data karena kami tidak diwajibkan untuk itu.

## 2. Data yang kami proses

### 2.1 Akun dan proses masuk
- Masuk dengan **Google**: alamat email dan ID akun Google Anda, yang diteruskan Google kepada kami setelah Anda menyetujuinya di layar masuk Google.
- Masuk dengan **Discord**: alamat email dan ID akun Discord Anda.
- Masuk dengan **email**: alamat email tujuan pengiriman kode 6 digit.
- Data teknis proses masuk: tanggal dan waktu masuk, alamat IP, dan informasi perangkat yang disimpan dalam log server.

Kami tidak pernah melihat atau menyimpan kata sandi Google atau Discord Anda.

### 2.2 Profil
- Nama panggilan (unik), minat yang dipilih, foto profil opsional.
- Kode teman (6 karakter), diberikan secara otomatis. Siapa pun yang mengetahui kode Anda dapat melihat nama panggilan dan minat Anda serta menambahkan Anda ke perjalanannya sebagai teman yang memiliki akun.

### 2.3 Perjalanan
- Nama perjalanan, foto sampul, penerbangan (bandara, tanggal dan waktu, nomor penerbangan jika diisi), anggaran harian, dan mata uang.
- **Teman tanpa akun:** nama (atau sebutan lain) dan minat orang-orang yang Anda tambahkan ke perjalanan. Mereka tidak memiliki akun di Aplikasi. Tambahkan mereka hanya jika mereka tahu bahwa Anda menggunakan data mereka untuk merencanakan perjalanan bersama.
- **Teman yang memiliki akun:** jika Anda menambahkan seseorang melalui kode temannya, orang tersebut dapat melihat perjalanan (tanpa mengubahnya), menambahkan pengeluarannya sendiri, dan menyarankan perubahan rencana (lihat 2.6). Anda melihat nama panggilan dan minatnya.

### 2.4 Foto
- Foto yang Anda tambahkan ke perjalanan dan foto profil Anda.
- Sebelum diunggah, Aplikasi memperkecil setiap foto dan menyimpannya kembali **tanpa metadata EXIF**, sehingga **tanpa lokasi GPS**, model kamera, dan sebagainya. Kami hanya menyimpan tanggal pengambilan foto (untuk mengurutkan foto).
- Foto disimpan di penyimpanan berkas privat; hanya orang yang memiliki akses ke perjalanan yang dapat melihatnya (foto profil Anda: hanya Anda).

### 2.5 Pengeluaran
- Nama, jumlah, mata uang, kategori, dan hari pengeluaran, serta siapa yang membayar (Anda atau teman dalam perjalanan).

### 2.6 Menjelajahi tempat dan rencana perjalanan (AI)
- Saat Anda menggunakan "Jelajahi tempat", kami mengirimkan kepada Google **hanya nama kota dan daftar minat**. Kami tidak mengirimkan nama panggilan, email, foto, nama teman, atau lokasi perangkat Anda.
- Saat Anda membuat **rencana perjalanan** ("Rencana"), server kami mengirimkan kepada Google Places lokasi kota-kota perjalanan (tujuan, kota terdekat yang dipilih, dan bandara transit) serta minat para peserta, dan mengirimkan kepada Google Gemini: tanggal perjalanan, waktu tiba dan berangkat, waktu transit, kota-kota, preferensi yang Anda pilih (misalnya tempo), daftar tempat yang ditemukan, dan minat setiap orang yang hanya ditandai dengan simbol (P1, P2…). Gemini dapat meminta server kami melakukan pencarian Google Places tambahan. **Kami tidak mengirimkan nama, nama panggilan, email, nama perjalanan, foto, atau pengeluaran.**
- Saat Anda mencari **kota tertentu** di formulir rencana (fitur PRO), server kami mengirimkan kepada Google Places **teks yang Anda ketik**, bahasa aplikasi, dan lokasi tujuan perjalanan. Jangan mengetik data pribadi di sana. Teks yang Anda ketik tidak kami simpan dan tidak kami kirimkan kepada Google Gemini. Kami hanya menyimpan pengenal kota yang Anda pilih. Sebelum memulai, server kami memeriksa di RevenueCat apakah Anda memiliki langganan PRO yang aktif.
- Rencana yang disimpan berisi: tanggal, kota (kode bandara atau pengenal kota Google), transit (bandara dan waktu), pengenal tempat Google, bagian hari, alasan singkat dari AI, untuk siapa di antara para peserta setiap tempat dipilih (penyelenggara atau pengenal teman, tanpa nama), berapa peserta yang memiliki minat yang cocok dengan tempat tersebut, siapa yang menambahkan tempat secara manual, pengaturan rencana Anda, dan nama model AI yang digunakan. Kami tidak menyimpan nama, alamat, atau tautan tempat sebagai data terpisah — Aplikasi mengambilnya dari Google saat menampilkan rencana. Alasan singkat dari AI kadang dapat menyebut nama tempat. Semua orang yang memiliki akses ke perjalanan dapat melihat rencana.
- **"Susun ulang sisa hari ini"** (fitur PRO) menggunakan Google Places dan mengirimkan kepada Google Gemini pengenal tempat dalam rencana hari itu, saran baru dari Google (beserta nama), minat orang-orang yang ditandai dengan simbol (P1, P2…), alasan yang Anda pilih (misalnya cuaca buruk, panas, tempat tutup, kelelahan), dan — jika Anda memilih "Lainnya" — **teks yang Anda ketik**. Jangan mengetik data pribadi di sana. Usulan perubahan disimpan sampai Anda mengonfirmasinya atau meminta yang baru; kami tidak menyimpan teks yang Anda ketik. Sebelum memulai, server kami memeriksa di RevenueCat apakah Anda memiliki langganan PRO yang aktif.
- **"Sesuaikan"** dan penambahan tempat dari "Jelajahi" ke rencana (fitur PRO milik penyelenggara perjalanan). Untuk "Sesuaikan", server kami mengirimkan kepada Google Places lokasi pusat pencarian, jenis tempat yang cocok dengan minat para peserta, dan pengenal tempat dalam rencana, serta mengirimkan kepada Google Gemini: tanggal dan bagian hari, saran baru dari Google (beserta nama) atau tempat dalam rencana (pengenal dan alasan singkat), minat orang-orang yang ditandai dengan simbol (P1, P2…), dan alasan yang dipilih dari daftar tetap. Saat rencana dihitung ulang dengan tempat pilihan, kami mengirimkan data yang sama seperti saat membuat rencana, ditambah pengenal dan nama tempat tersebut. **Kami tidak mengirimkan nama atau nama panggilan orang.** Server kami memeriksa di RevenueCat apakah penyelenggara perjalanan memiliki langganan PRO yang aktif, juga saat teman menyarankan perubahan.
- **Saran perubahan rencana** disimpan bersama: siapa yang membuatnya, tentang apa, alasan dari daftar, tempat yang diubah dan disarankan (pengenal, alasan singkat dari AI, dan untuk siapa), tanggal, dan keputusan. Orang yang membuat saran dapat melihatnya dan, setelah dikirim, penyelenggara perjalanan juga dapat melihatnya.
- **Cuaca** di layar utama: server kami mengirimkan kepada Google (Weather API) **hanya posisi bandara tujuan** dan jumlah jam prakiraan. Kami tidak mengirimkan lokasi ponsel Anda, data akun, atau data para pelancong. Kami tidak menyimpan prakiraan tersebut; Aplikasi menyimpannya di memori ponsel paling lama satu jam.
- Kami menghitung jumlah penggunaan fitur AI dan cuaca Anda per hari (batas harian per akun) untuk melindungi layanan dari penyalahgunaan.

### 2.7 Data yang hanya ada di ponsel Anda
Aplikasi menyimpan salinan perjalanan, rencana, profil, dan pengeluaran Anda di ponsel agar dapat berfungsi tanpa internet, serta pilihan tema dan bahasa Anda. Salinan rencana tidak menyimpan nama tempat sebagai data terpisah. Kami menggunakan koordinat tempat dalam rencana paling lama 30 hari; Aplikasi menghapus yang lebih lama dari ponsel saat Anda membukanya kembali. Saat Anda keluar atau menghapus akun, salinan data Anda dihapus dari ponsel (tema dan bahasa tetap ada).

Aplikasi **tidak menggunakan** alat iklan atau analitik pemasaran dan **tidak melacak** lokasi Anda. Kami menggunakan Sentry untuk mendeteksi kesalahan dan mengukur kinerja Aplikasi (lihat 2.9).

### 2.8 Impor tiket pesawat
- Saat Anda mengimpor tiket (PDF atau foto tiket atau boarding pass), berkas dikirim ke server kami, tempat berkas dibaca secara otomatis terlebih dahulu, tanpa AI. Hanya jika itu tidak cukup, berkas dikirim ke Google Gemini API semata-mata untuk membaca detail penerbangan.
- **Kami tidak menyimpan berkas tersebut** — berkas diproses di memori server dan, jika pembacaan kami sendiri tidak cukup, dikirim ke Google Gemini; berkas tidak pernah masuk ke penyimpanan berkas atau log kami. Aplikasi berusaha menghapus salinan kerja di ponsel Anda segera setelah pengiriman.
- Aplikasi hanya menerima detail berikut dari berkas: bandara, nomor penerbangan, tanggal, dan waktu. Kami tidak membaca nama penumpang atau kode pemesanan.
- Pemindaian kode boarding pass dengan kamera terjadi **hanya di ponsel Anda** — gambar kamera tidak dikirim ke server.
- Kami menghitung jumlah analisis AI per hari (batas harian per akun) dan jumlah berkas yang ditolak untuk melindungi layanan dari penyalahgunaan.

### 2.9 Laporan kesalahan dan kinerja (Sentry)
- Saat terjadi kesalahan atau Aplikasi berhenti mendadak, Aplikasi mengirimkan laporan ke Sentry: jenis dan teks kesalahan (biasanya bersifat teknis; jarang sekali dapat berisi sebagian data yang terkait dengan kesalahan itu), letaknya dalam kode, versi Aplikasi, dan pengenal instalasi acak (tidak terhubung dengan akun Anda).
- Laporan berisi data teknis perangkat: model, versi sistem, bahasa dan wilayah yang diatur di sistem, resolusi dan orientasi layar, jumlah memori, dan tingkat baterai. Sentry juga memperkirakan negara dari koneksi.
- Laporan juga berisi langkah terakhir sebelum kesalahan: nama layar yang Anda buka, alamat permintaan ke server kami **tanpa parameter** (jalurnya dapat berisi pengenal acak akun, perjalanan, dan foto), dan pesan teknis singkat dari Aplikasi.
- Aplikasi juga mengukur kinerja: berapa lama layar dan permintaan ke server berlangsung, serta bagian kode mana yang memakai waktu prosesor.
- Kami **tidak menyertakan** email, nama panggilan, nama teman, isi perjalanan, pengeluaran atau foto, tangkapan layar atau rekaman layar Anda dalam laporan. Sentry tidak menyimpan alamat IP Anda bersama laporan.

### 2.10 Travelo PRO (RevenueCat)
- Anda membeli PRO (langganan atau pembelian untuk satu perjalanan) di Google Play (Android) atau App Store (iPhone). Pembayaran ditangani oleh Google atau Apple sebagai pengendali data terpisah — kami tidak menerima data kartu atau rekening pembayaran Anda.
- Kami menggunakan RevenueCat untuk mengelola pembelian PRO. Aplikasi meneruskan kepada RevenueCat pengenal akun Aplikasi Anda (rangkaian acak, tanpa email atau nama panggilan) dan pengenal acak yang diberikan sebelum Anda masuk.
- RevenueCat menerima data pembelian dari Google Play atau App Store: produk, harga dan mata uang, tanggal pembelian, perpanjangan dan berakhirnya langganan, serta pengenal transaksi. RevenueCat juga mencatat versi Aplikasi, platform dan versi sistem, serta perkiraan negara berdasarkan koneksi.
- Aplikasi dan server kami menggunakannya untuk memeriksa apakah Anda memiliki langganan PRO yang aktif.
- Saat Anda membeli PRO untuk satu perjalanan, server kami memeriksa pembelian itu di RevenueCat dan menyimpan di basis data kami: pengenal transaksi, perjalanan, akun Anda, apakah itu pembelian uji coba, dan tanggal pembukaannya. Dengan begitu satu pembelian membuka satu perjalanan.

## 3. Tujuan dan dasar hukum

| Tujuan | Dasar hukum (GDPR) |
|---|---|
| Membuat dan mengelola akun Anda, proses masuk, profil | Pasal 6(1)(b) — pelaksanaan kontrak (Ketentuan Penggunaan) |
| Perencanaan perjalanan, foto, pengeluaran, sinkronisasi antara ponsel dan server | Pasal 6(1)(b) — pelaksanaan kontrak |
| Memproses data teman tanpa akun yang Anda masukkan | Pasal 6(1)(f) — kepentingan yang sah: memungkinkan Anda merencanakan perjalanan bersama |
| Menjelajahi tempat, rencana perjalanan, "Susun ulang sisa hari ini" dan "Sesuaikan" (AI), saran perubahan rencana, cuaca | Pasal 6(1)(b) — pelaksanaan kontrak |
| Impor tiket pesawat (membaca detail penerbangan dari berkas) | Pasal 6(1)(b) — pelaksanaan kontrak |
| Keamanan, log, batas permintaan AI dan cuaca, pencegahan penyalahgunaan | Pasal 6(1)(f) — kepentingan yang sah: keamanan layanan |
| Mengelola PRO: pembelian, perpanjangan, pemeriksaan akses (RevenueCat) | Pasal 6(1)(b) — pelaksanaan kontrak |
| Mendeteksi dan memperbaiki kesalahan, mengukur kinerja (Sentry) | Pasal 6(1)(f) — kepentingan yang sah: Aplikasi yang stabil dan lancar |
| Menjawab pesan, keluhan, pembelaan terhadap klaim | Pasal 6(1)(f) dan Pasal 6(1)(c) (kewajiban hukum konsumen) |

Pemberian data bersifat sukarela, tetapi akun tidak dapat dibuat tanpa alamat email (atau akun Google/Discord) dan nama panggilan.

Kami tidak mengambil keputusan tentang Anda yang semata-mata didasarkan pada pemrosesan otomatis dan menimbulkan akibat hukum atau dampak serupa yang signifikan bagi Anda. Rekomendasi tempat dan rencana dari AI hanyalah saran, dan detail yang dibaca dari tiket Anda periksa dan konfirmasi sendiri sebelum menyimpan perjalanan.

## 4. Siapa yang menerima data Anda

- **Supabase Inc.** — hosting basis data, proses masuk, berkas, dan fungsi server (pemroses berdasarkan perjanjian pemrosesan data). Data disimpan di **Irlandia (AWS eu-west-1)**.
- **Brevo** (perusahaan Prancis, Paris) — pengiriman email berisi kode masuk (pemroses). Brevo menerima alamat email Anda dan pesan berisi kode, hanya jika Anda masuk dengan email. Data disimpan di server di **Prancis dan Belgia**.
- **Google** — (a) jika Anda masuk dengan Google: Google, sebagai pengendali data terpisah, mengautentikasi Anda dan meneruskan email Anda kepada kami; (b) Google Places API, Weather API, dan Gemini API hanya menerima data yang dijelaskan di bagian 2.6 (kota, posisi bandara tujuan, minat, tanggal dan waktu perjalanan, tempat, orang yang ditandai dengan simbol, teks yang diketik untuk alasan "Lainnya" dan saat mencari kota), dan Gemini API juga menerima berkas tiket jika pembacaan otomatis tidak cukup (lihat 2.8). Permintaan dikirim oleh server kami, bukan oleh ponsel Anda. Kami menggunakan paket berbayar Gemini API, di mana Google tidak menggunakan permintaan untuk melatih modelnya.
- **Google Play** dan **Apple (App Store)** — jika Anda membeli PRO, toko menangani pembayaran sebagai pengendali data terpisah (lihat 2.10).
- **Discord Inc.** — jika Anda masuk dengan Discord, sebagai pengendali data terpisah.
- **RevenueCat, Inc.** — pengelolaan pembelian PRO (pemroses, lihat 2.10).
- **Functional Software, Inc. (Sentry)** — laporan kesalahan dan data kinerja Aplikasi (pemroses, lihat 2.9). Data disimpan di wilayah **Uni Eropa (Jerman)**.
- **Teman yang memiliki akun** yang Anda tambahkan ke perjalanan, atau yang menambahkan Anda — mereka melihat data perjalanan tersebut (lihat 2.3).
- Otoritas publik — hanya jika diwajibkan oleh hukum.

Kami tidak menjual data Anda atau membagikannya untuk pemasaran.

## 5. Transfer ke luar Wilayah Ekonomi Eropa

Supabase, Google, Apple, Discord, Sentry, dan RevenueCat adalah perusahaan AS (atau anak perusahaannya). Jika data keluar dari Wilayah Ekonomi Eropa, hal ini didasarkan pada keputusan kecukupan Komisi Eropa (EU-US Data Privacy Framework) atau klausul kontrak standar (Pasal 46 GDPR). Anda dapat memperoleh salinan pengamanan tersebut dengan menulis ke alamat di bagian 1. Brevo adalah perusahaan Prancis; perusahaan dalam grupnya dan subkontraktornya, termasuk di AS dan India, dapat mengakses data untuk dukungan teknis, dengan pengamanan yang sama.

## 6. Berapa lama kami menyimpan data

- Data akun, profil, perjalanan, foto, dan pengeluaran — **sampai Anda menghapus akun** (atau lebih awal, jika Anda menghapus perjalanan, foto, atau pengeluaran tertentu).
- Saat Anda menghapus akun, data langsung dihapus dari basis data dan penyimpanan berkas. Cadangan milik penyedia mungkin masih memuatnya untuk waktu terbatas sesuai siklus pencadangan, setelah itu cadangan tersebut ditimpa.
- Pengecualian: dalam **perjalanan orang lain** yang Anda ikuti, nama panggilan dan pengeluaran Anda tetap ada sebagai "teman tanpa akun", karena merupakan bagian dari perjalanan orang lain.
- Rencana perjalanan — sampai diganti dengan rencana baru, perjalanan dihapus, atau Anda menghapus akun; usulan "Susun ulang sisa hari ini" — sampai Anda mengonfirmasinya atau diganti dengan yang baru; saran perubahan rencana — sampai perjalanan atau akun orang yang membuatnya dihapus.
- Hitungan penggunaan fitur AI dan cuaca — sampai Anda menghapus akun.
- Log teknis — selama jangka waktu yang ditetapkan penyedia hosting, biasanya beberapa hari.
- Laporan kesalahan dan data kinerja (Sentry) — tidak lebih dari 90 hari.
- Riwayat email kode masuk yang terkirim (Brevo) — selama satu bulan setelah pengiriman, juga setelah Anda menghapus akun; setelah itu dihapus secara otomatis, yang dapat memakan waktu beberapa hari.
- Catatan PRO yang dibeli untuk satu perjalanan — sampai Anda menghapus akun. Jika Anda hanya menghapus perjalanannya, pengenal transaksi yang terkait dengan akun Anda tetap disimpan agar pembelian yang sama tidak dapat digunakan dua kali.
- Data pembelian PRO (RevenueCat) — sampai Anda menghapus akun; kami kemudian meminta RevenueCat menghapus catatan Anda. Google dan Apple menyimpan catatan pembelian Google Play dan App Store sesuai aturan mereka sendiri.
- Korespondensi dengan kami — sampai urusan selesai; untuk keluhan atau klaim, sampai masa kedaluwarsa berakhir.

## 7. Hak Anda

Anda berhak untuk:
- mengakses data Anda dan memperoleh salinannya,
- memperbaiki data Anda (nama panggilan dan minat dapat Anda ubah sendiri di "Edit profil"),
- meminta penghapusan,
- meminta pembatasan pemrosesan,
- memindahkan data,
- mengajukan keberatan atas pemrosesan yang didasarkan pada kepentingan yang sah,
- mengajukan pengaduan kepada otoritas pengawas — di Polandia **Ketua Kantor Pelindungan Data Pribadi** (ul. Stawki 2, 00-193 Warszawa, uodo.gov.pl), atau otoritas di negara UE tempat Anda tinggal.

Untuk menggunakan hak Anda, tulis ke alamat di bagian 1. Kami menjawab dalam waktu satu bulan.

Jika Anda ditambahkan ke perjalanan seseorang tanpa akun dan ingin data Anda dihapus, tulis kepada kami atau minta penyelenggara menghapus Anda.

## 8. Menghapus akun Anda

Anda dapat menghapus akun sendiri di Aplikasi: **Profil → Pengaturan → Hapus akun** (memerlukan internet). Tindakan ini menghapus akun, profil, foto profil, dan setiap perjalanan yang Anda selenggarakan, beserta pengeluaran dan fotonya — juga bagi teman yang ditambahkan ke dalamnya. Anda juga dapat meminta kami menghapus akun melalui email (lihat [Hapus akun Anda](delete-account.id.html)).

Saat Anda menghapus akun, kami juga meminta RevenueCat menghapus catatan pembelian Anda. PRO yang dibeli untuk satu perjalanan hilang bersama akun. Menghapus akun tidak membatalkan langganan PRO di Google Play atau App Store — batalkan di sana terlebih dahulu, jika tidak, toko akan terus menagih Anda.

## 9. Keamanan

Koneksi dienkripsi (HTTPS). Aturan keamanan tingkat baris membatasi akses di basis data — setiap orang hanya melihat datanya sendiri dan perjalanan yang diikutinya. Foto berada di penyimpanan privat dan ditampilkan melalui tautan yang berlaku selama satu jam. Kunci layanan eksternal hanya disimpan di server.

## 10. Usia

Aplikasi ditujukan bagi orang berusia 16 tahun ke atas.

## 11. Perubahan kebijakan ini

Kami akan memberi tahu Anda tentang perubahan penting di Aplikasi sebelum perubahan itu berlaku. Versi terkini selalu tersedia di Aplikasi dan di alamat publik kebijakan ini.
