# Catatan teknis

Pegangan untuk tim. Gambaran umum dan cara menjalankannya ada di [README.md](README.md).

## Yang dikerjakan Gemini

Gemini dipanggil dengan function calling untuk dua hal:

1. **Memilih alat berikutnya** dari alat yang tersedia, misalnya `find_overlap_duplicates` atau `find_cross_channel_matches`. Alat hanya tersedia kalau ada bahannya. Yang dikirim hanya jumlah laporan, jumlah periode kosong, dan jumlah temuan.
2. **Menandai pasangan yang meragukan** lewat `flag_uncertain_pairs`, paling banyak 50 pasangan per pemeriksaan. Kata di nama barang diganti kode yang hanya berlaku di dalam satu pasangan. Singkatan dan kata lengkapnya mendapat kode yang sama.

Hasilnya ada di `findings[].assessment`: `similar`, `uncertain`, atau `manual` untuk yang di luar 50 pasangan atau namanya lebih dari 120 karakter. Label ini hanya saran. Omzet tetap dihitung dari jawaban penjual.

Dua uji langsung dengan `gemini-3.5-flash-lite` cocok 10 dari 10 pada data buatan, sebelum aturan pencocokan di bawah dipakai. Kemiripan nama tidak membuktikan penjualannya sama, dan sinonim tanpa kata yang sama bisa terlewat.

Kalau Gemini gagal dua kali, pemeriksaan berhenti dengan `error`. Penyebabnya tercatat di log server: HTTP 400 atau 403 berarti kuncinya salah, 404 nama modelnya salah, 429 kuotanya habis. Penjual bisa mencoba lagi atau melanjutkan tanpa Gemini.

## Pencocokan pesanan dan rentang omzet

**Marketplace dengan kasir.** Pasangan dicari kalau tanggalnya beda paling banyak 2 hari dan nilainya beda paling banyak 10%. `label` berisi `strong` kalau lebih dari separuh katanya cocok serta ukuran dan jumlahnya tidak berbeda. Selain itu `weak`. Hanya `strong` yang masuk rentang omzet. Yang `weak` tetap dihitung dua-duanya kecuali penjual menjawab lain, dan yang ditampilkan paling banyak 200 dengan nilai terbesar. Kalau dijawab sama, nilai marketplace yang dipakai.

**Dua berkas dari tempat jualan yang sama.** Nomor pesanan dan tanggal yang sama di dua berkas ditanyakan sebagai `overlap`. Yang dipertahankan status terbarunya, lalu nilai terbesarnya. Baris kembar di dalam satu berkas dianggap dua penjualan.

**Gabungan keduanya.** Satu pesanan yang muncul di dua berkas marketplace dan sekali di kasir dihitung sekali. Salinan laporan tidak ditawari pasangan kasir, kecuali penjual menjawab itu penjualan lain.

**Status pesanan.** Yang batal tidak dihitung. Yang masih berjalan dihitung dari nol sampai penuh. Status lain menahan surat.

**Rekap harian toko.** Selama penjual belum menjawab bahwa rekapnya terpisah dari marketplace, nilainya dihitung dari nol sampai penuh.

Batas 2 hari dan 10% cocok untuk data contoh dan belum diuji dengan data nyata.

## Format laporan

Laporan dikenali dari nama kolomnya: Shopee, Tokopedia dan TikTok Shop yang formatnya sama, Tokopedia lama, atau template. Pemisah koma, titik koma, dan tab bisa dibaca, begitu juga tanggal hari/bulan/tahun. Kolom yang artinya ambigu ditolak. Kolom pembeli tidak disimpan.

Omzet memakai harga sebelum diskon, mengikuti definisi peredaran bruto di PMK 37/2025 pasal 1 angka 10. Untuk Shopee dipakai Harga Awal × Jumlah kalau kolomnya ada. `reports[].amountFrom` menyebut kolom yang dipakai.

Isi berkas menentukan sendiri apakah ini catatan per transaksi atau total per hari. Total per hari hanya untuk toko sendiri. Baris total dan baris contoh dilewati, jumlahnya ada di `reports[].skipped`.

**Nama kolomnya disusun dari sumber publik dan belum dicoba dengan laporan asli.** Tafsir harga sebelum diskon juga perlu ditinjau tim.

## API

Alamatnya sama dengan halaman webnya, dengan atau tanpa awalan `/api`. Semua permintaan selain `POST /sessions` membawa `Authorization: Bearer <token>`. Semua tindakan pada pemeriksaan membawa `id` dan `version` terbaru, lalu menjawab dengan pemeriksaan versi terbaru.

| Permintaan | Isi | Hasil |
|---|---|---|
| `POST /sessions` | | `token`, berlaku 7 hari |
| `DELETE /sessions` | | Semua data sesi ini dihapus |
| `GET /reviews` | | 20 pemeriksaan terakhir |
| `POST /reviews` | `seller`, `year`, `profile`, `channels`, `eligibility`, `history` | Pemeriksaan baru |
| `GET /reviews/{id}` | | Satu pemeriksaan lengkap |
| `DELETE /reviews/{id}` | | Pemeriksaan dihapus |
| `POST /reports` | `report` berisi `channel`, `file`, `start`, `end`, dan `csv` atau `xlsx` (base64) | Laporan dibaca |
| `POST /reports` | `remove` berisi id laporan | Laporan dihapus |
| `POST /decisions` | `kind: "mapping"`, `confirm: true` | Angka di laporan dikonfirmasi |
| `POST /decisions` | `kind: "correction"`, `choices` berisi `id` dan `choice`: `same`, `different`, `unknown` | Jawaban pesanan mirip |
| `POST /decisions` | `kind: "recap"`, `report`, `includes`: `no`, `yes`, `unknown` | Rekap memuat pesanan marketplace atau tidak |
| `POST /eligibility` | `eligibility`, `history` | Syarat pajak dan riwayat surat |
| `POST /identity` | `identity` berisi `name`, `npwp`, `address`, `city`, atau `null` | Identitas untuk PDF |
| `POST /reviews/retry` | `local` | Mengulang setelah Gemini gagal. `true` untuk lanjut tanpa Gemini, `false` untuk memakainya lagi |
| `POST /approvals` | `approve: true`, `digest`, `key` | Dua PDF dibuat |
| `GET /documents/{id}/statement` | | Surat pernyataan |
| `GET /documents/{id}/evidence` | | Lembar bukti |
| `PATCH /deliveries` | `channel`, `sent: true` | Surat ditandai sudah dikirim |

Contoh isi `eligibility` dan `history` untuk Bima:

```json
{"eligibility":"confirmed","history":{"Shopee":"sampai dengan","Tokopedia":"sampai dengan"}}
```

`eligibility` berisi `confirmed`, `unknown`, atau `ineligible`. `history` berisi jenis surat terakhir untuk tiap marketplace, `none` kalau belum pernah mengirim, atau `unknown`.

Yang perlu diingat:

- Mengubah laporan, jawaban, identitas, atau riwayat membatalkan surat yang sudah dibuat.
- `status.actions` menyebut `surat awal`, `perlu diganti`, atau `sudah sesuai` untuk tiap tujuan. `status.warning` harus ditampilkan kalau ada isinya.
- Tanda terkirim disimpan di `sentHistory`. Kalau penjual membetulkan riwayatnya lewat `/eligibility`, tanda yang berbeda ikut dihapus.
- `daily` boleh tidak dikirim. Kalau dikirim dan tidak cocok dengan isi berkasnya, berkasnya ditolak.
- `key` pada `/approvals` membuat permintaan yang sama persis aman diulang.
- Batasnya: 1 MB per permintaan, sekitar 700 KB per berkas Excel, 2.000 baris per berkas, dan 20 pemeriksaan per sesi.
- Kode galat: 401 sesi habis, 403 bukan miliknya, 409 versinya sudah berubah, 413 terlalu besar, 422 isiannya bermasalah. Pesannya di `error`, sudah dalam bahasa penjual.

## Memasang online

`Dockerfile` menjalankan `src/web.mjs` di port 3100, atau `PORT` dari hosting. Datanya di `/data/pemeriksaan.sqlite`.

1. Hubungkan repositori ini ke hosting yang bisa menjalankan Dockerfile, misalnya Railway atau Render.
2. Pasang penyimpanan tetap (*volume* atau *disk*) di `/data`. Tanpa itu, data pengunjung hilang setiap server dimulai ulang.
3. Isi `GEMINI_API_KEY` lewat pengaturan rahasia hosting, jangan di repo. Batasi juga kuota kuncinya, karena aplikasi ini bisa dibuka siapa saja tanpa kata sandi.
4. Jalankan satu server saja, karena SQLite memakai satu berkas.

Catatan per layanan:

- **Railway:** volumenya milik root, jadi tambahkan variabel `RAILWAY_RUN_UID=0` ([dokumentasinya](https://docs.railway.com/reference/volumes)).
- **Render gratisan:** servernya tidur setelah 15 menit tanpa pengunjung, butuh sekitar satu menit untuk bangun, dan berkasnya hilang ([dokumentasinya](https://render.com/docs/free)).
- **Vercel** tidak cocok, karena aplikasi ini butuh server yang terus menyala dan berkas yang tersimpan.

Dockerfile ini belum pernah dicoba di layanan hosting.

## Uji

`npm test` menjalankan semua uji di `uji/`, dan uji di `tests/` kalau foldernya ada. Gemini diganti tiruan, jadi tidak memakai kuota.

Hasil acuan dari `data-demo`, tanpa Gemini:

- **Rina:** 30 pasangan kuat dan 5 lemah, semuanya sesuai kunci. Rp485 sampai 530 juta, lalu Rp485 juta setelah dijawab.
- **Bima:** Rp480 juta, lalu Rp515 juta setelah laporan tokonya masuk. Lewat batas 14 November, tenggat 30 November.

Yang belum dicoba: laporan toko asli, Dockerfile di hosting, Gemini asli dengan aturan pencocokan yang sekarang, dan 28 uji lama milik tim.

## Sumber aturan

[PMK 37/2025 pasal 6 dan 7](https://www.pajak.go.id/id/peraturan/QZdnBJmdY4-37-tahun-2025) beserta lampiran halaman 14, dan [FAQ DJP](https://static.pajak.go.id/sites/default/files/2026-09/FAQ%20PMK%2037%20Tahun%202025%20bagi%20penjual_versi%202.0_24092026_1.pdf) halaman 4 sampai 6.

Simulasi menganggap penjualnya perorangan yang memenuhi syarat PP 55/2022 jo. PP 20/2026. Sebelum dipakai sungguhan, periksa lagi syarat awal tahun, template resmi, perlakuan voucher, ongkir, dan retur, serta kebijakan tiap marketplace. Kolom penyesuaian yang tidak nol membuat barisnya ditahan untuk diperiksa.
