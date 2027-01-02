import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {buka,rina,isi,PESANAN} from './alat.mjs'

// Menyalakan program yang sama dengan `npm start`, memakai port kosong dan data di memori.
function nyalakan(env={}){
  const anak=spawn(process.execPath,['src/web.mjs'],{cwd:new URL('..',import.meta.url),
    env:{...process.env,PORT:'0',PAJAKAGENT_DB:':memory:',GEMINI_API_KEY:'',...env}})
  let keluar=''
  for(const s of [anak.stdout,anak.stderr])s.on('data',d=>keluar+=d)
  return {anak,siap:new Promise(r=>anak.stdout.on('data',()=>{const m=keluar.match(/http:\/\/[\d.]+:\d+/);m&&r(m[0])})),
    selesai:new Promise(r=>anak.on('exit',kode=>r({kode,keluar})))}
}

test('alamat halaman, berkas, dan yang tidak dikenal',async t=>{
  const web=nyalakan();t.after(()=>web.anak.kill())
  const alamat=await web.siap, ambil=(path,method='GET')=>fetch(alamat+path,{method})
  for(const path of ['/','/?utm_source=ig','/index.html','/#surat']){
    const res=await ambil(path);assert.equal(res.status,200,path);assert.match(await res.text(),/<title>PajakAgent<\/title>/)
  }
  for(const path of ['/gaya.css?v=2','/halaman.js','/ikon.svg','/huruf/source-sans-3.woff2','/contoh/template_rekap_harian.xlsx']) assert.equal((await ambil(path)).status,200,path)
  const kepala=await ambil('/','HEAD');assert.deepEqual([kepala.status,await kepala.text()],[200,'']);assert.ok(Number(kepala.headers.get('content-length'))>1000)
  for(const path of ['/favicon.ico','/src/server.mjs','/../package.json','/.env.local','/data-demo/kunci/jawaban.json','/contoh/','/__proto__']) assert.equal((await ambil(path)).status,404,path)
  assert.equal((await ambil('/','POST')).status,405)
  // Alamat lama tanpa /api tetap berlaku.
  for(const path of ['/api/sessions','/sessions']) assert.equal((await ambil(path,'POST')).status,201,path)
  assert.equal((await ambil('/api/reviews')).status,401)
})

test('port terpakai dan penyimpanan rusak dijelaskan dengan kalimat biasa',async t=>{
  const web=nyalakan();t.after(()=>web.anak.kill())
  const port=(await web.siap).split(':').pop()
  const [bentrok,rusak]=await Promise.all([nyalakan({PORT:port}).selesai,nyalakan({PAJAKAGENT_DB:join(tmpdir(),'tidak-ada-'+process.pid,'x.sqlite')}).selesai])
  assert.equal(bentrok.kode,1);assert.match(bentrok.keluar,/sedang dipakai program lain/);assert.doesNotMatch(bentrok.keluar,/at Server/)
  assert.equal(rusak.kode,1);assert.match(rusak.keluar,/tidak bisa dibuka/)
})

test('Gemini mati: penjual bisa melanjutkan tanpa Gemini, dan modenya ditulis jujur',async()=>{
  let gagal=true
  const x=await buka(':memory:',async nama=>{if(gagal)throw Error('Gemini gagal. Coba lagi.');return nama[0]});await rina(x)
  assert.equal(x.s.error,'Gemini gagal. Coba lagi.')
  await x.kirim('/reviews/retry',{local:true})
  assert.deepEqual([x.s.mode,x.s.error,x.s.turnover.lower],['simulasi lokal',undefined,485000000])
  // Jawaban berikutnya tidak memanggil Gemini lagi.
  await x.semua('same');assert.deepEqual([x.s.mode,x.s.turnover.upper],['simulasi lokal',485000000])
  // Kalau Gemini sudah menjawab lagi, penjual bisa kembali memakainya.
  gagal=false
  await x.kirim('/reviews/retry',{local:false})
  assert.deepEqual([x.s.mode,x.s.turnover.upper],['model',485000000])
  assert.equal((await x.coba('/reviews/retry',{local:true})).kode,422)
  await x.tutup()
})

test('salah menandai surat terkirim bisa dibetulkan lewat riwayat',async()=>{
  const x=await buka();await x.mulai('Penjual Demo','none',[['Shopee','market']])
  await x.unggah('Shopee',PESANAN+'A,2026-02-02,Kaos,Hitam,1,Selesai,50000');await x.cek()
  await x.kirim('/approvals',{digest:x.s.digest,approve:true,key:'a'})
  await x.kirim('/deliveries',{channel:'Shopee',sent:true},'PATCH')
  const simpan=riwayat=>x.kirim('/eligibility',{eligibility:'confirmed',history:{Shopee:riwayat}})
  await simpan('sampai dengan')
  assert.deepEqual([x.s.sentHistory.Shopee,x.s.deliveries.Shopee,x.s.status.ready],['sampai dengan','sudah dikirim',false])
  await simpan('none')
  assert.deepEqual([x.s.sentHistory.Shopee,x.s.deliveries.Shopee,x.s.status.ready],[undefined,'surat awal',true])
  await x.tutup()
})

test('balasan besar dimampatkan dan kiriman terlalu besar ditolak',async()=>{
  const x=await buka();await x.mulai('Penjual Demo','none',[['Shopee','market']])
  const banyak=Array.from({length:2000},(_,i)=>'P'+i+',2026-02-02,Kaos,Hitam,1,Selesai,50000').join('\n')
  const t=await x.coba('/reports',{report:{channel:'Shopee',file:'a.csv',start:'2026-01-01',end:'2026-11-20',csv:PESANAN+banyak}})
  assert.equal(t.kode,200);assert.equal(t.isi.reports[0].rows.length,2000)
  assert.equal((await x.coba('/reports',{report:{csv:'x'.repeat(1_000_001)}})).kode,413)
  await x.tutup()
})

test('surat dan lembar bukti dibuat untuk nama beraksen dan data yang berupa rentang',async()=>{
  const x=await buka();await x.mulai('Penjual Demo','none',[['Shopee','market']])
  await x.unggah('Shopee',PESANAN+'A,2026-02-02,"Kemeja “Ünik” 日本 ✨",Hitam,1,Selesai,50000\nB,2026-03-02,Kaos,Hitam,1,Sedang Dikirim,70000\nC,2026-03-03,Kaos,Hitam,1,Batal,70000')
  await x.cek();assert.deepEqual(x.rentang(),[50000,120000])
  await x.kirim('/identity',{identity:{name:'José Müller',npwp:'3201 0000 0000 0000',address:'Jl. Contoh No. 1',city:'Bogor'}})
  await x.kirim('/approvals',{digest:x.s.digest,approve:true,key:'a'})
  for(const jenis of ['statement','evidence']) assert.equal((await x.minta('GET','/documents/'+x.s.id+'/'+jenis)).isi.toString('latin1',0,5),'%PDF-')
  await x.tutup()
})
