// Bagian halaman web yang tidak menyentuh tampilan.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as d from '../web/data.js'

test('periode diambil dari nama berkas ekspor, dan dibiarkan kalau tidak jelas',()=>{
  const baca=nama=>d.periodeBerkas(nama,2026,'2026-11-20')
  assert.deepEqual(baca('Order.all.20260101_20260131.xlsx'),['2026-01-01','2026-01-31'])
  assert.deepEqual(baca('pesanan 2026-02-01 sampai 2026-02-28.csv'),['2026-02-01','2026-02-28'])
  // Setelah tanggal simulasi datanya belum ada, jadi akhirnya dipotong.
  assert.deepEqual(baca('Order.all.20261101_20261130.xlsx'),['2026-11-01','2026-11-20'])
  for(const nama of ['penjualan.csv','toko_2026.xlsx','Order.all.20250101_20250131.xlsx','20260131_20260101.csv','20260140_20260199.csv'])
    assert.equal(baca(nama),null,nama)
})

test('bulan yang kosong disebut namanya',()=>{
  const kosong=(start,end,...tanggal)=>d.bulanKosong({start,end,rows:tanggal.map(date=>({date}))})
  assert.equal(kosong('2026-01-01','2026-03-31','2026-01-05','2026-02-01','2026-03-09'),'')
  assert.equal(kosong('2026-01-01','2026-03-31','2026-01-05','2026-03-09'),'Februari')
  assert.match(kosong('2026-01-01','2026-06-30','2026-01-05','2026-05-09'),/^Februari sampai April dan Juni$/)
})

test('tenggat yang sudah lewat tidak ditulis sebagai hari negatif',()=>{
  const sisa=deadline=>d.sisaTenggat({until:'2026-11-20',turnover:{deadline}})
  assert.deepEqual(['2026-11-30','2026-11-20','2026-03-31'].map(sisa),['10 hari lagi','Hari ini','Sudah lewat 234 hari'])
})
