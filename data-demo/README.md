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

## Versi yang bisa dibaca backend sekarang

Backend pada commit `93abd1f` menerima CSV dengan pemisah koma, tanggal `YYYY-MM-DD`, dan nama kolom tertentu. File di `rina/` dan `bima/` sengaja beragam, jadi belum bisa dibaca langsung. Folder `siap-impor/` berisi transaksi yang sama dalam format yang diterima. Untuk Shopee, variasi digabung ke nama produk. Untuk kasir, status diisi `selesai`.

Hasil uji memakai `parseReport` dan `review` tanpa Gemini, 30 Desember 2026:

- **Bima sesuai acuan.** Rp480 juta menjadi Rp515 juta, lewat batas 14 November, tenggat 30 November.
- **Rina belum sesuai acuan.** Ditemukan 16 dari 30 pasangan, tanpa jebakan yang ikut terpilih. Setelah koreksi omzetnya Rp505.840.000, bukan Rp485.000.000, sehingga jenis suratnya menjadi "melebihi".
- **Penyebabnya:** kandidat hanya dicari pada tanggal dan nominal yang sama persis. Dari 14 pasangan yang terlewat, 11 berbeda tanggal dan 3 berbeda tanggal serta nominal.

## File lain

- `template_rekap_harian.xlsx`: template kosong untuk toko fisik.
- `uji/`: file kecil untuk satu kasus uji per file.
- `kunci/`: jawaban yang benar. Pakai untuk memeriksa hasil. **Jangan dibaca aplikasi atau dikirim ke AI**, karena hasil deteksinya jadi tidak jujur.

## Yang perlu dicek tim

Nama kolomnya dibuat mirip laporan marketplace, tetapi **bukan format resmi**. Cocokkan dengan laporan asli dari Seller Centre sebelum membuat fitur impor. Format kasir sengaja dibuat berbeda: pemisah titik koma dan tanggal hari/bulan/tahun.
