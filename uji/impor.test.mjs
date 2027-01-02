// Kesalahan yang wajar dilakukan penjual harus dijawab dengan pesan yang bisa langsung ditindaklanjuti.
import test from 'node:test'
import assert from 'node:assert/strict'
import {buka,isi,PESANAN,KASIR} from './alat.mjs'
import {toRupiah} from '../src/format.mjs'

const mulai=async()=>{const x=await buka();await x.mulai('Penjual Demo','none',[['Shopee','market'],['Kasir','cashier']]);return x}
const baris='A,2026-02-02,Kaos,Hitam,1,Selesai,50000', nota='1,2026-02-02,Kaos,Hitam,1,50000'

test('nominal bulat dengan berbagai cara menulis terbaca, sisanya ditolak',()=>{
  for(const t of ['185000','185000.00','185000,00','185000.0','Rp 185.000,-','185.000,00','185,000.00','IDR 185,000']) assert.equal(toRupiah(t),185000,t)
  for(const t of ['185000.50','18.50','1.5','-185000','(185000)','185 ribu','']) assert.ok(Number.isNaN(toRupiah(t)),t)
})

test('isi berkas menentukan sendiri apakah ini rekap harian atau catatan per transaksi',async()=>{
  const x=await mulai(), tanpa={daily:undefined}
  await x.unggah('Kasir','tanggal,omzet\n2026-02-02,500000',{...tanpa,end:'2026-06-30'})
  assert.deepEqual([x.s.reports[0].rows[0].daily,x.s.reports[0].includes],[true,'unknown'])
  await x.unggah('Kasir',KASIR+nota.replace('02-02','07-02'),{...tanpa,start:'2026-07-01'})
  assert.deepEqual([x.s.reports[1].rows[0].daily,x.s.reports[1].includes],[false,'no'])
  const coba=async(channel,csv,lain)=>(await x.coba('/reports',{report:{channel,file:'a.csv',start:'2026-07-01',end:'2026-11-20',csv,...lain}})).isi.error
  assert.match(await coba('Kasir',KASIR+nota,{daily:true}),/satu per satu, bukan total per hari/)
  assert.match(await coba('Kasir','tanggal,omzet\n2026-08-02,1',{daily:false}),/total per hari, bukan/)
  assert.match(await coba('Shopee','tanggal,omzet\n2026-08-02,1'),/nomor pesanan dan nama produk/)
  await x.tutup()
})

test('baris total dan baris contoh template tidak ikut dihitung',async()=>{
  const x=await mulai()
  await x.unggah('Shopee',PESANAN+baris+'\nTotal,,,,,,50000')
  assert.deepEqual([x.s.reports[0].rows.length,x.s.reports[0].skipped],[1,1])
  await x.unggah('Kasir','template_rekap_harian.xlsx',{daily:undefined}).then(()=>assert.fail('template kosong harus ditolak'),e=>assert.match(e.message,/tidak berisi baris penjualan/))
  await x.unggah('Kasir','tanggal,omzet,catatan\n2026-02-02,350000,"contoh, hapus baris ini"\n2026-02-03,20000,\nJumlah total,20000,',{daily:undefined})
  assert.deepEqual(x.s.reports[1].rows.map(r=>r.amount),[20000])
  // Produk yang namanya diawali "Total" tetap penjualan.
  await x.unggah('Shopee',PESANAN+'B,2026-02-02,Total,Hitam,1,Selesai,70000')
  assert.equal(x.s.reports[2].rows[0].amount,70000)
  await x.tutup()
})

test('periode, tempat jualan, dan kolom yang salah disebut sebabnya',async()=>{
  const x=await mulai()
  const coba=async lain=>{const q=await x.coba('/reports',{report:{channel:'Shopee',file:'a.csv',start:'2026-01-01',end:'2026-11-20',csv:PESANAN+baris,...lain}});assert.equal(q.kode,422);return q.isi.error}
  assert.match(await coba({start:'2026-05-01',end:'2026-04-01'}),/awal laporan harus sebelum tanggal akhir/)
  for(const lain of [{start:'2025-12-01'},{end:'2026-11-21'},{end:'2027-01-02'}]) assert.match(await coba(lain),/1 Januari 2026 dan 20 November 2026/)
  assert.match(await coba({channel:'Lazada'}),/Lazada tidak terdaftar/)
  assert.match(await coba(isi('uji/kolom_ambigu.csv')),/“ID”, “Tgl”, “Total Diterima”, “Total Akhir” belum dikenali/)
  assert.match(await coba({csv:'No. Pesanan,Tanggal,Produk,Status\nA,2026-02-02,Kaos,Selesai'}),/satu kolom omzet/)
  assert.match(await coba({csv:PESANAN+'A,2026-02-02,Kaos,Hitam,1,,50000'}),/Data status kosong pada baris 2/)
  await x.tutup()
})

test('beberapa baris salah disebut sekaligus supaya tidak dibetulkan satu per satu',async()=>{
  const x=await mulai(), salah=['A,2026-02-30,Kaos,Hitam,1,Selesai,50000','B,2026-02-02,Kaos,Hitam,1,Selesai,-5','C,2025-02-02,Kaos,Hitam,1,Selesai,50000','D,2026-02-02,Kaos,Hitam,1,Selesai,abc']
  const pesan=async n=>(await x.coba('/reports',{report:{channel:'Shopee',file:'a.csv',start:'2026-01-01',end:'2026-11-20',csv:PESANAN+[baris,...salah.slice(0,n)].join('\n')}})).isi.error
  assert.match(await pesan(1),/baris 3\b/i);assert.doesNotMatch(await pesan(1),/baris 4|lain/i)
  const empat=await pesan(4)
  for(const b of ['baris 3','baris 4','baris 5']) assert.match(empat,RegExp(b,'i'))
  assert.match(empat,/1 baris lain juga bermasalah/);assert.doesNotMatch(empat,/baris 6/i)
  await x.tutup()
})

test('permintaan rusak dijawab rapi tanpa membocorkan galat program',async()=>{
  const x=await mulai()
  for(const isi of ['null','[]','"teks"','{rusak']){
    const q=await x.minta('POST','/reports',isi)
    assert.equal(q.kode,422);assert.match(q.isi.error,/^Permintaan tidak bisa dibaca/)
  }
  for(const report of [null,[],'teks',{}]) assert.equal((await x.coba('/reports',{report})).kode,422)
  await x.tutup()
})
