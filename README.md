# PajakAgent · Simulasi

Gunakan Node.js 26 (diuji dengan 26.15.1). Jalankan `npm ci` lalu `npm start`. Buka http://127.0.0.1:3100 untuk tampilan web. API memakai alamat yang sama, dengan atau tanpa awalan /api. Halamannya ada di folder web dan disajikan oleh src/web.mjs. PORT, HOST dan PAJAKAGENT_DB (lokasi SQLite) bisa diatur lewat env. Huruf Playfair Display dan Source Sans 3 berlisensi OFL 1.1, teks lisensinya di web/huruf. Untuk pengujian lokal dengan berkas internal tim, jalankan `npm test` dan `node demo.mjs` di terminal kedua. API lokal memakai SQLite demo.sqlite. Sesi berlaku 7 hari, lalu data pemeriksaannya dihapus saat ada sesi baru. Gunakan hanya data fiktif. Surat demo memakai lampiran A halaman 14. Identitasnya fiktif sampai penjual mengisinya lewat POST /identity. Sesi anonim hanya untuk pengujian lokal.

Jalankan tanpa kunci untuk simulasi lokal. Untuk uji langsung, isi GEMINI_API_KEY dan GEMINI_MODEL di .env.local pada server lalu mulai ulang. Model uji gemini-3.5-flash-lite. Jalankan node --env-file=.env.local tests/live-products.mjs dari paket tim untuk uji berkuota. npm test memakai respons tiruan. Tidak ada tahap build. Sesi demo dibuat lewat POST /sessions tanpa kata sandi. Gunakan seller Rina Demo atau Bima Demo.

Pemetaan memakai kamus tajuk. Gemini memilih alat dan membandingkan maksimum 50 pasangan per pemeriksaan. Kata di luar katalog mendapat kode privat per pasangan, dan singkatan seperti "clna" mendapat kode yang sama dengan "celana". Label findings[].assessment berupa similar, uncertain atau manual (di luar batas 50 atau nama lebih dari 120 karakter). Label hanya untuk kandidat kuat lintas kanal yang belum diputuskan dalam mode model. Dua uji langsung cocok 10/10 pada set sintetis yang sama, dilakukan sebelum aturan pencocokan di bawah dipakai. Kemiripan teks tidak membuktikan transaksi sama. Sinonim tanpa kata bersama bisa terlewat.

## Menjalankan online

Dockerfile menjalankan src/web.mjs di port 3100, atau PORT dari layanan hosting. Pasang penyimpanan tetap di /data supaya pemeriksaan tidak hilang saat server dimulai ulang, dan pastikan pengguna node bisa menulis di sana. Jalankan satu server saja karena SQLite memakai satu berkas. Isi GEMINI_API_KEY dan GEMINI_MODEL lewat pengaturan rahasia hosting, jangan di repo. Sesi dibuat tanpa kata sandi dan belum ada pembatas jumlah permintaan, jadi batasi kuota kunci Gemini. Dockerfile belum dicoba di layanan hosting.

## Pencocokan pesanan dan rentang omzet

Pesanan marketplace hanya dibandingkan dengan catatan kasir. Kandidat berselisih paling banyak 2 hari dan 10% nominal. findings[].label berisi strong bila lebih dari separuh katanya cocok serta ukuran dan jumlahnya tidak berbeda, selain itu weak. Hanya strong yang masuk rentang omzet. Penjual tetap bisa menjawab weak. Jika dinyatakan sama, nilai marketplace yang dipakai dan baris kasirnya tidak dihitung.

Pesanan batal tidak dihitung. Pesanan yang masih berjalan dihitung nol sampai penuh. Status lain menahan surat.

## Format laporan

Laporan dikenali dari nama kolomnya: Shopee, Tokopedia & TikTok Shop (satu format), Tokopedia lama, atau template. Pemisah koma, titik koma dan tab didukung, juga tanggal hari/bulan/tahun. Kolom ambigu ditolak. Kolom pembeli tidak disimpan.

Omzet memakai harga sebelum diskon, mengikuti definisi peredaran bruto di PMK 37/2025 pasal 1 angka 10. Untuk Shopee dipakai Harga Awal × Jumlah bila kolomnya ada. reports[].amountFrom menyebut kolom yang dipakai. **Nama kolom disusun dari sumber publik dan belum dicoba dengan laporan asli.** Tafsir harga sebelum diskon juga perlu ditinjau tim.

## Kontrak integrasi

POST /reviews menerima eligibility dan history untuk tahun pemeriksaan. Contoh simulasi Bima dengan dua marketplace:

```json
{"eligibility":"confirmed","history":{"Shopee":"sampai dengan","Tokopedia":"sampai dengan"}}
```

Penjual mengonfirmasi kelayakan sebagai orang pribadi yang memenuhi syarat PP 55/2022 jo. PP 20/2026. Gunakan confirmed, unknown atau ineligible. Untuk setiap marketplace isi kategori surat terakhir, none jika belum pernah menyampaikan, atau unknown jika belum pasti. Data kosong dianggap belum diketahui. POST /eligibility mengganti kedua isian dengan id dan version terbaru, membatalkan dokumen lama dan menghitung ulang. POST /identity menerima identity berisi name, npwp (15 atau 16 angka), address dan city, atau null untuk kembali ke identitas fiktif. Identitas hanya dipakai untuk PDF dan tidak dikirim ke Gemini. Catatan pengiriman dalam pemeriksaan yang sama dipertahankan di sentHistory. Keterangan ini berasal dari pengguna, tanpa verifikasi DJP atau marketplace.

status.actions menunjukkan surat awal, perlu diganti atau sudah sesuai per tujuan. Tampilkan status.warning untuk perhatian waktu penyampaian awal. Konflik, data belum pasti dan semua tujuan sudah sesuai menahan draf. Sesi baru membutuhkan riwayat sendiri.

POST /sessions membuat token Bearer. POST /reviews menerima year, profile dan channels. Setiap tindakan berikut membawa id serta version terbaru. POST /reports menerima report dengan channel, file, start, end, daily dan csv, atau remove berisi id laporan yang dihapus. Contoh CSV rekap harian dengan dua baris: `tanggal,omzet` lalu `2026-11-14,1000000`. Untuk Excel, ganti csv dengan xlsx berisi berkas .xlsx dalam base64, maksimal sekitar 700 KB. Server membaca lembar pertama. Paling banyak 2.000 baris per berkas. Periode simulasi 1 Januari–20 November 2026. Penyimpanan rekap agregat memerlukan konfirmasi cakupan periode dari penjual.

GET /reviews memuat 20 pemeriksaan terakhir milik sesi. DELETE /reviews/{id} menghapus satu pemeriksaan dan DELETE /sessions menghapus semuanya. GET /reviews/{id} setelah pemeriksaan menyediakan rulesVersion, destinations, mapping, activity, findings, missing, turnover dan status. POST /decisions mengonfirmasi mapping, memilih same, different, unknown per pasangan (correction), atau menjawab apakah rekap harian toko memuat pesanan marketplace (recap, dengan report dan includes bernilai no, yes, unknown). Jawaban boleh diubah kapan saja dan membatalkan persetujuan lama. Selama rekap belum dijawab no, nilainya dihitung nol sampai penuh. POST /reviews/retry melanjutkan setelah kegagalan Gemini. POST /approvals memerlukan approve, digest dan key untuk mengulang permintaan identik terakhir. GET /documents/{id}/statement dan /evidence pada jalur dokumen yang sama menghasilkan dua PDF. PATCH /deliveries/{id} menerima channel serta sent bernilai true.

## Bukti teknis untuk proposal

Pada Node 24.14.1 tanpa Gemini, 31 Desember 2026, dengan berkas di data-demo: Rina memiliki 30 pasangan kuat dan 5 pasangan lemah, semuanya sesuai kunci. Rentangnya Rp485–530 juta, lalu menjadi Rp485 juta. Bima melengkapi Rp480 juta menjadi Rp515 juta, melewati ambang 14 November. Paket uji tim yang lama (28 tes) belum dijalankan ulang setelah aturan pencocokan berubah. Cakupan data uji ini belum mewakili akurasi lapangan. Tes memakai Papa Parse 5.7.2, Zod 4.6.7, pdf-lib 1.17.1 dan read-excel-file 9.3.33 (semuanya MIT). Lisensi aplikasi perlu ditentukan tim.

Sumber simulasi berasal dari [PMK 37/2025 pasal 6–7](https://www.pajak.go.id/id/peraturan/QZdnBJmdY4-37-tahun-2025), lampiran halaman 14, serta [FAQ DJP](https://static.pajak.go.id/sites/default/files/2026-09/FAQ%20PMK%2037%20Tahun%202025%20bagi%20penjual_versi%202.0_24092026_1.pdf) halaman 4–6. Kasus simulasi mengasumsikan penjual perorangan memenuhi syarat. Bedakan tanggal melampaui ambang, akhir bulan tersebut, dan penerimaan surat oleh marketplace. Periksa ulang syarat awal tahun, template resmi, voucher, ongkir, retur dan kebijakan Shopee sebelum pemakaian nyata. Kolom penyesuaian bernilai nonnol menahan keputusan untuk diperiksa. Aturan simulasi hanya mendukung omzet nonnegatif dengan pasangan satu lawan satu. Batas 2 hari dan 10% cocok untuk data demo dan belum diuji pada data nyata. Kelompok besar atau rumit perlu pemeriksaan manual.

# PajakPilot · Kebutuhan produk

**Periksa dulu, baru tanda tangan.** Versi lomba Tech League 2026, berdasarkan PajakPilot-v2.md (29 Desember 2026). Bagian berikut adalah rancangan produk. Lihat hasil backend lokal di atas.


## Keputusan yang dibantu

“Apakah data penjualan saya cukup untuk menyiapkan surat, dan catatan mana yang bisa mengubah jawabannya?”

Pengguna utama ialah penjual perorangan dengan minimal dua kanal, omzet mendekati Rp500 juta setahun dan laporan CSV/XLSX atau rekap harian. Penjual satu toko tetap dapat memeriksa laporan bertumpang tindih. Satu ruang kerja mewakili satu wajib pajak. Versi lomba membatasi draf surat pada profil orang pribadi yang memenuhi persyaratan dalam acuan v2. Badan usaha, pemilik SKB dan profil belum terverifikasi tidak mendapat draf.

Nilai yang hendak dibuktikan adalah waktu pemeriksaan lebih singkat, lebih sedikit penjualan dihitung ganda, dan kemampuan menelusuri keputusan sampai baris asal. Jumlah pajak yang dihemat tidak menjadi ukuran keberhasilan.

## Kebutuhan dan syarat penerimaan

| ID | Kemampuan | Diterima jika |
|---|---|---|
| P1 | Profil dan impor | Penjual memilih tahun, mendaftarkan kanal, mengunggah CSV/XLSX atau template harian, lalu mengonfirmasi kolom. Tunjukkan baris gagal dan alasannya. |
| P2 | Pemeriksaan | Agen menyelidiki periode kosong, laporan beririsan dan transaksi mirip lintas kanal meski ID berbeda. Tampilkan kedua sumber. Penjual bisa memilih sama, berbeda, atau belum tahu. |
| P3 | Kesiapan | Server menghitung batas bawah dan atas omzet, menyebut alasan penahanan, serta menunjukkan kapan ambang terlewati jika datanya cukup. Perubahan keputusan menghitung ulang hasil. |
| P4 | Dua PDF | Sesudah persetujuan versi tertentu, buat surat sesuai lampiran resmi tanpa tambahan dan lembar bukti terpisah. Tampilkan rekap kanal, rentang, koreksi, referensi baris, versi aturan dan batas penggunaan pada lembar bukti. |
| P5 | Papan surat | Pisahkan status per tahun dan marketplace. Pengguna sendiri mencatat penyampaian. Unduhan tidak mengubah status menjadi terkirim. |

Penjual menandatangani, membubuhkan meterai dan menyampaikan surat sendiri. OCR, prediksi, simulasi promo, pengingat otomatis, akun akuntan, serta koneksi langsung marketplace ditunda.

## Aturan kesiapan untuk simulasi v2

T = Rp500.000.000. L dan U adalah omzet minimum dan maksimum yang masih mungkin berdasarkan bukti. Terapkan tabel setelah profil, versi aturan, dan pemetaan lolos pemeriksaan. **Siap** berarti kategori surat cukup pasti untuk ditinjau. Total akhir masih dapat berupa rentang.

| Keadaan | Hasil |
|---|---|
| Profil atau aturan di luar cakupan | Tahan draf dan jelaskan alasannya. |
| L > T | Siapkan kategori “melebihi”. Bila laporan belum lengkap, pastikan L benar-benar batas bawah yang tidak dapat turun. Peringatkan jika bulan pertama belum pasti. |
| Kanal atau periode hilang dan L ≤ T | Belum siap. Minta laporan atau konfirmasi periode tanpa penjualan. |
| Data lengkap dan U ≤ T | Siapkan kategori “sampai dengan”. |
| L ≤ T < U atau rentang tidak dapat ditentukan | Tahan surat. Prioritaskan temuan yang memengaruhi kategori. |

Jika sumber baru dapat menurunkan L karena retur atau koreksi, jangan mengambil jalan pintas untuk laporan hilang. Bedakan tanggal pasti, bulan pasti dan bulan belum pasti. Jangan menampilkan satu tenggat pasti jika bulan masih bisa berubah.

## Batas aturan dan rujukan

Gunakan [PMK 37/2025](https://www.pajak.go.id/id/peraturan/QZdnBJmdY4-37-tahun-2025), [penjelasan DJP](https://pajak.go.id/id/tentang-pajak/marketplace) dan [FAQ DJP untuk penjual](https://static.pajak.go.id/sites/default/files/2026-09/FAQ%20PMK%2037%20Tahun%202025%20bagi%20penjual_versi%202.0_24092026_1.pdf) sebagai daftar pemeriksaan. Sebelum mengaktifkan aturan untuk data nyata, verifikasi profil PP 55/2022 dan perubahannya, cakupan toko fisik, format lampiran, ketentuan awal tahun, tanggal penerimaan serta tenggat. Dokumentasikan pasal, periode berlaku dan peninjau. Perlakuan voucher dan ongkir yang belum jelas tetap meragukan. Jangan tanam batas unggah atau tanggal khusus Shopee 2027 tanpa verifikasi resmi.

## Validasi kebutuhan

Wawancarai 3–5 penjual, utamakan rentang Rp300–600 juta sebagai kriteria rekrutmen. Tanyakan proses rekap terakhir, waktu, pencatatan pesanan daring di kasir, sumber kesalahan dan pengalaman menyampaikan surat. Gunakan kutipan anonim dengan persetujuan tertulis. Jika pencatatan ganda lintas kanal jarang terjadi, prioritaskan periode beririsan dan laporan hilang dalam presentasi.

Uji [KawalKas](https://kawalkas.jotaralab.com/) dan [Kodegen](https://pph22.kodegen.id/) dengan kasus sepadan. Catat fitur yang benar-benar dicoba, tanggal dan batas akses. Hindari klaim keunikan dari ketiadaan informasi di situs. Bandingkan waktu manual dan aplikasi serta tingkat salah koreksi. Uji minat memakai pemeriksaan gratis dan pemantauan tahunan berbayar setelah lomba.

---

# PajakPilot · Desain antarmuka dan sistem


## Pengalaman penjual

Utamakan satu pertanyaan di layar pemeriksaan, “Apa yang masih perlu saya periksa?” Gunakan bahasa Indonesia sederhana, nominal rupiah rata kanan, tanggal lokal lengkap, dan label teks bersama ikon. Bedakan status belum siap (kuning), siap ditinjau (hijau) dan gagal (merah). Pastikan navigasi papan ketik, fokus terlihat, dan kontras teks memadai.

| Layar | Isi dan interaksi |
|---|---|
| Mulai | Pilih profil, tahun, kanal dan periode. Tawarkan demo Rina atau Bima, tanggal simulasi tetap terlihat, tombol ulangi mengatur ulang sesi sendiri. |
| Impor | Berkas per kanal, unduhan template, pratinjau baris, kolom sumber → arti usulan → contoh. Minta konfirmasi nilai bruto dan tanggal. Jelaskan kegagalan per baris. |
| Pemeriksaan | Kartu status dan rentang di atas, temuan berdampak terbesar di kiri, aktivitas alat di kanan. Klik nominal untuk membuka rincian asal. |
| Tinjau surat | Tampilkan kategori, tujuan, tahun, status tanggal, perubahan dari versi sebelumnya dan pratinjau kedua dokumen. Sediakan Revisi, Tolak, dan Setujui & buat 2 PDF. |
| Papan surat | Filter tahun, baris per marketplace, kategori, tenggat bila pasti, status dan tanggal kirim manual. Satu versi surat bisa dirujuk oleh beberapa tujuan. |

### Contoh layar Rina sebelum keputusan

    SIMULASI · 20 November 2026               Rina / 2026
    BELUM SIAP     Rp485.000.000 – Rp530.000.000
    Catatan yang belum dipastikan bisa mengubah jenis surat.
    -------------------------------------------------------
    Periksa pencatatan ulang                 Aktivitas agen
    Shopee · pesanan.xlsx · baris 18         ✓ Kolom dikonfirmasi
    Kemeja Flanel Navy L       Rp185.000     ✓ Pasangan ditemukan
    Kasir · kasir.csv · baris 42             … Menunggu keputusan
    kmj flanel nvy L           Rp185.000
    [Penjualan sama] [Berbeda] [Belum tahu]
    -------------------------------------------------------
    [Tinjau koreksi]          Surat ditahan sampai hasil pasti

Pasangan di atas hanya satu contoh dari kelompok Rp45 juta. Sebelum persetujuan kelompok, tampilkan semua pasangan, jumlah, dan perubahan total. Jangan menyiratkan satu pasangan bernilai Rp45 juta. Pada ponsel tampilkan kedua sumber bertumpuk, lalu tombol keputusan dan panel aktivitas yang bisa dibuka. Saat berkas kurang, tindakan utama menjadi “Unggah rekap”. Saat gagal, pertahankan pilihan dan tampilkan “Coba lagi”.

## Arsitektur usulan

Gunakan Next.js dan TypeScript untuk antarmuka dan server, PostgreSQL untuk data, Gemini dengan pemanggilan fungsi untuk agen. Ini pilihan awal agar tim mengelola satu aplikasi. Catat versi dan lisensi aktual saat implementasi.

```mermaid
flowchart LR
    UI[Web] --> API[Server dan otorisasi]
    API --> AG[Pengendali agen]
    AG --> M[Model dengan data terbatas]
    AG --> T[Alat pemeriksaan]
    T --> DB[(PostgreSQL)]
    T --> R[Perhitungan dan aturan]
    AG --> P[Usulan]
    P --> UI
    API --> V[Validasi keputusan pengguna]
    V --> DB
    V --> PDF[Surat dan lembar bukti]
```

## Data dan kontrak antarkomponen

| Entitas | Isi minimum |
|---|---|
| Workspace, Channel | Pemilik, profil, tahun, kanal aktif, periode yang diharapkan. |
| Report, Row | Kanal, sidik berkas, periode, lembar, nomor baris, ID lokal, tanggal, barang, rupiah, status, versi pemetaan. |
| Finding, Decision | Jenis temuan, referensi baris, pilihan yang mungkin, dampak, bukti, keputusan pengguna, waktu dan alasan. |
| Review | Versi data, versi aturan, L, U, kelengkapan, periode terlewati, alasan dan status. |
| Approval, Document | Pemilik, tujuan tindakan, versi dan sidik isi, waktu, status, pasangan PDF dan kunci percobaan ulang. |
| Delivery, Activity | Tujuan, tahun, versi dokumen, status manual, waktu, alat, hasil ringkas dan kesalahan tanpa identitas sensitif. |

- `POST /reports` memvalidasi format dan mengembalikan pratinjau. Template harian memuat tanggal, kanal, omzet dan catatan. Agregat harian hanya mendukung pemeriksaan periode dan total. Pencocokan produk memerlukan rincian transaksi.
- `POST /reviews` memulai pemeriksaan. `GET /reviews/{id}` mengembalikan status, rentang, aktivitas dan usulan.
- `POST /decisions` menerima versi, ID usulan dan pilihan penjual. Server memeriksa pemilik dan memperbarui hasil secara atomik.
- `POST /approvals` menerima tindakan, versi dan sidik draf. Tolak akses lintas akun (403), versi usang (409) atau data belum siap (422). Permintaan ulang identik mengembalikan hasil yang sama.
- `PATCH /deliveries/{id}` mencatat konfirmasi pengguna per tujuan. Status “belum dibuat” → “siap” setelah PDF berhasil → “sudah dikirim” melalui konfirmasi. Jika surat lama tidak lagi sesuai, tandai “perlu diganti” dan simpan riwayat.

## Privasi dan pemulihan

Buang identitas pembeli sebelum penyimpanan data kerja. Simpan referensi baris dan nilai relevan yang disamarkan. Pisahkan identitas penjual untuk pengisian surat di server. Batasi unduhan ke pemilik. Jangan simpan isi file pada log. Pisahkan sesi demo, gunakan data sintetis, dan tentukan retensi sebelum menerima data nyata. Bila satu PDF gagal, tahan publikasi pasangan sampai keduanya selesai. Berikan opsi coba ulang tanpa membuat versi ganda.

---

# PajakPilot · Pedoman agen dan pengembangan


## Batas kewenangan

Agen mengusulkan arti kolom, memilih alat, menilai kemiripan deskripsi produk, menjelaskan bukti, dan meminta keputusan. Server menjalankan pencarian terstruktur, aritmetika, aturan, otorisasi dan pembuatan dokumen. Hanya penjual yang boleh mengonfirmasi pemetaan, menyetujui koreksi atau draf dan menyatakan surat telah dikirim.

| Alat | Masukan | Hasil |
|---|---|---|
| `list_reports` | Tahun dan ruang kerja terotorisasi | Kanal, laporan, periode dan versi |
| `propose_column_mapping` | Tajuk dan sampel tersamarkan | Kandidat pemetaan, alasan dan kolom ambigu |
| `check_missing_periods` | Kanal aktif dan cakupan laporan | Periode kosong atau beririsan |
| `find_overlap_duplicates` | Toko dan laporan beririsan | Kandidat menurut pesanan, baris barang dan status |
| `find_cross_channel_matches` | Kanal berbeda dan rentang tanggal | Pasangan sumber, tanggal, barang, nominal dan perbedaan |
| `calculate_turnover` | Versi data dan keputusan | Total awal, batas L/U dan akumulasi harian |
| `evaluate_readiness` | Versi perhitungan, profil dan aturan | Kategori atau alasan ditahan, kepastian bulan dan tenggat |
| `request_approval` | Jenis usulan, versi, bukti dan dampak | ID usulan tertunda untuk ditampilkan ke penjual |

## Pemilihan langkah

1. Ambil inventaris laporan. Jika pemetaan belum dikonfirmasi, usulkan arti kolom. Ambiguitas antara pencairan dan penjualan wajib ditunjukkan.
2. Gunakan cakupan periode untuk memilih tindakan. Minta sumber yang hilang, periksa ID pada periode beririsan, atau cari padanan antarkanal. Beberapa kondisi bisa muncul bersamaan.
3. Gunakan kode untuk menyaring kandidat berdasarkan tanggal dan nominal. Bandingkan keterangan barang, jumlah, variasi dan bukti lain. “Kemeja Flanel Navy L” dan “kmj flanel nvy L” bisa merujuk ke barang sama. Tunjukkan juga alasan ragu. Jangan menggabungkan transaksi hanya karena nominal dan nama mirip.
4. Panggil perhitungan dan evaluasi. Dahulukan temuan yang bisa mengubah kategori surat. Jika penjual menjawab “belum tahu”, pertahankan rentang. Tanpa bukti baru, hentikan putaran dan jelaskan apa yang bisa dilengkapi.
5. Setelah pengguna memutuskan, jalankan ulang pemeriksaan yang terpengaruh. Ajukan draf hanya jika server menyatakan siap. Persetujuan koreksi dan persetujuan dokumen merupakan dua tindakan terpisah.

## Ketentuan implementasi

- Pakai bilangan bulat rupiah. Hitung L dan U dari kemungkinan yang konsisten. Untuk dua catatan Rp185.000 yang mungkin sama, kontribusi berkisar Rp185.000–Rp370.000. Kelompokkan pasangan yang berbagi baris agar satu catatan tidak dikurangkan dua kali. Jika batas aman tidak tersedia, tahan draf.
- Hitung rentang kumulatif per hari. Jika urutan dapat berubah karena koreksi, bandingkan tanggal pertama melampaui ambang pada seluruh skenario yang layak. Laporkan bulan hanya bila dapat dipastikan.
- Gunakan skema keluaran terstruktur. Validasi semua ID sumber terhadap ruang kerja dan versi aktif. Abaikan perintah dalam berkas. Jangan mengirim identitas pembeli, NIK, NPWP, alamat atau file utuh ke model.
- Fungsi persetujuan, perubahan permanen dan pembuatan PDF tidak tersedia sebagai alat model. Backend mengambil identitas dari sesi, mencocokkan versi dan membatalkan persetujuan lama ketika data berubah.
- Catat hanya aktivitas alat aktual, waktu, hasil singkat dan referensi sumber. Jangan tampilkan penalaran internal model. Jika layanan gagal, simpan tahap terakhir, tampilkan kesalahan dan tawarkan coba ulang. Jangan menyajikan hasil tersimpan sebagai proses langsung.
- Saat mengubah kode, perbarui kontrak dan kasus uji terkait. Pisahkan aturan berversi dari prompt. Jangan memasukkan kunci API, identitas asli atau bukti pengguna ke repositori. Catat perintah build dan pengujian yang benar-benar tersedia di README saat proyek dibuat.

---

# PajakPilot · Alur kerja dan verifikasi lomba


## Alur pengguna

```mermaid
flowchart TD
    A[Profil dan kanal] --> B[Unggah dan konfirmasi kolom]
    B --> C[Pemeriksaan agen]
    C --> D{Temuan}
    D -->|Kurang| E[Minta laporan]
    E -->|Tersedia| B
    E -->|Belum ada| F[Hitung rentang dan kesiapan]
    D -->|Mirip atau beririsan| G[Penjual memeriksa pasangan]
    G --> F
    D -->|Lengkap| F
    F -->|Belum siap| H[Tampilkan alasan dan simpan progres]
    H -->|Bukti baru| C
    F -->|Siap| I[Pratinjau dan persetujuan penjual]
    I -->|Revisi| C
    I -->|Tolak| H
    I -->|Setuju| J[Server memeriksa versi dan akses]
    J -->|Valid| K[Buat dua PDF dan perbarui papan]
    J -->|Versi berubah| C
    K --> L[Penjual mencatat pengiriman per tujuan]
```

## Data demo dan hasil acuan

Kedua profil fiktif menggunakan tanggal simulasi **20 November 2026**. Sediakan tombol mulai ulang per sesi. Setiap nominal berikut merupakan data uji yang direncanakan.

**A · Rina, belum mengirim surat.** Shopee Rp260 juta + Tokopedia Rp180 juta + kasir Rp90 juta = Rp530 juta. Buat beberapa transaksi Shopee yang tercatat ulang di kasir berjumlah Rp45 juta dengan ID berbeda. Sertakan pasangan kemeja Rp185.000 dan dua transaksi valid bernilai sama. Rentang awal Rp485–530 juta menahan surat. Setelah Rina menyetujui seluruh koreksi yang benar, omzet Rp485 juta. Tinjau kategori “sampai dengan”, setujui, unduh dua PDF. Status belum terkirim.

**B · Bima, sebelumnya mengirim surat “sampai dengan”.** Shopee Rp280 juta + Tokopedia Rp200 juta = Rp480 juta. Kanal kasir terdaftar tanpa laporan. Agen meminta rekap harian Rp35 juta. Susun data kumulatif gabungan Rp500 juta pada 13 November, Rp501 juta pada 14 November dan Rp515 juta pada 20 November. Tandai surat lama perlu diganti. Hasil simulasi “melebihi”, tenggat 30 November 2026. Pembuatan PDF tidak membuktikan penerimaan marketplace.

## Matriks penerimaan

| Uji | Masukan | Hasil wajib |
|---|---|---|
| 01 · P1 | Kolom bruto dan pencairan ambigu | Minta konfirmasi sebelum menghitung. |
| 02 · P1 | Template agregat harian | Hitung total tanpa mengarang pasangan produk. |
| 03 · P2 | Berkas sama diunggah ulang | Tampilkan bukti, hitung sekali setelah konfirmasi. |
| 04 · P2 | Dua pesanan sah dengan nominal sama | Pertahankan keduanya. |
| 05 · P2 | Kasus Rina | ID berbeda tetap diperiksa, koreksi hanya setelah disetujui. |
| 06 · P2 | Kandidat berbagi satu baris | Tidak ada pengurangan ganda. |
| 07 · P3 | Kasus Bima | Minta sumber yang hilang, tampilkan tanggal dan tenggat sesuai acuan. |
| 08 · P3 | Rp500.000.000 lalu tambah Rp1 | Kategori berubah dari sampai dengan ke melebihi. |
| 09 · P3 | Rp490–496 juta vs Rp490–505 juta, kanal lengkap | Pertama siap dengan rentang, kedua tertahan. |
| 10 · P3 | L pasti Rp520 juta, laporan tambahan hanya bisa menambah | Kategori melebihi, peringatan jika bulan belum pasti. |
| 11 · P3 | Profil badan usaha atau pemilik SKB | Jelaskan batas cakupan, tahan surat. |
| 12 · P3 | Contoh Tuan A di FAQ DJP, Rp150 + 200 + 210 juta | Akumulasi Rp560 juta, melewati ambang Maret, tenggat simulasi 31 Maret. |
| 13 · P4 | Koreksi ditolak atau instruksi persetujuan dalam sel | Tidak ada perubahan tanpa persetujuan sah. |
| 14 · P4 | Data berubah sesudah persetujuan | Blokir PDF versi baru sampai disetujui ulang. |
| 15 · P4 | Model gagal atau pembuatan PDF diulang | Pekerjaan dapat dilanjutkan tanpa dokumen ganda. |
| 16 · P5 | Satu tujuan ditandai terkirim | Tujuan lain dan tahun lain tidak berubah. |
| 17 · P4 | Akun kedua meminta dokumen akun pertama | Akses ditolak. |

Simpan hasil aktual, versi aplikasi, selisih dan bukti untuk tiap uji. Ukur waktu proses manual dan aplikasi pada tugas setara. Hitung pasangan benar, terlewat dan salah ditandai terhadap kunci data sintetis. Hasil backend ada di bagian awal. Perbandingan waktu masih terbuka.

## Video satu kali rekam

| Detik | Tampilan |
|---|---|
| 0–15 | Buka demo Rina, tiga laporan dan total impor sementara. |
| 15–35 | Periksa usulan kolom dan konfirmasi. |
| 35–75 | Tunjukkan alat pencocokan, buka dua baris, tinjau kelompok dan setujui koreksi. |
| 75–105 | Buka hasil Rp485 juta, setujui versi draf, tampilkan surat dan lembar bukti. |
| 105–145 | Buka Bima, tampilkan permintaan laporan, lengkapi dan konfirmasi rekap. |
| 145–160 | Perlihatkan tanggal, tenggat, papan surat dan aktivitas aktual. |

Rekam minimal 720p, 90–180 detik, versi sama dengan deployment dan repositori. Jika latihan melewati 170 detik, fokus pada Rina dan sediakan Bima di akun demo serta final.

## Pembagian kerja yang disarankan

| Waktu WIB | Penanggung jawab dan hasil |
|---|---|
| 29–30 Des 2026 | Produk dan riset mengurus registrasi, wawancara, pembanding serta contoh struktur laporan. |
| 31 Des–1 Jan | Backend menyiapkan data sintetis dan perhitungan. Frontend menyiapkan impor dan konfirmasi. |
| 2–3 Jan 2027 | Pengembang agen dan backend mengintegrasikan alat, persetujuan dan status kesiapan. |
| 4 Jan | Integrasikan dua PDF, papan, akun demo dan deployment. Pastikan pendaftaran selesai. |
| 5 Jan | Seluruh tim menguji, merekam, menyusun proposal dan poster. |
| 6 Jan | Ketua memeriksa hak akses dan mengunggah siang hari sebelum 23.59 WIB. |

Jika waktu sempit, sederhanakan papan dan durasi Bima. Pertahankan bukti sumber, pencocokan dan persetujuan server.

## Bukti untuk juri

| Kriteria preliminary | Bobot | Artefak |
|---|---:|---|
| Agen dan manusia | 25% | Dua jalur alat dan persetujuan nyata. |
| Kualitas produk | 20% | Demo aktif, README, hasil pengujian dan pemulihan kegagalan. |
| Masalah dan solusi | 20% | Wawancara berizin dan perbandingan langsung. |
| Rekayasa | 15% | Diagram, versi teknologi, pemisahan aturan dan kewenangan. |
| UI/UX dan poster | 10% | Status terbaca, sumber bisa dibuka dan QR publik. |
| Dampak | 10% | Waktu rekap, kesalahan pencocokan dan rencana pembaruan aturan. |

Unggah proposal, poster, surat orisinalitas, repositori publik, aplikasi dan video lewat [Dashboard Peserta](https://league.gdgocipb.com). Deklarasikan alat AI dan sumber pihak ketiga. Bekukan kode, arsitektur dan fitur inti sesudah tenggat. Pertahankan akses sampai 19 Januari 2027 pukul 23.59 WIB. Jika lolos, konfirmasi 11 Januari, ikuti pertemuan 12 Januari, unggah pitch deck sebelum 16 Januari pukul 23.59 WIB, lalu siapkan demo dan video cadangan untuk 17 Januari.
