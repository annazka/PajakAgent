# Data demo PajakAgent

Semua data di folder ini **fiktif**. Tanggal simulasinya 20 November 2026.

## Kasus Rina: terlihat lewat batas, padahal tidak

| File | Baris data | Total penjualan |
|---|---:|---:|
| `rina/shopee_rina_2026.xlsx` | 212 | Rp260.000.000 |
| `rina/tokopedia_rina_2026.csv` | 152 | Rp180.000.000 |
| `rina/kasir_rina_2026.csv` | 131 | Rp90.000.000 |
| **Total awal** | | **Rp530.000.000** |
| **Setelah koreksi** | | **Rp485.000.000** |

Yang sengaja dimasukkan:

- 30 pesanan Shopee dicatat ulang di kasir, totalnya Rp45.000.000. Contohnya baris 185 di Shopee dan baris 111 di kasir.
- 3 dari 30 pasangan itu nominalnya sedikit berbeda.
- 5 pasangan tanggal dan nominalnya mirip, tetapi barangnya berbeda. Ini jebakan dan harus tetap dihitung.
- 2 pesanan Shopee yang sama persis di baris 162 dan 163, tetapi keduanya sah.

## Kasus Bima: terlihat aman, padahal lewat

| File | Baris data | Total penjualan |
|---|---:|---:|
| `bima/shopee_bima_2026.xlsx` | 271 | Rp280.000.000 |
| `bima/tokopedia_bima_2026.csv` | 200 | Rp200.000.000 |
| **Total awal** | | **Rp480.000.000** |
| `bima/toko_fisik_bima_2026.xlsx` | 140 | Rp35.000.000 |
| **Setelah dilengkapi** | | **Rp515.000.000** |

Unggah dua file marketplace dulu. File toko fisik diunggah setelah agen memintanya. Totalnya tepat Rp500 juta pada 13 November dan Rp501 juta pada 14 November.

## Bisa langsung diunggah

Backend membaca semua file di `rina/` dan `bima/` apa adanya. Folder `siap-impor/` berisi transaksi yang sama dalam format template, untuk membandingkan hasil.

Hasil uji pencocokan tanpa Gemini, 31 Desember 2026:

- **Rina sesuai acuan.** Ditemukan 30 dari 30 pasangan. Kelima jebakan masuk label lemah dan tetap dihitung. Rentang awal Rp485–530 juta, setelah koreksi Rp485.000.000.
- **Bima sesuai acuan.** Rp480 juta menjadi Rp515 juta setelah rekap toko dijawab terpisah dari marketplace. Lewat batas 14 November, tenggat 30 November.

Hasil ini hanya untuk data demo. Belum menunjukkan ketepatan pada laporan sungguhan.

## File lain

- `template_rekap_harian.xlsx`: template kosong untuk toko fisik.
- `uji/`: file kecil untuk satu kasus uji per file.
- `kunci/`: jawaban yang benar. Pakai untuk memeriksa hasil. **Jangan dibaca aplikasi atau dikirim ke AI**, karena hasil deteksinya jadi tidak jujur.

## Yang perlu dicek tim

Nama kolomnya dibuat mirip laporan marketplace, tetapi **bukan format resmi**. Cocokkan dengan laporan asli dari Seller Centre sebelum dipakai untuk data nyata. Format kasir sengaja dibuat berbeda: pemisah titik koma dan tanggal hari/bulan/tahun.
