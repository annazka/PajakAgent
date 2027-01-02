// Penjual sering mengunduh laporan yang periodenya beririsan, jadi pesanan yang sama muncul di dua berkas.
import test from 'node:test'
import assert from 'node:assert/strict'
import {buka,rina,kuat,PESANAN,KASIR} from './alat.mjs'

const satu=[['Shopee','market']], dua=[...satu,['Kasir','cashier']]
const mulai=async(channels=satu)=>{const x=await buka();await x.mulai('Penjual Demo','none',channels);return x}

test('laporan Rina diunggah dua kali tetap berakhir di Rp485 juta',async()=>{
  const x=await buka();await rina(x)
  await x.unggah('Shopee','rina/shopee_rina_2026.xlsx');await x.cek()
  await x.semua('same')
  assert.deepEqual(x.rentang(),[485000000,485000000])
  await x.tutup()
})

test('pesanan yang sudah dipasangkan dengan kasir tetap ditanyakan kalau berkasnya diunggah lagi',async()=>{
  const x=await buka();await rina(x);await x.semua('same')
  assert.equal(x.s.turnover.lower,485000000)
  await x.unggah('Shopee','rina/shopee_rina_2026.xlsx');await x.cek()
  assert.equal(x.s.findings.filter(f=>f.kind==='overlap'&&!f.choice).length,212)
  await x.semua('same')
  assert.deepEqual(x.rentang(),[485000000,485000000]);assert.equal(x.s.status.category,'sampai dengan')
  await x.tutup()
})

test('berkas yang sama diunggah tiga kali dihitung sekali',async()=>{
  const x=await mulai()
  for(let i=0;i<3;i++)await x.unggah('Shopee',PESANAN+'A,2026-02-02,Kaos,Hitam,1,Selesai,300000')
  await x.cek();assert.equal(x.s.findings.length,2)
  await x.semua('same');assert.deepEqual(x.rentang(),[300000,300000])
  await x.tutup()
})

test('variasi berbeda dalam satu pesanan tidak dianggap baris ganda',async()=>{
  const x=await mulai(), hitam='A,2026-10-16,Kaos Polos,Hitam M,1,Selesai,50000', putih=hitam.replace('Hitam','Putih')
  await x.unggah('Shopee',PESANAN+hitam+'\n'+putih,{end:'2026-10-20'})
  // Urutan barisnya dibalik di laporan kedua.
  await x.unggah('Shopee',PESANAN+putih+'\n'+hitam,{start:'2026-10-15'});await x.cek()
  assert.deepEqual(x.s.findings.map(f=>f.sources.map(r=>r.variant)).sort(),[['Hitam M','Hitam M'],['Putih M','Putih M']])
  assert.deepEqual(x.rentang(),[100000,200000])
  await x.semua('same');assert.deepEqual(x.rentang(),[100000,100000])
  await x.tutup()
})

test('dua baris kembar dalam satu berkas tetap dua penjualan',async()=>{
  const x=await mulai(), kembar='A,2026-10-16,Kaos,Hitam,1,Selesai,50000\n'.repeat(2)
  await x.unggah('Shopee',PESANAN+kembar);await x.unggah('Shopee',PESANAN+kembar,{start:'2026-10-15'});await x.cek()
  await x.semua('same');assert.deepEqual(x.rentang(),[100000,100000])
  await x.tutup()
})

test('status terbaru yang dipakai: dikirim lalu selesai, dan selesai lalu batal',async()=>{
  for(const [lama,baru,hasil] of [['Sedang Dikirim','Selesai',50000],['Sedang Dikirim','Batal',0],['Selesai','Dibatalkan',0]]){
    const x=await mulai()
    await x.unggah('Shopee',PESANAN+'A,2026-10-16,Kaos,Hitam,1,'+lama+',50000',{end:'2026-10-20'})
    await x.unggah('Shopee',PESANAN+'A,2026-10-16,Kaos,Hitam,1,'+baru+',50000',{start:'2026-10-15'});await x.cek()
    assert.equal(x.s.findings.length,1,lama+' lalu '+baru)
    assert.match(x.s.findings[0].reason,/status/i)
    await x.semua('same');assert.deepEqual(x.rentang(),[hasil,hasil],lama+' lalu '+baru)
    await x.tutup()
  }
  // Urutan unggah dibalik tidak mengubah hasil.
  const x=await mulai()
  await x.unggah('Shopee',PESANAN+'A,2026-10-16,Kaos,Hitam,1,Selesai,50000',{start:'2026-10-15'})
  await x.unggah('Shopee',PESANAN+'A,2026-10-16,Kaos,Hitam,1,Sedang Dikirim,50000',{end:'2026-10-20'});await x.cek()
  await x.semua('same');assert.deepEqual(x.rentang(),[50000,50000])
  await x.tutup()
})

test('pesanan yang nama barang atau nilainya berubah tetap dikenali dari nomornya',async()=>{
  const x=await mulai()
  await x.unggah('Shopee',PESANAN+'A,2026-10-16,Kaos Polos,Hitam M,2,Selesai,100000\nB,2026-10-16,Topi,Merah,1,Selesai,30000',{end:'2026-10-20'})
  await x.unggah('Shopee',PESANAN+'A,2026-10-16,Kaos Polos,Hitam M,1,Selesai,50000\nB,2026-10-16,Topi Baseball,Merah,1,Selesai,30000\nC,2026-10-16,Topi,Merah,1,Selesai,30000',{start:'2026-10-15'});await x.cek()
  assert.deepEqual(x.s.findings.map(f=>[f.sources[0].order,f.sources[1].order,f.reason.match(/Nilainya|Nama barangnya/)[0]]),[['A','A','Nilainya'],['B','B','Nama barangnya']])
  await x.semua('same');assert.deepEqual(x.rentang(),[160000,160000])
  await x.tutup()
})

test('nota dari dua mesin kasir dengan nomor sama tetapi barang lain tidak dianggap ganda',async()=>{
  const x=await mulai(dua)
  await x.unggah('Shopee',PESANAN+'A,2026-02-02,Rak Besi,Abu,1,Selesai,900000')
  await x.unggah('Kasir',KASIR+'1,2026-10-16,Topi,Merah,1,30000');await x.unggah('Kasir',KASIR+'1,2026-10-16,Jaket,Biru,1,30000');await x.cek()
  assert.equal(x.s.findings.length,0);assert.deepEqual(x.rentang(),[960000,960000])
  await x.tutup()
})

test('catatan kasir yang diunggah dua kali dan cocok dengan marketplace dihitung sekali',async()=>{
  const x=await mulai(dua)
  await x.unggah('Shopee',PESANAN+'A,2026-10-16,Kaos Polos,Hitam,1,Selesai,50000')
  for(let i=0;i<2;i++)await x.unggah('Kasir',KASIR+'1,2026-10-16,kaos polos,hitam,1,50000')
  await x.cek();assert.deepEqual(x.rentang(),[50000,150000])
  await x.semua('same');assert.deepEqual([x.rentang(),x.s.turnover.channels],[[50000,50000],{Shopee:50000,Kasir:0}])
  await x.tutup()
})

test('dua rekap harian untuk tanggal yang sama ditanyakan walaupun nilainya beda',async()=>{
  const x=await mulai(dua), rekap={daily:true,includes:'no'}
  await x.unggah('Shopee',PESANAN+'A,2026-02-02,Topi,Merah,1,Selesai,1000')
  await x.unggah('Kasir','tanggal,omzet\n2026-10-16,500000',{...rekap,end:'2026-10-20'})
  await x.unggah('Kasir','tanggal,omzet\n2026-10-16,600000',{...rekap,start:'2026-10-15'});await x.cek()
  assert.equal(x.s.findings.length,1);assert.deepEqual(x.rentang(),[601000,1101000])
  await x.semua('same');assert.deepEqual(x.rentang(),[601000,601000])
  await x.tutup()
})

test('rekap harian dan catatan per transaksi untuk periode yang sama ditolak',async()=>{
  const x=await mulai(dua)
  await x.unggah('Kasir','tanggal,omzet\n2026-02-02,500000',{daily:true,end:'2026-06-30'})
  const q=await x.coba('/reports',{report:{channel:'Kasir',file:'r.csv',start:'2026-06-01',end:'2026-11-20',csv:KASIR+'1,2026-06-02,Jaket,Biru,1,500000'}})
  assert.equal(q.kode,422);assert.match(q.isi.error,/dihitung dua kali/)
  // Periode yang tidak beririsan boleh memakai bentuk yang berbeda.
  await x.unggah('Kasir',KASIR+'1,2026-07-02,Jaket,Biru,1,500000',{daily:undefined,start:'2026-07-01'})
  await x.tutup()
})

test('baris ganda yang dijawab berbeda ikut dicari pasangan kasirnya',async()=>{
  const x=await mulai(dua), kaos='2026-10-16,Kaos Polos,Hitam,1,Selesai,50000'
  await x.unggah('Shopee',PESANAN+'A,'+kaos);await x.unggah('Shopee',PESANAN+'A,'+kaos)
  await x.unggah('Kasir',KASIR+'1,2026-10-16,kaos polos,hitam,1,50000');await x.cek()
  const ganda=x.s.findings.find(f=>f.kind==='overlap')
  assert.equal(kuat(x.s).length,1)
  await x.jawab([{id:ganda.id,choice:'different'}])
  assert.equal(kuat(x.s).length,2)
  await x.jawab([{id:kuat(x.s)[0].id,choice:'same'}]);assert.deepEqual(x.rentang(),[100000,100000])
  await x.tutup()
})
