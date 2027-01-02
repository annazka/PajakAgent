# PajakAgent

**Periksa dulu, baru tanda tangan.**

Penjual online perorangan diminta menandatangani surat pernyataan omzet: sampai dengan Rp500 juta setahun, atau melebihi. Masalahnya, omzet itu tersebar di Shopee, Tokopedia, dan toko sendiri, dan satu pesanan sering tercatat dua kali. PajakAgent mencocokkan semua laporan itu, menanyakan hal yang meragukan ke penjualnya, lalu menyiapkan surat dan lembar bukti hitungannya.

Dibuat untuk Tech League 2026, cabang Software Development. Ini simulasi dengan data fiktif. Bukan aplikasi resmi DJP dan bukan pengganti konsultan pajak.

![Halaman ringkasan PajakAgent](gambar/ringkasan.png)

## Fitur utama (key features)

- **Membaca laporan apa adanya.** Berkas .xlsx atau .csv dari Shopee, Tokopedia, dan TikTok Shop dikenali dari nama kolomnya. Toko sendiri boleh memakai total per hari atau catatan per transaksi. Nama dan alamat pembeli tidak disimpan.
- **Menemukan pesanan yang tercatat dua kali.** Pesanan Shopee yang ikut dicatat di kasir tetap ketemu walaupun namanya disingkat, misalnya "Kemeja Flanel Navy L" dan "kmj flanel nvy L".
- **Menemukan periode yang kosong atau bertumpuk**, supaya tidak ada bulan yang terlewat atau terhitung dua kali.
- **Jujur soal yang belum pasti.** Selama masih ada yang meragukan, omzet ditulis sebagai rentang dan suratnya ditahan.
- **Menyiapkan dua PDF.** Surat pernyataan memakai lampiran resmi PMK 37/2025. Lembar bukti memuat hitungan sampai ke baris asalnya.
- **Mencatat tenggat dan pengiriman** untuk tiap marketplace.

## Cara kerja agennya

Agen memeriksa laporan dengan memanggil alat satu per satu, lalu berhenti setiap kali butuh keputusan penjual. Di gambar ini, kotak emas diputuskan penjual dan kotak biru tua dikerjakan agen.

```mermaid
flowchart TD
  A(["Mengunggah laporan dan mencocokkan totalnya"]) --> B["Mencari periode kosong, berkas bertumpuk, dan pesanan mirip"]
  B --> C(["Menjawab: ini penjualan yang sama atau bukan?"])
  C --> D["Menghitung omzet dan menilai kesiapan surat"]
  D --> E(["Membaca isi suratnya, lalu menyetujui"])
  E --> F["Membuat dua PDF"]
  F --> G(["Menandatangani dan mengirim sendiri"])
  classDef penjual fill:#c9a45c,stroke:#8a6d3b,color:#14213d
  classDef agen fill:#14213d,stroke:#c9a45c,color:#ffffff
  class A,C,E,G penjual
  class B,D,F agen
```

Kalau ada yang belum cocok, penjual mengubah laporan atau jawabannya, lalu agen memeriksa ulang dari awal.

- **Yang dipilih Gemini:** urutan pemeriksaan, lewat pemanggilan fungsi (*function calling*), dan pasangan mana yang nama barangnya masih meragukan.
- **Yang dikerjakan kode:** pencarian pasangan, semua hitungan, aturan pajak, dan pembuatan PDF. Jadi angkanya selalu bisa ditelusuri dan tidak bergantung pada jawaban model.
- **Yang diputuskan penjual:** arti angka di laporannya, pesanan mana yang sama, persetujuan surat, dan tanda sudah dikirim. Agen tidak punya alat untuk menyetujui atau mengirim apa pun.

Kata-kata di nama barang diganti kode sebelum dikirim ke Gemini, kecuali beberapa kata umum seperti "kemeja" dan ukuran baju. Nama penjual, NPWP, alamat, nomor pesanan, dan nominal tidak pernah dikirim. Langkah agen bisa dilihat lewat tombol "Agen pemeriksa" di kiri bawah. Kalau Gemini tidak menjawab, penjual bisa mencoba lagi atau melanjutkan tanpa Gemini.

## Teknologi (tech stack)

| Bagian | Yang dipakai |
|---|---|
| Halaman web | HTML, CSS, dan JavaScript biasa, tanpa framework dan tanpa tahap build |
| Server | Node.js dengan modul bawaannya, `node:http` dan `node:sqlite` |
| Agen | Gemini API dengan function calling |
| Data | SQLite, satu berkas |
| Membaca berkas | Papa Parse untuk CSV, read-excel-file untuk Excel |
| Memeriksa masukan | Zod |
| PDF | pdf-lib |

Isi foldernya:

- `src/server.mjs`: API, sesi, dan penyimpanan
- `src/agent.mjs`: urutan kerja agen dan panggilan ke Gemini
- `src/format.mjs`, `src/excel.mjs`: pembaca laporan
- `src/match.mjs`: pencarian pesanan yang mirip
- `src/domain/`: hitungan omzet dan aturan kesiapan surat
- `src/dokumen.mjs`: surat dan lembar bukti
- `web/`: halaman web
- `uji/`: uji otomatis
- `data-demo/`: laporan contoh, semuanya fiktif

Aturan pencocokan, format laporan, dan daftar API ada di [CATATAN-TEKNIS.md](CATATAN-TEKNIS.md). Catatan sebelum aplikasinya dibuat ada di [RANCANGAN.md](RANCANGAN.md).

## Kebutuhan sistem (system prerequisites)

- Node.js 24 atau lebih baru. Versi ini diuji di 24.14.1.
- npm, yang sudah ikut terpasang bersama Node.js.
- Browser yang masih diperbarui, misalnya Chrome, Edge, Firefox, atau Safari, di laptop maupun ponsel.
- Kunci Gemini dari [Google AI Studio](https://aistudio.google.com/apikey), kalau mau memakai Gemini.

Tidak perlu memasang database.

## Pengaturan (environment variables)

Semuanya boleh kosong. Di laptop, tulis di berkas `.env.local`. Berkas itu tidak ikut ke repositori.

| Nama | Isi bawaan | Kegunaan |
|---|---|---|
| `GEMINI_API_KEY` | kosong | Kunci Gemini. Kalau kosong, aplikasi berjalan tanpa Gemini. |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Nama model Gemini yang dipakai. |
| `PORT` | `3100` | Port server. |
| `HOST` | `127.0.0.1` | Alamat server. Isi `0.0.0.0` supaya bisa dibuka dari luar. |
| `PAJAKAGENT_DB` | `demo.sqlite` | Lokasi berkas SQLite. |

## Menjalankan (getting started)

```bash
git clone https://github.com/annazka/PajakAgent.git
cd PajakAgent
npm ci
npm start
```

Buka http://127.0.0.1:3100.

Untuk memakai Gemini, buat `.env.local` berisi baris ini lalu jalankan ulang:

```ini
GEMINI_API_KEY=isi_kuncimu
```

Menjalankan uji otomatis:

```bash
npm test
```

Untuk memasangnya online, pakai `Dockerfile` yang sudah ada. Langkahnya di [CATATAN-TEKNIS.md](CATATAN-TEKNIS.md#memasang-online).

## Contoh pemakaian (usage example)

**Bima, omzetnya ternyata lewat batas.** Contoh ini langsung terbuka di kunjungan pertama.

1. Di Ringkasan tertulis omzet Rp480 juta, tapi laporan Toko Fisik belum ada. Klik **Lengkapi laporan**.
2. Klik **Pakai berkas contoh Bima**, lalu **Unggah laporan Toko Fisik**.
3. Cocokkan totalnya, lalu klik **Ya, angkanya benar**.
4. Agen bertanya apakah rekap tokonya sudah memuat pesanan marketplace. Klik **Jawab**, lalu **Tidak, terpisah**.
5. Omzetnya menjadi Rp515 juta, lewat batas pada 14 November, dan tenggat suratnya 30 November.
6. Buka **Surat**, baca isinya, klik **Setujui dan buat 2 PDF**, lalu unduh keduanya.

**Rina, 30 pesanannya tercatat dua kali.** Klik nama penjual di kanan atas, lalu **Contoh Rina**.

1. Omzetnya tertulis antara Rp485 juta dan Rp530 juta. Klik **Cek pesanan mirip**.
2. Periksa pasangannya, klik **Sisanya penjualan sama**, lalu **Hitung ulang**.
3. Omzetnya menjadi Rp485 juta, jadi suratnya "sampai dengan Rp500 juta".

![Halaman pesanan mirip](gambar/pesanan-mirip.png)

Untuk memakai laporan sendiri, buka **Laporan**, lalu **Pemeriksaan baru**. Berkas latihan lain ada di [data-demo](data-demo/README.md).

## Akun demo (demo credentials)

Tidak perlu akun atau kata sandi. Buka halamannya dan data contoh Bima langsung tampil.

Setiap browser punya data sendiri yang tidak bisa dibuka orang lain. Datanya dihapus otomatis setelah 7 hari. Untuk mulai dari awal, buka **Data penjual**, lalu **Hapus semua data**.

## Batas simulasi

- Tanggal simulasinya 20 November 2026, jadi penjualan yang dihitung 1 Januari sampai 20 November 2026.
- Hanya untuk penjual perorangan yang memenuhi syarat pajak UMKM. Badan usaha dan pemilik SKB tidak mendapat surat.
- Nama kolom Shopee, Tokopedia, dan TikTok Shop disusun dari sumber publik dan belum dicoba dengan laporan asli. Karena itu penjual selalu diminta mencocokkan totalnya dulu.
- Jangan memasukkan NPWP, alamat, atau laporan toko sungguhan.

## Lisensi dan sumber (license & acknowledgments)

Lisensi kode aplikasi ini belum ditetapkan tim.

- **Pustaka:** [Papa Parse](https://www.papaparse.com) 5.7.2, [Zod](https://zod.dev) 4.6.7, [pdf-lib](https://pdf-lib.js.org) 1.17.1, dan [read-excel-file](https://www.npmjs.com/package/read-excel-file) 9.3.33. Semuanya berlisensi MIT.
- **Huruf:** Playfair Display dan Source Sans 3, lisensi SIL Open Font License 1.1. Teks lisensinya ada di `web/huruf`.
- **Ikon dan gambar** di folder `web` dibuat khusus untuk aplikasi ini.
- **Aturan pajak dan lampiran surat:** [PMK 37/2025](https://www.pajak.go.id/id/peraturan/QZdnBJmdY4-37-tahun-2025), serta [FAQ DJP untuk penjual](https://static.pajak.go.id/sites/default/files/2026-09/FAQ%20PMK%2037%20Tahun%202025%20bagi%20penjual_versi%202.0_24092026_1.pdf).
- **Data contoh** dibuat tim. Tidak ada nama, toko, atau transaksi sungguhan di dalamnya.
