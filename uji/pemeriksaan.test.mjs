import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {server} from '../src/server.mjs'
import {gemini} from '../src/agent.mjs'
import {readTable,toDate,toRupiah,toStatus} from '../src/format.mjs'
import {skeleton} from '../src/match.mjs'
import {calculate_turnover} from '../src/domain/turnover.mjs'

const demo=file=>readFileSync(new URL('../data-demo/'+file,import.meta.url))
const isi=file=>file.endsWith('.xlsx')?{xlsx:demo(file).toString('base64')}:{csv:demo(file).toString()}

async function buka(path,choose=null){
  const api=server(path,choose)
  await new Promise(r=>api.listen(0,'127.0.0.1',r))
  const alamat='http://127.0.0.1:'+api.address().port
  let token
  const minta=async(method,route,body,kunci=token)=>{
    const res=await fetch(alamat+route,{method,headers:{...(kunci&&{Authorization:'Bearer '+kunci})},body:body&&JSON.stringify(body)})
    const pdf=res.headers.get('content-type')==='application/pdf'
    return {kode:res.status,isi:pdf?Buffer.from(await res.arrayBuffer()):await res.json()}
  }
  token=(await minta('POST','/sessions')).isi.token
  const x={minta,token,tutup:()=>new Promise(r=>{api.closeAllConnections();api.close(r)}),pakai:t=>token=t,
    async mulai(seller,riwayat,channels=[['Shopee','market'],['Tokopedia','market'],['Toko Fisik','cashier']]){
      const {kode,isi}=await minta('POST','/reviews',{seller,year:2026,profile:'individual',eligibility:'confirmed',
        channels:channels.map(([name,type])=>({name,type})),history:Object.fromEntries(channels.filter(c=>c[1]==='market').map(c=>[c[0],riwayat]))})
      assert.equal(kode,201);x.s=isi
    },
    async coba(route,body,method='POST'){return minta(method,route,{id:x.s.id,version:x.s.version,...body})},
    async kirim(route,body,method){const {kode,isi}=await x.coba(route,body,method);assert.equal(kode,200,isi.error);return x.s=isi},
    unggah:(channel,file,lain={})=>x.kirim('/reports',{report:{channel,file:file.split('/').pop(),start:'2026-01-01',end:'2026-11-20',daily:false,...isi(file),...lain}}),
    cek:()=>x.kirim('/decisions',{kind:'mapping',confirm:true}),
    jawab:choices=>x.kirim('/decisions',{kind:'correction',choices})}
  return x
}
const kuat=s=>s.findings.filter(e=>e.label==='strong'), lemah=s=>s.findings.filter(e=>e.label==='weak')
const rina=async x=>{
  await x.mulai('Rina Demo','none')
  await x.unggah('Shopee','rina/shopee_rina_2026.xlsx');await x.unggah('Tokopedia','rina/tokopedia_rina_2026.csv')
  await x.unggah('Toko Fisik','rina/kasir_rina_2026.csv');await x.cek()
}
const satu=async(csv,channel='Shopee',lain)=>{
  const x=await buka()
  await x.mulai('Penjual Demo','none',[['Shopee','market'],['Kasir','cashier']])
  const r=await x.coba('/reports',{report:{channel,file:'a.csv',start:'2026-01-01',end:'2026-11-20',daily:false,csv,...lain}})
  await x.tutup();return r
}

test('Rina: 30 pasangan kuat, 5 jebakan lemah, Rp485 juta, jawaban bisa diubah',async()=>{
  const x=await buka();await rina(x)
  assert.equal(kuat(x.s).length,30);assert.equal(lemah(x.s).length,5)
  assert.deepEqual([x.s.turnover.lower,x.s.turnover.upper],[485000000,530000000])
  assert.equal(x.s.status.ready,false);assert.equal(x.s.pending.kind,'correction')
  await x.jawab(kuat(x.s).map(e=>({id:e.id,choice:'same'})))
  assert.deepEqual([x.s.turnover.lower,x.s.turnover.upper],[485000000,485000000])
  assert.deepEqual(x.s.turnover.channels,{Shopee:260000000,Tokopedia:180000000,'Toko Fisik':45000000})
  assert.equal(x.s.status.category,'sampai dengan')
  await x.kirim('/approvals',{digest:x.s.digest,approve:true,key:'k1'})
  assert.equal(x.s.downloads.length,2)
  // Mengubah jawaban membatalkan surat yang sudah disetujui.
  const beda=kuat(x.s)[0]
  await x.jawab([{id:beda.id,choice:'different'}])
  assert.equal(x.s.downloads.length,0);assert.equal(x.s.turnover.lower,485000000+beda.amount)
  assert.notEqual((await x.minta('GET','/documents/'+x.s.id+'/statement')).kode,200)
  await x.jawab([{id:beda.id,choice:'same'},{id:lemah(x.s)[0].id,choice:'same'}])
  assert.equal(x.s.turnover.lower,485000000-lemah(x.s)[0].amount)
  await x.tutup()
})

test('ukuran atau jumlah berbeda menjadi pasangan lemah',async()=>{
  const x=await buka();await x.mulai('Penjual Demo','none',[['Shopee','market'],['Kasir','cashier']])
  const lap=(channel,csv)=>x.kirim('/reports',{report:{channel,file:'a.csv',start:'2026-01-01',end:'2026-11-20',daily:false,csv}})
  await lap('Shopee','No. Pesanan,Tanggal,Produk,Jumlah,Status,Omzet\nA,2026-02-02,Kemeja Flanel Navy L,1,Selesai,185000\nB,2026-05-02,Panci 24 cm,2,Selesai,300000\nC,2026-07-02,Celana Chino 32,1,Selesai,90000')
  await lap('Kasir','no_struk,tanggal,barang,qty,total\n1,02/02/2026,kmj flanel nvy M,1,185000\n2,03/05/2026,panci 24,2,300000\n3,02/07/2026,clna chino 32,3,90000')
  await x.cek()
  assert.deepEqual(x.s.findings.map(f=>[f.sources[0].order,f.label]).sort(),[['A','weak'],['B','strong'],['C','weak']])
  assert.match(x.s.findings.find(f=>f.sources[0].order==='A').reason,/ukurannya berbeda/)
  assert.match(x.s.findings.find(f=>f.sources[0].order==='C').reason,/jumlahnya berbeda/)
  // Satu pemeriksaan bisa dihapus.
  assert.equal((await x.minta('DELETE','/reviews/'+x.s.id)).kode,200)
  assert.equal((await x.minta('GET','/reviews/'+x.s.id)).kode,403)
  await x.tutup()
})

test('satu baris hanya boleh punya satu pasangan yang sama',async()=>{
  const x=await buka();await x.mulai('Penjual Demo','none',[['Shopee','market'],['Kasir','cashier']])
  const lap=(channel,csv)=>x.kirim('/reports',{report:{channel,file:'a.csv',start:'2026-01-01',end:'2026-11-20',daily:false,csv}})
  await lap('Shopee','No. Pesanan,Tanggal,Produk,Jumlah,Status,Omzet\nA,2026-02-02,Kemeja Flanel Navy L,1,Selesai,185000')
  await lap('Kasir','no_struk,tanggal,barang,qty,total\n1,02/02/2026,kmj flanel nvy L,1,185000\n2,03/02/2026,kmj flanel nvy L,1,185000')
  await x.cek();assert.deepEqual([x.s.turnover.lower,x.s.turnover.upper],[370000,555000])
  const dua=await x.coba('/decisions',{kind:'correction',choices:x.s.findings.map(f=>({id:f.id,choice:'same'}))})
  assert.equal(dua.kode,422);assert.match(dua.isi.error,/satu pasangan/)
  await x.jawab([{id:x.s.findings[0].id,choice:'same'}])
  assert.deepEqual([x.s.findings.length,x.s.turnover.lower,x.s.turnover.upper],[1,370000,370000])
  await x.tutup()
})

test('pasangan bernilai beda memakai nilai marketplace',async()=>{
  const x=await buka();await rina(x)
  const e=x.s.findings.find(e=>e.sources[0].amount===1500000&&e.sources[1].amount===1450000)
  await x.jawab([{id:e.id,choice:'same'}])
  assert.equal(x.s.turnover.upper,530000000-1450000)
  await x.tutup()
})

test('Bima: rekap ditanya dulu, belum tahu menahan surat, lewat batas 14 November',async()=>{
  const x=await buka();await x.mulai('Bima Demo','sampai dengan')
  await x.unggah('Shopee','bima/shopee_bima_2026.xlsx');await x.unggah('Tokopedia','bima/tokopedia_bima_2026.csv');await x.cek()
  assert.equal(x.s.findings.length,0);assert.equal(x.s.turnover.lower,480000000);assert.equal(x.s.missing[0].channel,'Toko Fisik')
  await x.unggah('Toko Fisik','bima/toko_fisik_bima_2026.xlsx',{daily:true});await x.cek()
  assert.deepEqual([x.s.turnover.lower,x.s.turnover.upper,x.s.status.ready],[480000000,515000000,false])
  const rekap=x.s.reports.at(-1).id
  await x.kirim('/decisions',{kind:'recap',report:rekap,includes:'no'})
  assert.deepEqual([x.s.turnover.lower,x.s.turnover.upper,x.s.turnover.crossingDate,x.s.turnover.deadline],[515000000,515000000,'2026-11-14','2026-11-30'])
  assert.deepEqual(x.s.status.actions,{Shopee:'perlu diganti',Tokopedia:'perlu diganti'})
  assert.equal(x.s.turnover.daily.find(d=>d.date==='2026-11-13')?.lower??x.s.turnover.daily.filter(d=>d.date<'2026-11-14').at(-1).lower,500000000)
  await x.kirim('/decisions',{kind:'recap',report:rekap,includes:'yes'})
  assert.equal(x.s.status.ready,false)
  assert.equal((await x.coba('/decisions',{kind:'recap',report:'1',includes:'no'})).kode,422)
  await x.tutup()
})

test('identitas masuk surat, membatalkan persetujuan, dan tidak bisa dibaca sesi lain',async()=>{
  const x=await buka();await rina(x)
  await x.jawab(kuat(x.s).map(e=>({id:e.id,choice:'same'})))
  const awal=x.s.digest
  await x.kirim('/approvals',{digest:awal,approve:true,key:'k'})
  await x.kirim('/identity',{identity:{name:'Contoh Nama Sangat Panjang Sekali Untuk Menguji Kolom',npwp:'00.000.000.0-000.000',address:'Jalan Contoh Panjang Nomor 123, RT 01 RW 02, Kelurahan Contoh, Kecamatan Contoh, Kota Contoh 16000',city:'Bogor'}})
  assert.equal(x.s.downloads.length,0);assert.notEqual(x.s.digest,awal);assert.equal(x.s.identity.npwp,'000000000000000')
  await x.kirim('/approvals',{digest:x.s.digest,approve:true,key:'k2'})
  assert.equal((await x.minta('GET','/documents/'+x.s.id+'/statement')).isi.toString('latin1',0,5),'%PDF-')
  for(const buruk of [{name:'',npwp:'1',address:'a',city:'b'},{name:'日本',npwp:'000000000000000',address:'a',city:'b'}])
    assert.equal((await x.coba('/identity',{identity:buruk})).kode,422)
  const asing=(await x.minta('POST','/sessions')).isi.token
  assert.equal((await x.minta('GET','/documents/'+x.s.id+'/statement',undefined,asing)).kode,403)
  assert.equal((await x.minta('GET','/reviews/'+x.s.id,undefined,asing)).kode,403)
  assert.deepEqual((await x.minta('GET','/reviews',undefined,asing)).isi,[])
  await x.tutup()
})

test('data bertahan setelah server dimatikan dan bisa dihapus pemiliknya',async()=>{
  const file=join(tmpdir(),'pajakagent-uji-'+process.pid+'.sqlite')
  let x=await buka(file);await rina(x);const {token}=x,id=x.s.id;await x.tutup()
  x=await buka(file);x.pakai(token)
  assert.equal((await x.minta('GET','/reviews/'+id)).isi.turnover.lower,485000000)
  assert.deepEqual((await x.minta('GET','/reviews')).isi.map(r=>[r.id,r.files]),[[id,3]])
  assert.equal((await x.minta('DELETE','/sessions')).kode,200)
  assert.equal((await x.minta('GET','/reviews/'+id)).kode,401)
  await x.tutup();for(const a of ['','-wal','-shm'])rmSync(file+a,{force:true})
})

test('berkas bisa dihapus dan diganti tanpa kehilangan jawaban lain',async()=>{
  const x=await buka();await rina(x)
  await x.jawab(kuat(x.s).map(e=>({id:e.id,choice:'same'})))
  await x.kirim('/reports',{remove:'2'})
  assert.equal(x.s.turnover.lower,305000000);assert.equal(x.s.missing[0].channel,'Tokopedia')
  await x.unggah('Tokopedia','rina/tokopedia_rina_2026.csv');await x.cek()
  assert.equal(x.s.reports.at(-1).id,'4');assert.equal(x.s.turnover.lower,485000000)
  await x.tutup()
})

test('kolom ambigu ditolak, pesanan batal tidak dihitung, perintah di sel diabaikan',async()=>{
  assert.equal((await satu(demo('uji/kolom_ambigu.csv').toString())).kode,422)
  const x=await buka();await x.mulai('Penjual Demo','none',[['Shopee','market']])
  await x.unggah('Shopee','uji/pesanan_batal.csv');await x.cek()
  assert.equal(x.s.turnover.lower,300000);await x.tutup()
  const y=await buka();await y.mulai('Penjual Demo','none',[['Shopee','market']])
  await y.unggah('Shopee','uji/perintah_di_dalam_sel.csv')
  assert.equal(y.s.pending.kind,'mapping');assert.equal(y.s.turnover,undefined);await y.tutup()
})

test('berkas uji batas: tepat 500 juta, lebih Rp1, dua pesanan sah, tumpang tindih, Tuan A',async()=>{
  const hasil=async(files,lain)=>{
    const x=await buka();await x.mulai('Penjual Demo','none',[['Shopee','market']])
    for(const [f,start,end] of files)await x.unggah('Shopee',f,{start:start??'2026-01-01',end:end??'2026-11-20',...lain})
    await x.cek();await x.tutup();return x.s
  }
  assert.equal((await hasil([['uji/tepat_500_juta.csv']])).status.category,'sampai dengan')
  assert.equal((await hasil([['uji/500_juta_lebih_1_rupiah.csv']])).status.category,'melebihi')
  const dua=await hasil([['uji/dua_pesanan_nominal_sama.csv']]);assert.deepEqual([dua.findings.length,dua.turnover.lower],[0,880000])
  const t=await hasil([['uji/tumpang_tindih_1-20_okt.csv','2026-10-01','2026-10-20'],['uji/tumpang_tindih_15-31_okt.csv','2026-10-15','2026-10-31']])
  assert.equal(t.turnover.initial,2160000);assert.equal(t.turnover.initial-t.findings.reduce((a,e)=>a+e.amount,0),1620000)
  const x=await buka();await x.mulai('Penjual Demo','none',[['Gabungan','market']])
  await x.unggah('Gabungan','uji/tuan_a.csv',{daily:true});await x.cek()
  assert.deepEqual([x.s.turnover.lower,x.s.turnover.deadline],[560000000,'2026-03-31']);await x.tutup()
})

test('format Shopee memakai harga sebelum diskon dan pesanan berjalan menjadi rentang',async()=>{
  const kepala='No. Pesanan,Status Pesanan,No. Resi,Waktu Pesanan Dibuat,Nama Produk,Nama Variasi,Harga Awal,Harga Setelah Diskon,Jumlah,Returned quantity,Total Harga Produk,Voucher Ditanggung Penjual,Nama Penerima,Alamat Pengiriman'
  const t=readTable([kepala,'A1,Selesai,R1,2026-01-05 10:00,Kaos,"Hitam,M",60.000,50.000,2,0,100.000,5.000,Budi,Jalan Rahasia','A2,Sedang Dikirim,R2,2026-01-06 10:00,Kaos,L,60.000,50.000,1,0,50.000,0,Budi,Jalan','A3,Batal,,2026-01-06 10:00,Kaos,L,60.000,50.000,1,0,50.000,0,Budi,Jalan','A4,Selesai,R4,2026-01-07 10:00,Kaos,L,60.000,50.000,2,1,100.000,0,Budi,Jalan'].join('\n'))
  assert.equal(t.format,'Shopee')
  const rows=t.rows.map(r=>t.read(r))
  assert.deepEqual(rows.map(r=>[r.amount,r.status]),[[120000,'selesai'],[60000,'proses'],[60000,'batal'],[120000,'proses']])
  assert.ok(!JSON.stringify(rows).includes('Rahasia'));assert.ok(!JSON.stringify(rows).includes('Budi'))
  const hitung=calculate_turnover(rows.map((r,i)=>({...r,id:'1-'+i,channel:'Shopee'})),[],0)
  assert.deepEqual([hitung.initial,hitung.lower,hitung.upper],[300000,120000,300000])
})

test('format Tokopedia dan TikTok Shop: baris penjelasan dilewati, tanda tab dibuang',()=>{
  const t=readTable(['Order ID\tOrder Status\tOrder Substatus\tProduct Name\tVariation\tQuantity\tSku Quantity of return\tSKU Subtotal Before Discount\tSKU Subtotal After Discount\tCreated Time\tRecipient',
    'Platform unique order ID.\tCurrent order status.\t\tPlatform product name.\tVariasi\tSold\tReturned\tIt equals\tIt equals\tOrder created time.\t',
    '576461413038785752\tCompleted\tCompleted\tJaket\tHitam\t1\t0\t150000\t120000\t05/11/2026 13:20:11\tBudi',
    '576461413038785753\tShipped\tIn transit\tJaket\tHitam\t1\t0\tIDR 150.000\t120000\t06/11/2026 13:20:11\tBudi'].join('\n'))
  assert.equal(t.format,'Tokopedia & TikTok Shop')
  assert.deepEqual(t.rows.map(r=>t.read(r)).map(r=>[r.order,r.date,r.amount,r.status]),[['576461413038785752','2026-11-05',150000,'selesai'],['576461413038785753','2026-11-06',150000,'proses']])
})

test('pesan kesalahan menyebut baris dan sebabnya',async()=>{
  const k='No. Pesanan,Tanggal,Produk,Status,Omzet\n'
  assert.match((await satu(k+'A,2026-13-40,Kopi,Selesai,1000')).isi.error,/Tanggal tidak terbaca pada baris 2/)
  assert.match((await satu(k+'A,2026-01-02,Kopi,Selesai,seribu')).isi.error,/Nominal tidak terbaca pada baris 2/)
  assert.match((await satu(k+'A,2026-12-02,Kopi,Selesai,1000')).isi.error,/di luar periode/)
  assert.match((await satu(k+'A,2026-01-02,,Selesai,1000')).isi.error,/kosong pada baris 2/)
  assert.match((await satu(k+Array(2001).fill('A,2026-01-02,Kopi,Selesai,1000').join('\n'))).isi.error,/2\.000 baris/)
})

test('pembacaan nilai: tanggal, rupiah, status, singkatan',()=>{
  assert.deepEqual(['2026-01-03 19:23','03/04/2026','3-4-2026 10:00','besok'].map(toDate),['2026-01-03','2026-04-03','2026-04-03','besok'])
  assert.deepEqual(['1500000','Rp1.500.000','IDR 1,500,000.00','1.500.000,00'].map(toRupiah),Array(4).fill(1500000))
  assert.ok(['-5','1.5','12.34','','Rp'].map(toRupiah).every(Number.isNaN))
  assert.deepEqual(['Pesanan Selesai','Dibatalkan','Permintaan Pembatalan'].map(toStatus),['selesai','batal','permintaan pembatalan'])
  for(const [a,b] of [['clna','celana'],['kng','kuning'],['pasmina','pashmina'],['kmj','kemeja']])assert.equal(skeleton(a),skeleton(b))
  assert.notEqual(skeleton('32'),skeleton('34'))
})

test('rentang banyak pasangan antar hari sama dengan hitungan coba-semua',()=>{
  let acak=7;const r=n=>(acak=acak*48271%2147483647)%n
  for(let kali=0;kali<150;kali++){
    const rows=[],edges=[],tgl=i=>'2026-01-0'+(1+i)
    for(let i=0;i<8;i++)rows.push({id:(i<4?'m':'k')+i,channel:i<4?'S':'K',date:tgl(r(4)),amount:1+r(9),status:'selesai'})
    for(const a of rows.slice(0,4))for(const b of rows.slice(4))if(r(3)===0)edges.push({id:a.id+'/'+b.id,ids:[a.id,b.id],kind:'cross',label:'strong',amount:b.amount,date:b.date,removeChannel:'K'})
    const t=calculate_turnover(rows,edges,0)
    for(const d of t.daily){
      let min=Infinity
      for(let m=0;m<1<<edges.length;m++){
        const pilih=edges.filter((_,i)=>m>>i&1),ids=pilih.flatMap(e=>e.ids)
        if(new Set(ids).size!==ids.length)continue
        const buang=new Set(pilih.map(e=>e.ids[1]))
        min=Math.min(min,rows.filter(x=>x.date<=d.date&&!buang.has(x.id)).reduce((a,x)=>a+x.amount,0))
      }
      assert.equal(d.lower,min)
    }
  }
})

test('Gemini: kode kata menyamakan singkatan, gagal lalu coba lagi melanjutkan',async()=>{
  const asli=globalThis.fetch,terkirim=[];let rusak=true
  process.env.GEMINI_MODEL='uji-model';process.env.GEMINI_API_KEY='bukan-kunci-asli'
  globalThis.fetch=async(url,opsi)=>{
    if(!String(url).includes('googleapis'))return asli(url,opsi)
    const b=JSON.parse(opsi.body);terkirim.push(b.contents[0].parts[0].text)
    if(rusak)return new Response('{}',{status:500})
    const alat=b.tools[0].functionDeclarations[0].name
    return Response.json({candidates:[{content:{parts:[{functionCall:{name:alat,args:alat==='flag_uncertain_pairs'?{uncertain:[0]}:{reason:'product'}}}]}}]})
  }
  try{
    const x=await buka(':memory:',gemini);await rina(x)
    assert.equal(x.s.error,'Gemini gagal. Coba lagi.');assert.equal(x.s.turnover,undefined)
    rusak=false;await x.kirim('/reviews/retry',{})
    assert.equal(x.s.mode,'model');assert.equal(kuat(x.s).length,30);assert.equal(x.s.turnover.lower,485000000)
    assert.equal(kuat(x.s).filter(e=>e.assessment==='uncertain').length,1)
    assert.ok(!terkirim.join().match(/Celana|chino|SHP-DEMO|Pembeli/i))
    await x.tutup()
  }finally{globalThis.fetch=asli;delete process.env.GEMINI_API_KEY;delete process.env.GEMINI_MODEL}
})
