import * as d from './data.js'
import {svg,garisKecil,grafikBatas} from './grafik.js'
const {toko,rupiah,BATAS}=d

const $=id=>document.getElementById(id)
// Isi berkas selalu dipasang sebagai teks, tidak pernah sebagai HTML.
function buat(tag,atribut={},...isi){
  const el=document.createElement(tag)
  for(const [k,v] of Object.entries(atribut)) if(v!==undefined) k in el?el[k]=v:el.setAttribute(k,v)
  el.append(...isi.filter(x=>x!==null&&x!==undefined&&x!==false))
  return el
}
const ikon=nama=>svg('svg',{class:'ikon','aria-hidden':'true'},svg('use',{href:'#i-'+nama}))
const hiasan=nama=>svg('svg',{'aria-hidden':'true'},svg('use',{href:'/hiasan.svg#'+nama}))
const tanda=(teks,nada='')=>buat('span',{className:'tanda '+nada},teks)
const panel=(judul,...isi)=>buat('section',{className:'panel'},buat('header',{},buat('h2',{},judul)),...isi)
const kecil=teks=>buat('span',{className:'kecil'},teks)
const pilih=(isi,nilai,lain={})=>buat('select',lain,...isi.map(([v,t])=>buat('option',{value:v,selected:v===nilai},t)))
const label=(teks,isian,kelas='')=>buat('label',{className:kelas},teks,isian)
const tautan=(teks,ke,kelas='tombol')=>buat('a',{className:kelas,href:'#'+ke},teks)
// Object.groupBy belum ada di ponsel lama.
function kelompok(rows,kunci){
  const hasil={}
  for(const r of rows) (hasil[kunci(r)]??=[]).push(r)
  return hasil
}

/* ---------- Bekerja dan memberi kabar ---------- */

let kabarTutup
function kabari(teks){
  $('kabar').textContent=teks
  clearTimeout(kabarTutup)
  kabarTutup=setTimeout(()=>$('kabar').textContent='',6000)
}
// Satu pekerjaan pada satu waktu. Tombol lain diabaikan dulu supaya datanya tidak saling menimpa.
let bekerja=false
async function jalankan(tombol,sibuk,kerja){
  if(bekerja) return
  bekerja=true
  const asal=[...tombol.childNodes]
  $('galat').textContent=''
  tombol.disabled=true
  tombol.replaceChildren(sibuk)
  let gagal
  try {await kerja(teks=>tombol.replaceChildren(teks))}
  catch(err){gagal=err}
  bekerja=false
  tombol.disabled=false
  tombol.replaceChildren(...asal)
  if(!gagal) return true
  if(gagal.dimuatUlang) tampilkan(false)
  $('galat').textContent=gagal.message
  $('galat').focus()
  $('galat').scrollIntoView({block:'center'})
}
function tombolKerja(teks,sibuk,kerja,{kelas='',selesai,ke}={}){
  const b=buat('button',{type:'button',className:kelas},teks)
  b.onclick=async()=>{
    if(!await jalankan(b,sibuk,kerja)) return
    if(ke&&ke!==hal) location.hash=ke
    else tampilkan()
    if(selesai) kabari(selesai())
  }
  return b
}
// Tindakan yang membuang data minta satu klik lagi.
function tombolYakin(teks,yakin,sibuk,kerja,{nama=teks,selesai,ke}={}){
  const b=tombolKerja(yakin,sibuk,kerja,{kelas:'garis',selesai,ke}), jalan=b.onclick
  let siap=false, tutup
  const pasang=v=>{siap=v;b.textContent=v?yakin:teks;b.setAttribute('aria-label',v?yakin+', '+nama:nama)}
  pasang(false)
  b.onclick=()=>{
    clearTimeout(tutup)
    if(siap) return jalan()
    pasang(true)
    tutup=setTimeout(()=>pasang(false),5000)
  }
  return b
}
const ringkasHasil=()=>{const [,,kalimat]=d.simpulan(toko.s);return kalimat+'.'}
const tombolUlang=(kelas='')=>tombolKerja('Coba lagi','Menghubungi Gemini…',()=>d.tindak('/reviews/retry',{}),{kelas,selesai:ringkasHasil})
const tombolTanpaGemini=()=>tombolKerja('Lanjut tanpa Gemini','Menghitung…',()=>d.tindak('/reviews/retry',{local:true}),{kelas:'garis',selesai:ringkasHasil})

/* ---------- Tabel penjualan ---------- */

const saring={q:'',kanal:'',keadaan:'',bulan:'',tanggal:'',urut:'baru'}
const kosongkan=()=>Object.assign(saring,{q:'',kanal:'',keadaan:'',bulan:'',tanggal:'',urut:'baru'})

const tabelJual=rows=>buat('table',{className:'jual'},
  buat('thead',{},buat('tr',{},...[['Produk'],['Tempat jualan'],['Keadaan'],['Omzet','kanan'],['Tanggal','kanan']].map(([t,k=''])=>buat('th',{scope:'col',className:k},t)))),
  buat('tbody',{},...rows.map(r=>buat('tr',{},
    buat('th',{scope:'row',className:'p-produk'},d.namaBarang(r)||'Total penjualan hari itu',kecil(r.order??r.file+', baris '+r.row)),
    buat('td',{className:'p-tempat'},r.channel),
    buat('td',{className:'p-keadaan'},tanda(d.keadaanBaris[r.keadaan],r.keadaan)),
    buat('td',{className:'p-omzet kanan'},rupiah(r.amount)),
    buat('td',{className:'p-tanggal kanan'},d.sedang(r.date))))))

function kancing(pilihan,nilai,ubah){
  const wadah=buat('div',{className:'kancing',role:'group','aria-label':'Tempat jualan'})
  wadah.append(...pilihan.map(([v,t])=>{
    const b=buat('button',{type:'button'},t)
    b.setAttribute('aria-pressed',v===nilai)
    b.onclick=()=>{for(const x of wadah.children) x.setAttribute('aria-pressed',x===b);ubah(v)}
    return b
  }))
  return wadah
}
const pilihanKanal=()=>[['','Semua'],...toko.s.channels.map(c=>[c.name,c.name])]

function unduhRekap(){
  const aman=v=>{const t=String(v??'');return '"'+(/^[=+\-@\t\r]/.test(t)?"'":'')+t.replaceAll('"','""')+'"'}
  const rows=d.baris().reverse()
  const csv=[['Tanggal','Tempat jualan','No. Pesanan','Produk','Jumlah','Omzet','Keadaan','Berkas','Baris'],
    ...rows.map(r=>[r.date,r.channel,r.order,d.namaBarang(r)||'Total penjualan hari itu',r.qty,r.amount,d.keadaanBaris[r.keadaan],r.file,r.row])].map(b=>b.map(aman).join(',')).join('\r\n')
  unduh(new Blob(['\ufeff'+csv],{type:'text/csv'}),'rekap-penjualan-'+namaBerkas()+'.csv')
  kabari('Rekap '+rows.length+' baris penjualan sudah diunduh.')
}
const namaBerkas=()=>d.namaPenjual(toko.s).toLowerCase().replace(/[^a-z0-9]+/g,'-')+'-'+toko.s.year
function unduh(isi,nama){
  const url=URL.createObjectURL(isi)
  buat('a',{href:url,download:nama}).click()
  setTimeout(()=>URL.revokeObjectURL(url),10000)
}

/* ---------- Ringkasan ---------- */

function tombolTugas(t,kelas){
  if(t.ulangi) return buat('div',{className:'aksi'},tombolUlang(kelas),tombolTanpaGemini())
  const a=tautan(t.tombol,t.ke,'tombol '+kelas)
  if(t.saring) a.onclick=()=>Object.assign(kosongkan(),t.saring)
  return a
}

function kartuRingkas(){
  const {s}=toko, t=s.turnover, semua=d.baris(), dihitung=d.dihitung(semua)
  const kartu=(judul,gambar,ke,...isi)=>buat('a',{className:'panel kartu',href:'#'+ke},buat('h3',{},judul,ikon(gambar)),...isi)
  const angka=(teks,satuan)=>buat('p',{className:'angka'},teks,satuan?buat('small',{},' '+satuan):null)
  if(!t) return [
    kartu('Penjualan terbaca','omzet','laporan',angka(rupiah(d.jumlah(dihitung))),kecil(s.error?'Belum selesai dihitung':'Belum dicocokkan dengan laporan aslimu')),
    ...[['Sisa sampai batas','batas'],['Pesanan mirip','mirip'],['Tenggat surat','kalender']].map(([j,i])=>
      kartu(j,i,s.error?'ringkasan':'laporan',angka('Menunggu'),kecil(s.error?'Gemini belum menjawab':'Muncul setelah angkanya kamu cek')))]

  const pasti=t.lower??t.initial, kurang=s.missing.length>0, ragu=t.upper!==null&&t.upper>t.lower
  const bulanIni=d.jumlah(dihitung.filter(r=>r.date.slice(0,7)===s.until.slice(0,7)))
  // Bulan berjalan tidak ikut, supaya garisnya tidak terlihat turun padahal datanya belum penuh.
  const titik=Object.entries(kelompok(dihitung,r=>r.date.slice(0,7))).filter(([b])=>b<s.until.slice(0,7)).sort().map(([,r])=>d.jumlah(r))
  const omzet=kartu('Omzet tercatat','omzet','omzet',angka(rupiah(pasti)),
    kecil(t.lower===null?'Ada baris yang belum bisa dihitung':kurang?'Paling sedikit, laporan belum lengkap':ragu?'sampai '+rupiah(t.upper):'Sudah pasti'),
    buat('div',{className:'kaki'},tanda(d.namaBulan(s.year,+s.until.slice(5,7)-1,'short')+' Rp'+d.juta(bulanIni)+' juta','cek'),titik.length>1?garisKecil(titik):''))

  const lewat=t.lower!==null&&t.lower>BATAS, atas=t.upper??t.lower, bimbang=!lewat&&t.upper!==null&&t.upper>BATAS
  const ujung=Math.max(BATAS*1.2,pasti*1.05), persen=v=>(v/ujung*100).toFixed(1)+'%'
  const jarak=kartu(lewat?'Lewat dari batas':'Sisa sampai batas','batas','omzet',
    angka(t.lower===null||bimbang?'Belum pasti':rupiah(lewat?t.lower-BATAS:BATAS-atas)),
    buat('div',{className:'meter',style:`--isi:${persen(pasti)};--batas:${persen(BATAS)}`},buat('i'),buat('b')),
    kecil(lewat?ragu?'sampai '+rupiah(t.upper-BATAS)+' di atas Rp500 juta':'di atas Rp500 juta setahun':kurang?'Paling banyak, bisa kurang dari ini':'dari Rp500 juta setahun'))

  const belum=d.belumDijawab(s).length, kuat=d.kuat(s)
  const mirip=kartu('Pesanan mirip','mirip','mirip',angka(kuat.length.toLocaleString('id-ID'),'pasang'),
    kecil(kuat.length?'Nilainya '+rupiah(kuat.reduce((a,f)=>a+f.amount,0)):'Tidak ada yang tercatat dua kali'),
    buat('div',{className:'kaki'},kuat.length?tanda(belum?belum.toLocaleString('id-ID')+' belum dijawab':'Semua sudah dijawab',belum?'cek':'siap'):''))

  const tenggat=kartu('Tenggat surat','kalender','kalender',angka(t.deadline?d.panjang(t.deadline).replace(/ \d+$/,''):'Belum ada'),
    kecil(t.deadline?'Lewat batas '+(t.crossingDate?d.pendek(t.crossingDate):'di '+d.namaBulan(s.year,+t.month.slice(5)-1)):lewat?'Bulan lewatnya belum pasti':'Muncul kalau omzet lewat batas'),
    buat('div',{className:'kaki'},!t.deadline?'':d.semuaDikirim(s)?tanda('Surat sudah dikirim','siap'):tanda(d.sisaTenggat(s),t.deadline<s.until?'gagal':'cek')))
  return [omzet,jarak,mirip,tenggat]
}

function daftarTanggal(){
  return buat('ul',{className:'tanggal-penting'},...d.tanggalPenting(toko.s).map(x=>
    buat('li',{className:x.nada},buat('time',{dateTime:x.d},d.pendek(x.d)),buat('span',{},x.teks))))
}

function halRingkasan(){
  const {s}=toko, [nada,teks,kalimat,ket]=d.simpulan(s), [utama]=d.tugas(s), semua=d.baris()
  const isi=buat('div')
  const isiTabel=kanal=>isi.replaceChildren(tabelJual(semua.filter(r=>!kanal||r.channel===kanal).slice(0,5)),
    semua.some(r=>!kanal||r.channel===kanal)?'':buat('p',{className:'redup'},'Laporan '+kanal+' belum ada. ',tautan('Unggah laporannya','laporan','')))
  isiTabel('')
  const lihat=tautan('Lihat semua penjualan','penjualan','tombol garis')
  lihat.onclick=kosongkan
  return [
    buat('section',{className:'keadaan'},tanda(teks,nada),buat('div',{},buat('h2',{},kalimat),buat('p',{},ket)),utama?tombolTugas(utama,'emas'):null),
    buat('div',{className:'ringkas'},...kartuRingkas()),
    buat('div',{className:'dua'},
      buat('section',{className:'panel'},buat('header',{},buat('h2',{},'Penjualan terbaru'),lihat),kancing(pilihanKanal(),'',isiTabel),isi),
      buat('div',{className:'tumpuk'},
        panel('Tanggal penting',daftarTanggal()),
        buat('section',{className:'panel cepat'},buat('header',{},buat('h2',{},'Aksi cepat')),hiasan('surat'),buat('ul',{},
          buat('li',{},buat('a',{className:'tombol',href:'#laporan'},ikon('laporan'),'Unggah laporan')),
          buat('li',{},buat('a',{className:'tombol',href:'#mirip'},ikon('mirip'),'Cek pesanan mirip')),
          buat('li',{},buat('a',{className:'tombol',href:'#surat'},ikon('surat'),'Siapkan surat')),
          buat('li',{},buat('button',{type:'button',onclick:unduhRekap},ikon('unduh'),'Unduh rekap'))))))]
}

/* ---------- Laporan ---------- */

function cekAngka(){
  const ya=tombolKerja('Ya, angkanya benar','Memeriksa…',()=>d.tindak('/decisions',{kind:'mapping',confirm:true}),{ke:'ringkasan',selesai:ringkasHasil})
  return buat('section',{className:'panel'},buat('header',{},buat('h2',{},'Angkanya sudah benar?')),
    buat('p',{},'Cocokkan totalnya dengan laporan aslimu. Omzet harus nilai penjualan ',buat('b',{},'sebelum'),' dipotong biaya marketplace, bukan uang yang cair ke rekening.'),
    ...toko.s.reports.map(r=>{
      const batal=r.rows.filter(x=>x.status==='batal'), dipakai=r.rows.filter(x=>x.status!=='batal'), tanggal=r.rows.map(x=>x.date).sort(), kosong=d.bulanKosong(r)
      return buat('div',{style:'margin-top:1.5rem'},buat('h3',{},r.channel),
        buat('p',{className:'redup'},r.file+(r.format?', terbaca sebagai laporan '+r.format:'')+'. Omzetnya diambil dari kolom ',buat('b',{},r.amountFrom),'. Penjualan pertamanya '+d.sedang(tanggal[0])+', yang terakhir '+d.sedang(tanggal.at(-1))+'.'),
        kosong?buat('p',{className:'catatan',style:'margin:.5rem 0'},'Kamu mengisi periode '+d.sedang(r.start)+' sampai '+d.sedang(r.end)+', tapi berkas ini tidak punya penjualan di bulan '+kosong+'. Kalau bulan itu memang belum termasuk, hapus berkasnya lalu unggah lagi dengan tanggal yang benar.'):null,
        buat('table',{},
          buat('thead',{},buat('tr',{},buat('th',{scope:'col'},'Tanggal'),buat('th',{scope:'col'},'Produk'),buat('th',{scope:'col',className:'kanan'},'Omzet'))),
          buat('tbody',{},...dipakai.slice(0,3).map(x=>buat('tr',{},buat('td',{},d.sedang(x.date)),buat('td',{},d.namaBarang(x)||'Total hari itu'),buat('td',{className:'kanan'},rupiah(x.amount))))),
          buat('tfoot',{},buat('tr',{},buat('th',{scope:'row',colSpan:2},'Total '+dipakai.length+' baris'),buat('td',{className:'kanan'},rupiah(d.jumlah(dipakai)))))),
        batal.length?buat('p',{className:'redup',style:'margin-top:.35rem'},batal.length+' pesanan batal tidak dihitung, nilainya '+rupiah(d.jumlah(batal))+'.'):null,
        r.skipped?buat('p',{className:'redup',style:'margin-top:.35rem'},r.skipped+' baris total atau contoh dilewati karena bukan penjualan.'):null)
    }),
    buat('div',{className:'aksi'},ya),
    buat('p',{className:'redup',style:'margin-top:.75rem'},'Kalau salah, hapus berkasnya di daftar bawah lalu unggah lagi.'))
}

// Total harian toko bisa saja sudah memuat pesanan marketplace. Hanya penjual yang tahu.
function tanyaRekap(r){
  const jawab=[['no','Tidak, terpisah'],['yes','Ya, tercampur'],['unknown','Belum tahu']]
  const tombol=jawab.map(([v,t])=>{
    const b=tombolKerja(t,'Menghitung ulang…',()=>d.tindak('/decisions',{kind:'recap',report:r.id,includes:v}),{kelas:r.includes===v?'':'garis',selesai:()=>'Omzetmu sudah dihitung ulang.'})
    b.setAttribute('aria-pressed',r.includes===v)
    return b
  })
  const akibat={no:'Rekap ini dihitung penuh, '+rupiah(d.jumlah(r.rows))+'.',
    yes:'Bagian yang tercampur tidak bisa dipisahkan dari total harian, jadi omzetmu ditulis sebagai rentang. Kalau punya catatan per transaksi, hapus rekap ini di daftar bawah lalu unggah catatannya.',
    unknown:'Selama belum dijawab, omzetmu ditulis sebagai rentang.'}
  return panel('Rekap '+r.channel+' sudah termasuk pesanan marketplace?',
    buat('p',{},'Misalnya pesanan Shopee yang ikut dicatat di buku toko. Kalau tercampur, penjualannya bisa terhitung dua kali.'),
    buat('div',{className:'aksi',role:'group','aria-label':'Jawaban'},...tombol),buat('p',{className:'redup',style:'margin-top:.75rem'},akibat[r.includes]))
}

// Berkas dan periodenya. Kalau nama berkasnya memuat tanggal, periodenya ikut terisi.
function isianBerkas(tahun,batas,dari=tahun+'-01-01',sampai=batas){
  const tanggal=value=>buat('input',{type:'date',value,min:tahun+'-01-01',max:batas})
  const berkas=buat('input',{type:'file',accept:'.csv,.xlsx'}), mulai=tanggal(dari), akhir=tanggal(sampai), ket=buat('p',{className:'kecil penuh',role:'status',hidden:true})
  berkas.onchange=()=>{
    const periode=berkas.files[0]&&d.periodeBerkas(berkas.files[0].name,tahun,batas)
    if(periode) [mulai.value,akhir.value]=periode
    ket.textContent=periode?'Tanggalnya diambil dari nama berkas. Betulkan kalau tidak cocok.':''
    ket.hidden=!periode
  }
  return {berkas,mulai,akhir,ket}
}
const ketKasir=()=>kecil('Boleh total per hari, boleh juga catatan per transaksi.')

function formUnggah(kanal,dari,sampai,kelas){
  const {s}=toko, kas=s.channels.find(c=>c.name===kanal).type==='cashier', {berkas,mulai,akhir,ket}=isianBerkas(s.year,s.until,dari,sampai)
  const kirim=tombolKerja('Unggah laporan '+kanal,'Membaca '+kanal+'…',async()=>{
    if(!berkas.files[0]) throw Error('Pilih berkas laporan '+kanal+' dulu.')
    await d.tindak('/reports',{report:await d.isiLaporan({name:kanal,file:berkas.files[0],start:mulai.value,end:akhir.value})})
  },{kelas,ke:'laporan',selesai:()=>'Laporan '+kanal+' terbaca. Cocokkan angkanya.'})
  const aksi=buat('div',{className:'aksi penuh',style:'margin-top:0'},kirim)
  if(toko.s.seller==='Bima Demo'&&kas){
    const pasang=buat('button',{type:'button',className:'garis'},'Pakai berkas contoh Bima')
    pasang.onclick=()=>jalankan(pasang,'Mengambil…',async()=>{
      const wadah=new DataTransfer()
      wadah.items.add(await d.berkasContoh('toko_fisik_bima_2026.xlsx'))
      berkas.files=wadah.files
    })
    aksi.prepend(pasang)
  }
  return buat('div',{className:'isian'},buat('div',{className:'penuh'},label('Berkas laporan (.csv atau .xlsx)',berkas),kas?ketKasir():null),label('Dari tanggal',mulai),label('Sampai tanggal',akhir),ket,aksi)
}

function halLaporan(){
  const {s}=toko, menunggu=s.pending?.kind==='mapping', kurang=d.laporanKurang(s)
  const hapus=r=>tombolYakin('Hapus','Ya, hapus','Menghapus…',()=>d.tindak('/reports',{remove:r.id}),{nama:'Hapus berkas '+r.file,selesai:()=>r.file+' sudah dihapus dari pemeriksaan ini.'})
  const barisKanal=s.channels.flatMap(c=>{
    const ada=s.reports.filter(r=>r.channel===c.name)
    if(!ada.length) return [buat('tr',{},buat('th',{scope:'row'},c.name),buat('td',{className:'redup'},'Belum ada berkas'),buat('td',{className:'kanan redup'},'Kosong'),buat('td',{className:'kanan'},tanda('Belum ada','cek')))]
    return ada.map(r=>buat('tr',{},buat('th',{scope:'row'},c.name),
      buat('td',{},r.file,kecil(d.sedang(r.start)+' sampai '+d.sedang(r.end)+', '+r.rows.length+' baris'),d.bulanKosong(r)?kecil('Tidak ada penjualan di '+d.bulanKosong(r)):null),
      buat('td',{className:'kanan'},rupiah(d.jumlah(r.rows.filter(x=>x.status!=='batal'))),kecil(menunggu?'Perlu dicek':'Sudah dicek')),
      buat('td',{className:'kanan'},hapus(r))))
  })
  const tambah=buat('div'), kanal=pilih(s.channels.map(c=>[c.name,c.name]),s.channels[0].name)
  const pasangForm=()=>tambah.replaceChildren(formUnggah(kanal.value,undefined,undefined,'garis'))
  kanal.onchange=pasangForm
  pasangForm()
  return [buat('div',{className:'dua'},buat('div',{className:'tumpuk'},
    menunggu?cekAngka():null,
    ...(s.turnover?d.rekap(s).map(tanyaRekap):[]),
    ...(menunggu?[]:kurang.map((k,i)=>panel('Laporan '+k.channel+' belum lengkap',
      buat('p',{style:'margin-bottom:1rem'},'Yang kosong: '+d.panjang(k.dari)+' sampai '+d.panjang(k.sampai)+'. Selama ini belum ada, omzetmu belum bisa dipastikan.'),
      formUnggah(k.channel,k.dari,k.sampai,i?'garis':'')))),
    panel('Berkas yang sudah masuk',buat('table',{className:'berkas'},
      buat('thead',{},buat('tr',{},buat('th',{scope:'col'},'Tempat jualan'),buat('th',{scope:'col'},'Berkas'),buat('th',{scope:'col',className:'kanan'},'Jumlah'),buat('th',{scope:'col',className:'kanan'},'Tindakan'))),
      buat('tbody',{},...barisKanal))),
    buat('details',{className:'panel'},buat('summary',{},'Tambah laporan lain'),
      Object.keys(s.choices).length?buat('p',{className:'redup',style:'margin-bottom:1rem'},'Jawaban pesanan miripmu tetap tersimpan.'):null,
      buat('div',{style:'margin-bottom:.9rem'},label('Tempat jualan',kanal)),tambah)),
    buat('div',{className:'tumpuk'},panel('Berkas yang bisa dibaca',
      buat('p',{},'.xlsx sampai 700 KB, atau .csv. Paling banyak 2.000 baris per berkas, jadi laporan yang panjang dipecah per bulan. Tanggalnya 1 Januari sampai '+d.panjang(s.until)+'.'),
      buat('p',{style:'margin-top:.75rem'},'Laporan pesanan Shopee, Tokopedia, dan TikTok Shop dikenali dari nama kolomnya. Nama dan alamat pembeli tidak ikut disimpan.'),
      buat('p',{style:'margin-top:.75rem'},'Ini belum pernah dicoba dengan laporan asli, jadi selalu cocokkan totalnya.'),
      buat('p',{style:'margin-top:.75rem'},'Untuk toko sendiri, cukup isi tanggal dan omzet di template ini.'),
      buat('div',{className:'aksi'},buat('a',{className:'tombol garis',href:'/contoh/template_rekap_harian.xlsx',download:''},ikon('unduh'),'Unduh template'))),
      panel('Mulai dari awal',buat('p',{},'Data yang sekarang tetap tersimpan. Buka lagi kapan saja dari nama penjual di kanan atas.'),buat('div',{className:'aksi'},tautan('Pemeriksaan baru','baru','tombol garis')))))]
}

/* ---------- Penjualan ---------- */

function halPenjualan(){
  const {s}=toko, semua=d.baris(), daftar=buat('div')
  let batas=25
  const perbarui=()=>{
    const q=saring.q.trim().toLowerCase()
    const rows=semua.filter(r=>(!saring.kanal||r.channel===saring.kanal)&&(!saring.keadaan||r.keadaan===saring.keadaan)
      &&(!saring.bulan||r.date.slice(5,7)===saring.bulan)&&(!saring.tanggal||r.date===saring.tanggal)
      &&(!q||[d.namaBarang(r),r.order,r.file].some(v=>v?.toLowerCase().includes(q))))
    if(saring.urut==='besar') rows.sort((a,b)=>b.amount-a.amount)
    if(saring.urut==='lama') rows.reverse()
    const disaring=q||saring.kanal||saring.keadaan||saring.bulan||saring.tanggal
    const lagi=buat('button',{type:'button',className:'garis',onclick:()=>{batas+=50;perbarui();daftar.querySelector('.lagi')?.focus()}},'Tampilkan 50 lagi')
    lagi.classList.add('lagi')
    daftar.replaceChildren(buat('div',{className:'hasil-saring'},
        buat('p',{role:'status'},buat('b',{},rows.length.toLocaleString('id-ID')+' baris'),saring.tanggal?' pada '+d.panjang(saring.tanggal):'',', jumlahnya ',buat('b',{},rupiah(d.jumlah(rows)))),
        disaring?buat('button',{type:'button',className:'garis',onclick:()=>{kosongkan();tampilkan()}},'Hapus saringan'):''),
      rows.length?tabelJual(rows.slice(0,batas)):buat('p',{className:'redup'},'Tidak ada penjualan yang cocok. Ganti kata carinya atau hapus saringan.'),
      rows.length>batas?buat('div',{className:'aksi'},lagi):'')
  }
  halPenjualan.cari=()=>{batas=25;perbarui()}
  const ubah=k=>e=>{saring[k]=e.target.value;if(k==='bulan')saring.tanggal='';halPenjualan.cari()}
  const bulan=Object.keys(kelompok(semua,r=>r.date.slice(5,7))).sort()
  perbarui()
  return [buat('section',{className:'panel'},
    kancing(pilihanKanal(),saring.kanal,v=>{saring.kanal=v;halPenjualan.cari()}),
    buat('div',{className:'saringan'},
      label('Bulan',pilih([['','Semua bulan'],...bulan.map(b=>[b,d.namaBulan(s.year,b-1)])],saring.bulan,{onchange:ubah('bulan')})),
      label('Keadaan',pilih([['','Semua keadaan'],...Object.entries(d.keadaanBaris).filter(([k])=>semua.some(r=>r.keadaan===k)||saring.keadaan===k)],saring.keadaan,{onchange:ubah('keadaan')})),
      label('Urutkan',pilih([['baru','Terbaru dulu'],['lama','Terlama dulu'],['besar','Omzet terbesar dulu']],saring.urut,{onchange:ubah('urut')}))),
    semua.some(r=>r.keadaan==='tahan')?buat('p',{className:'catatan',style:'margin-bottom:.75rem'},'Baris berlabel “Ditahan” statusnya tidak jelas atau punya potongan yang perlu dicek. Betulkan di berkas aslinya, hapus berkas lamanya di halaman ',tautan('Laporan','laporan',''),', lalu unggah lagi.'):null,
    daftar,
    buat('div',{className:'aksi'},buat('button',{type:'button',className:'garis',onclick:unduhRekap},ikon('unduh'),'Unduh semua sebagai CSV')))]
}

/* ---------- Pesanan mirip ---------- */

const pilihan={same:'Penjualan sama',different:'Berbeda',unknown:'Belum tahu'}
const kataStatus={selesai:'selesai',batal:'batal',proses:'masih berjalan'}
// Jawaban yang belum dihitung tetap ada walaupun penjual pindah halaman.
const draf={id:null,isi:new Map()}

function halMirip(){
  const {s}=toko
  if(!s.turnover) return [belumHitung('Pesanan mirip dicari setelah angka dari berkasmu dicocokkan.')]
  if(!s.findings.length) return [belumSiap('Tidak ada pesanan yang tercatat dua kali di laporanmu.','Kembali ke ringkasan','ringkasan')]
  if(draf.id!==s.id) Object.assign(draf,{id:s.id,isi:new Map()})
  const ulang=s.findings.filter(f=>f.kind==='overlap'), kuat=d.kuat(s).filter(f=>f.kind!=='overlap'), lemah=d.lemah(s)
  const nilai=f=>draf.isi.get(f.id)??f.choice, berubah=()=>s.findings.filter(f=>nilai(f)!==f.choice)

  const pasangan=f=>buat('fieldset',{className:'pasangan'},
    buat('legend',{},buat('span',{},d.panjang(f.sources[0].date)),buat('span',{},rupiah(f.sources[0].amount))),
    buat('div',{className:'banding'},...f.sources.map(r=>buat('div',{},buat('b',{},d.namaBarang(r)||'Total hari itu'),r.qty?', '+r.qty+' buah':'',
      buat('div',{className:'nilai'},buat('span',{},d.sedang(r.date)),buat('span',{},rupiah(r.amount))),
      kecil([f.kind==='overlap'?r.file:r.channel,'baris '+r.row,r.order,f.sources[0].status!==f.sources[1].status&&(kataStatus[r.status]??r.status)].filter(Boolean).join(', '))))),
    buat('p',{className:'alasan'},f.reason),
    buat('div',{className:'pilihan'},...Object.entries(pilihan).map(([v,t])=>buat('label',{},buat('input',{type:'radio',name:f.id,value:v,checked:nilai(f)===v}),t))))

  // Toko yang ramai bisa punya ratusan pasangan, jadi ditampilkan bertahap.
  function bertahap(rows){
    const wadah=buat('div')
    let batas=50
    wadah.gambar=()=>{
      const sisa=rows.length-batas, lagi=buat('button',{type:'button',className:'garis',onclick:()=>{
        batas+=50
        wadah.gambar()
        wadah.children[batas-50].querySelector('input').focus()
      }},'Tampilkan '+Math.min(50,sisa)+' lagi dari '+sisa.toLocaleString('id-ID'))
      wadah.replaceChildren(...rows.slice(0,batas).map(pasangan),sisa>0?buat('div',{className:'aksi'},lagi):'')
    }
    wadah.gambar()
    return wadah
  }
  // Satu pesanan hanya punya satu pasangan di kasir, jadi baris yang sudah terpakai dilewati.
  // Pasangan yang tanggal dan nilainya paling dekat didahulukan.
  function jawabSisanya(rows,v){
    const terpakai=new Set(s.findings.filter(f=>f.kind!=='overlap'&&nilai(f)==='same').flatMap(f=>f.ids))
    const beda=f=>Math.abs(f.sources[0].amount-f.sources[1].amount)
    for(const f of [...rows].sort((a,b)=>(a.days??0)-(b.days??0)||beda(a)-beda(b))){
      if(nilai(f)) continue
      if(v==='same'&&f.kind!=='overlap'){
        if(f.ids.some(id=>terpakai.has(id))) continue
        f.ids.forEach(id=>terpakai.add(id))
      }
      draf.isi.set(f.id,v)
    }
  }
  function bagian(rows,judul,ket,borongan=true){
    if(!rows.length) return null
    const wadah=bertahap(rows), tombol=(v,t)=>buat('button',{type:'button',className:'garis',onclick:()=>{jawabSisanya(rows,v);wadah.gambar();perbarui()}},t)
    return buat('section',{className:'bagian'},buat('h2',{},judul),buat('p',{className:'redup'},ket),
      borongan&&rows.some(f=>!f.choice)?buat('div',{className:'aksi'},tombol('same','Sisanya penjualan sama'),tombol('different','Sisanya berbeda')):null,wadah)
  }

  // Dicek di sini supaya pesannya bisa menyebut baris mana yang dijawab dua kali.
  function barisBentrok(){
    const pernah=new Set()
    for(const f of s.findings) if(f.kind!=='overlap'&&nilai(f)==='same') for(const r of f.sources){
      if(pernah.has(r.id)) return r
      pernah.add(r.id)
    }
  }
  const hitung=tombolKerja('','Menghitung ulang…',async()=>{
    const r=barisBentrok()
    if(r) throw Error(r.channel+' baris '+r.row+' ('+d.namaBarang(r)+', '+d.pendek(r.date)+') kamu jawab “Penjualan sama” untuk dua pasangan. Satu penjualan hanya boleh punya satu pasangan.')
    await d.tindak('/decisions',{kind:'correction',choices:berubah().map(f=>({id:f.id,choice:nilai(f)}))})
    draf.isi.clear()
  },{ke:'ringkasan',selesai:()=>'Omzetmu sudah dihitung ulang.'})
  function perbarui(){
    const n=berubah().length
    hitung.textContent=n?'Hitung ulang dengan '+n.toLocaleString('id-ID')+' jawaban':d.belumDijawab(s).length?'Pilih jawabannya dulu':'Semua jawaban sudah tersimpan'
    hitung.disabled=!n
  }
  perbarui()

  const nilaiKuat=rupiah(kuat.reduce((a,f)=>a+f.amount,0))
  return [buat('div',{className:'dua'},
    buat('section',{className:'panel'},
      s.downloads.length?buat('p',{className:'catatan',style:'margin-bottom:1rem'},'Suratmu sudah jadi. Mengubah jawaban di sini membuat suratnya harus disetujui ulang.'):null,
      buat('div',{onchange:e=>{draf.isi.set(e.target.name,e.target.value);perbarui()}},
        bagian(ulang,ulang.length.toLocaleString('id-ID')+' penjualan muncul di dua berkas','Biasanya karena periode kedua berkasnya bertumpuk. Kalau memang penjualan yang sama, yang dihitung satu saja.'),
        bagian(kuat,kuat.length.toLocaleString('id-ID')+' pasangan kemungkinan sama, nilainya '+nilaiKuat,'Pesanan marketplace yang mungkin ikut dicatat di kasir. Kalau kasirmu tidak pernah mencatat pesanan marketplace, pilih “Sisanya berbeda”.'),
        bagian(lemah,lemah.length+' pasangan kelihatannya beda barang','Tanggal dan nilainya mirip, tapi barangnya lain. Dua-duanya tetap dihitung, kecuali kamu jawab “Penjualan sama”.'+(lemah.length>=200?' Yang ditampilkan hanya 200 dengan nilai terbesar.':''),false)),
      buat('div',{className:'lengket'},hitung)),
    buat('div',{className:'tumpuk'},panel('Cara menjawab',
      kuat.length||lemah.length?buat('p',{},'Pesanan marketplace dibandingkan dengan catatan tokomu. Tanggalnya paling jauh beda 2 hari dan nilainya paling jauh beda 10%.'):null,
      ...[['Penjualan sama',' dihitung sekali. '+(kuat.length||lemah.length?'Antara marketplace dan kasir, yang dipakai nilai dari marketplace.':'')],
        ['Berbeda',' dihitung dua-duanya, karena memang dua penjualan.'],['Belum tahu',' membuat omzetmu ditulis sebagai rentang.']]
        .map(([t,k])=>buat('p',{style:'margin-top:.75rem'},buat('b',{},t),k)),
      buat('p',{style:'margin-top:.75rem'},'Jawabanmu bisa diubah kapan saja.'))))]
}

const belumSiap=(teks,tombol,ke)=>buat('section',{className:'panel'},buat('p',{},teks),buat('div',{className:'aksi'},tautan(tombol,ke)))
// Hitungan belum ada karena angkanya belum dicek, atau karena Gemini berhenti di tengah jalan.
function belumHitung(teks){
  if(!toko.s.error) return belumSiap(teks,'Cek angkanya','laporan')
  return buat('section',{className:'panel'},buat('p',{},'Gemini tidak menjawab, jadi hitungannya berhenti di sini. Laporanmu tetap aman.'),buat('div',{className:'aksi'},tombolUlang(),tombolTanpaGemini()),
    buat('p',{className:'redup',style:'margin-top:.75rem'},'Tanpa Gemini, urutan langkah dan kemiripan nama barang ditentukan kode. Aturan hitungannya sama.'))
}

/* ---------- Omzet ---------- */

function halOmzet(){
  const {s}=toko, t=s.turnover
  if(!t) return [belumHitung('Grafik omzet muncul setelah angka dari berkasmu dicocokkan.')]
  const rows=d.dihitung(d.baris()), bulan=kelompok(rows,r=>+r.date.slice(5,7)-1), kanal=s.channels.map(c=>c.name)
  const terakhir=+s.until.slice(5,7)-1, tiap=Array.from({length:terakhir+1},(_,b)=>bulan[b]??[]), maks=Math.max(...tiap.map(d.jumlah))
  // Kalau hitungan ditahan, backend tidak memberi rentang. Pakai jumlah mentahnya.
  let n=0
  const harian=t.lower!==null?t.daily:Object.entries(kelompok(rows,r=>r.date)).sort().map(([date,r])=>{n+=d.jumlah(r);return {date,lower:n,upper:n}})
  const grafik=buat('div',{className:'grafik'})
  if(harian.length) grafikBatas(grafik,{harian,tahun:s.year,sampai:s.until,lewat:t.crossingDate})
  else grafik.append(buat('p',{className:'redup'},'Belum ada penjualan yang bisa digambar.'))
  const total=d.jumlah(rows), bagian=v=>total?v/total*100:0, ragu=harian.at(-1)?.upper-harian.at(-1)?.lower
  const sel=v=>v?buat('td',{className:'kanan'},rupiah(v)):buat('td',{className:'kanan redup'},'Rp0')
  const milik=(r,k)=>d.jumlah(r.filter(x=>x.channel===k)), punya=k=>s.reports.some(r=>r.channel===k)
  return [buat('div',{className:'tumpuk'},
    buat('section',{className:'panel'},buat('header',{},buat('h2',{},'Omzet terkumpul '+s.year+', dalam juta rupiah')),grafik,
      ragu?buat('p',{className:'redup',style:'margin-top:.5rem'},(ragu>1e7?'Bagian emas adalah '+rupiah(ragu)+' yang belum pasti dihitung':'Di luar garis itu ada '+rupiah(ragu)+' yang belum pasti dihitung')+', karena ada '+d.penyebabRagu(s)+'.'):null),
    buat('div',{className:'dua'},
      buat('section',{className:'panel'},buat('header',{},buat('h2',{},'Omzet per bulan')),
        buat('div',{className:'geser',tabIndex:0,role:'region','aria-label':'Omzet per bulan'},buat('table',{},
          buat('thead',{},buat('tr',{},buat('th',{scope:'col'},'Bulan'),buat('th',{scope:'col'},buat('span',{},'Perbandingan')),...kanal.map(k=>buat('th',{scope:'col',className:'kanan'},k)),buat('th',{scope:'col',className:'kanan'},'Jumlah'))),
          buat('tbody',{},...tiap.map((r,b)=>buat('tr',{},buat('th',{scope:'row'},d.namaBulan(s.year,b)),
            buat('td',{className:'batang'},buat('i',{style:'--isi:'+(maks?d.jumlah(r)/maks*100:0).toFixed(1)+'%'})),
            ...kanal.map(k=>punya(k)?sel(milik(r,k)):buat('td',{className:'kanan redup'},'Kosong')),sel(d.jumlah(r))))),
          buat('tfoot',{},buat('tr',{},buat('th',{scope:'row',colSpan:2},'Jumlah'),...kanal.map(k=>punya(k)?sel(milik(rows,k)):buat('td',{className:'kanan redup'},'Kosong')),sel(total)))))),
      buat('div',{className:'tumpuk'},panel('Per tempat jualan',buat('ul',{className:'tempat'},...kanal.map(k=>{
        const v=milik(rows,k)
        return buat('li',{},buat('div',{},buat('b',{},k),buat('span',{},punya(k)?rupiah(v):'Laporannya belum ada')),
          punya(k)?buat('i',{style:'--isi:'+bagian(v).toFixed(1)+'%'}):null,punya(k)?kecil(Math.round(bagian(v))+'% dari omzet tercatat'):null)
      }))),panel('Yang dihitung',buat('p',{},'Nilai penjualan sebelum dipotong diskon dan biaya marketplace. Pesanan batal tidak dihitung, dan pesanan yang kamu tandai sama hanya dihitung sekali.'),
        ragu?buat('p',{style:'margin-top:.75rem'},'Angka per bulan dan per tempat jualan masih memuat '+rupiah(ragu)+' yang belum pasti itu.'):null))))]
}

/* ---------- Kalender ---------- */

const kal={bulan:null,hari:null}
function halKalender(){
  const {s}=toko, semua=d.dihitung(d.baris()), hari=kelompok(semua,r=>r.date), acara=kelompok(d.tanggalPenting(s),x=>x.d)
  kal.bulan??=+s.until.slice(5,7)-1
  const kunci=(b,t)=>s.year+'-'+String(b+1).padStart(2,'0')+'-'+String(t).padStart(2,'0')
  const jumlahHari=new Date(Date.UTC(s.year,kal.bulan+1,0)).getUTCDate(), geser=(new Date(Date.UTC(s.year,kal.bulan,1)).getUTCDay()+6)%7
  if(!kal.hari?.startsWith(kunci(kal.bulan,1).slice(0,7))) kal.hari=null
  const rinci=buat('div',{className:'tumpuk'})
  const isiRinci=()=>{
    const rows=hari[kal.hari]??[]
    const buka=tautan('Lihat di daftar penjualan','penjualan','tombol garis')
    buka.onclick=()=>{kosongkan();saring.tanggal=kal.hari}
    rinci.replaceChildren(kal.hari?panel(d.panjang(kal.hari),
      ...(acara[kal.hari]??[]).map(x=>buat('p',{style:'margin-bottom:.5rem'},buat('b',{},x.teks))),
      rows.length?buat('p',{},rows.length+' penjualan, '+rupiah(d.jumlah(rows))+'.'):buat('p',{className:'redup'},'Tidak ada penjualan tercatat.'),
      rows.length?buat('ul',{className:'tempat',style:'margin-top:1rem;gap:.6rem'},...rows.slice(0,5).map(r=>buat('li',{},buat('div',{},buat('span',{},d.namaBarang(r)||'Total '+r.channel),buat('b',{},rupiah(r.amount)))))):null,
      rows.length?buat('div',{className:'aksi'},buka):null):panel('Tanggal penting',daftarTanggal()))
  }
  isiRinci()
  const kotak=Array.from({length:jumlahHari},(_,i)=>{
    const k=kunci(kal.bulan,i+1), rows=hari[k], a=(acara[k]??[]).filter(x=>x.nada!=='cek'), nada=a.map(x=>x.nada).join(' ')
    const isi=[buat('span',{className:'hari'},i+1),rows?buat('span',{className:'uang'},d.juta(d.jumlah(rows))+' jt'):null,
      ...a.filter(x=>x.nada).map(x=>buat('small',{},{lewat:'Lewat batas',kini:'Hari ini',tenggat:'Tenggat surat'}[x.nada]))]
    if(!rows&&!a.length) return buat('div',{},...isi)
    const b=buat('button',{type:'button',className:nada,'aria-label':d.panjang(k)+(rows?', '+rupiah(d.jumlah(rows)):'')+(a.length?', '+a.map(x=>x.teks).join(', '):'')},...isi)
    b.setAttribute('aria-pressed',k===kal.hari)
    b.onclick=()=>{
      kal.hari=kal.hari===k?null:k
      for(const x of b.parentElement.querySelectorAll('button')) x.setAttribute('aria-pressed',x===b&&!!kal.hari)
      isiRinci()
    }
    return b
  })
  const pindah=(arah,nama,gambar)=>{
    const b=buat('button',{type:'button',className:'garis ikon-saja','aria-label':nama,onclick:()=>{kal.bulan+=arah;tampilkan(false);document.querySelector(`[aria-label="${nama}"]:not(:disabled)`)?.focus()}},ikon(gambar))
    b.disabled=arah<0?kal.bulan===0:kal.bulan===11
    return b
  }
  return [buat('div',{className:'dua'},buat('section',{className:'panel'},
    buat('header',{},buat('h2',{'aria-live':'polite'},d.namaBulan(s.year,kal.bulan)+' '+s.year),buat('div',{style:'display:flex;gap:.5rem'},pindah(-1,'Bulan sebelumnya','kiri'),pindah(1,'Bulan berikutnya','kanan'))),
    buat('div',{className:'bulan'},...['Sen','Sel','Rab','Kam','Jum','Sab','Min'].map(h=>buat('span',{},h)),...Array.from({length:geser},()=>buat('i')),...kotak)),rinci)]
}

/* ---------- Surat ---------- */

// Yang sudah beres ikut ditampilkan, supaya penjual tahu tinggal berapa langkah lagi.
function syaratSurat(daftar){
  const {s}=toko, cari=ke=>daftar.find(t=>t.ke===ke)
  const butir=[['Angka dari berkas sudah kamu cocokkan',null],['Semua laporan lengkap dan jelas',cari('laporan')],['Semua baris bisa dihitung',cari('penjualan')],
    ['Pesanan yang mirip sudah dijawab',cari('mirip')],['Syarat pajak dan riwayat surat jelas',cari('penjual')]]
  let pertama=true
  return buat('ul',{className:'syarat'},...butir.map(([teks,t])=>{
    const kelas=t&&pertama?'':'garis'
    if(t) pertama=false
    return buat('li',{},buat('div',{},buat('b',{},teks),t?kecil(t.teks):null),t?tombolTugas(t,kelas):tanda('Selesai','siap'))
  }))
}

function halSurat(){
  const {s}=toko
  if(!s.turnover) return [belumHitung('Surat disiapkan setelah angka dari berkasmu dicocokkan.')]
  if(!d.suratAda(s)){
    const [nada,teks,kalimat,ket]=d.simpulan(s), daftar=d.tugas(s)
    const sesuai=s.status.reason?.startsWith('Semua tujuan')
    return [buat('div',{className:'dua'},buat('section',{className:'panel'},
      buat('header',{},buat('h2',{},sesuai?'Tidak perlu surat baru':'Suratnya ditahan dulu'),tanda(teks,nada)),
      buat('p',{},kalimat+'. '+ket),
      sesuai?null:syaratSurat(daftar)),
      panel('Kenapa ditahan?',buat('p',{},'Surat pernyataan omzet kamu tanda tangani di atas meterai. Jadi suratnya baru dibuat kalau hitungannya sudah cukup jelas.')))]
  }
  const jadi=s.downloads.length>0, lewat=s.status.category==='melebihi'
  const nasib={'surat awal':'Surat pertama tahun ini','perlu diganti':'Mengganti surat lama','sudah sesuai':'Sudah sesuai, tidak perlu dikirim lagi'}
  const tujuan=buat('table',{},buat('tbody',{},...Object.entries(s.status.actions).map(([n,a])=>{
    const terkirim=s.deliveries[n]==='sudah dikirim'
    return buat('tr',{},buat('th',{scope:'row'},n,kecil(nasib[a])),buat('td',{className:'kanan'},
      a==='sudah sesuai'?tanda('Sesuai','siap'):terkirim?tanda('Sudah dikirim','siap'):!jadi?tanda('Menunggu surat'):
      tombolKerja('Tandai sudah dikirim','Menyimpan…',()=>d.tindak('/deliveries',{channel:n,sent:true},'PATCH'),{kelas:'garis',selesai:()=>'Surat ke '+n+' ditandai sudah dikirim.'})))
  })))
  const ambil=(jenis,teks,kelas)=>{
    const b=buat('button',{type:'button',className:kelas},ikon('unduh'),teks)
    b.onclick=()=>jalankan(b,'Mengunduh…',async()=>{
      const nama=(jenis==='statement'?'surat-pernyataan-':'lembar-bukti-')+namaBerkas()+'.pdf'
      unduh(await (await d.kirim('/documents/'+s.id+'/'+jenis,undefined,'GET')).blob(),nama)
      kabari(nama+' sudah diunduh.')
    })
    return b
  }
  const setuju=tombolKerja('Setujui dan buat 2 PDF','Membuat PDF…',()=>d.tindak('/approvals',{digest:s.digest,approve:true,key:String(Math.random())}),{selesai:()=>'Surat dan lembar bukti sudah jadi.'})
  const nama=d.namaPenjual(s), diri=s.identity
  return [s.status.warning?.trim()?buat('p',{className:'catatan',style:'margin-bottom:1.125rem'},s.status.warning.trim()):null,
    buat('div',{className:'dua'},
      buat('section',{className:'panel'},buat('header',{},buat('h2',{},'Isi suratnya'),kecil('Pratinjau ringkas, bentuk resminya ada di PDF')),
        buat('div',{className:'kertas-surat'},buat('h3',{},'Surat Pernyataan Omzet'),
          buat('dl',{},buat('dt',{},'Nama'),buat('dd',{},nama),buat('dt',{},'NPWP/NIK'),buat('dd',{},diri?.npwp??'Contoh fiktif'),buat('dt',{},'Alamat'),buat('dd',{},diri?.address??'Contoh fiktif'),buat('dt',{},'Tahun pajak'),buat('dd',{},s.year),buat('dt',{},'Ditujukan ke'),buat('dd',{},Object.keys(s.status.actions).join(', '))),
          buat('p',{},'Menyatakan bahwa omzet '+nama+' tahun '+s.year+' ',buat('b',{},s.status.category+' Rp500 juta'),'.'),
          buat('div',{className:'teken'},buat('span',{className:'tempel'},'Tempat meterai'),buat('p',{},nama)))),
      buat('div',{className:'tumpuk'},
        jadi?panel('Dua berkasmu sudah jadi',buat('p',{},'Tanda tangani suratnya, beri meterai, lalu kirim sendiri. Lembar bukti kamu simpan.'),
            buat('div',{className:'aksi'},ambil('statement','Unduh surat',''),ambil('evidence','Unduh bukti','garis')))
          :panel('Setuju dengan isinya?',buat('p',{},'Dua PDF dibuat: surat pernyataan dan lembar bukti hitungannya. Tidak ada yang dikirim ke siapa pun.'),buat('div',{className:'aksi'},setuju),
            buat('p',{className:'redup',style:'margin-top:.75rem'},'Belum cocok? Ubah dulu ',s.findings.length?tautan('jawaban pesanan mirip','mirip',''):null,s.findings.length?', ':null,tautan('laporannya','laporan',''),', atau ',tautan('data penjualnya','penjual',''),'.')),
        panel('Dikirim ke',s.turnover.deadline&&lewat?buat('p',{style:'margin-bottom:.5rem'},'Tenggatnya ',buat('b',{},d.panjang(s.turnover.deadline)),s.turnover.deadline<s.until&&!d.semuaDikirim(s)?'. '+d.sisaTenggat(s)+', jadi kirim secepatnya.':'.'):null,tujuan,
          jadi?buat('p',{className:'redup',style:'margin-top:.75rem'},'Tandai setelah suratnya benar-benar kamu kirim. Salah tandai? Betulkan riwayat suratnya di ',tautan('Data penjual','penjual',''),'.'):null),
        diri?panel('Identitas di surat',buat('p',{},'Surat ini memakai identitas yang kamu isi.'),buat('div',{className:'aksi'},tautan('Ubah identitas','penjual','tombol garis')))
          :panel('Identitasnya masih contoh',buat('p',{},'Nama, NPWP, dan alamat di surat ini belum kamu isi. '+(jadi?'Kalau kamu isi sekarang, suratnya perlu disetujui ulang.':'Isi dulu sebelum suratnya disetujui.')),buat('div',{className:'aksi'},tautan('Isi identitas','penjual','tombol garis')))))]
}

/* ---------- Data penjual ---------- */

const syarat=[['confirmed','Ya, sudah'],['unknown','Belum yakin'],['ineligible','Tidak memenuhi']]
const riwayat=[['none','Belum pernah kirim'],['sampai dengan','Sampai dengan Rp500 juta'],['melebihi','Melebihi Rp500 juta'],['unknown','Tidak ingat']]
const profil=[['individual','Perorangan'],['company','Badan usaha (CV, PT, dan lainnya)'],['skb','Punya surat bebas pajak (SKB)']]

function halPenjual(){
  const {s}=toko, pilihSyarat=pilih(syarat,s.eligibility)
  const market=s.channels.filter(c=>c.type==='market').map(c=>[c.name,pilih(riwayat,s.sentHistory?.[c.name]??s.history[c.name]??'unknown')])
  const simpan=tombolKerja('Simpan perubahan','Menyimpan…',()=>d.tindak('/eligibility',{eligibility:pilihSyarat.value,history:Object.fromEntries(market.map(([n,p])=>[n,p.value]))}),{selesai:()=>'Data tersimpan. '+ringkasHasil()})
  return [buat('div',{className:'dua'},buat('div',{className:'tumpuk'},formIdentitas(),buat('section',{className:'panel'},buat('header',{},buat('h2',{},'Syarat dan riwayat surat')),
      s.downloads.length?buat('p',{className:'catatan',style:'margin-bottom:1rem'},'Suratmu sudah jadi. Menyimpan perubahan di sini membuat suratnya harus disetujui ulang.'):null,
      buat('div',{className:'isian'},label('Memenuhi syarat pajak UMKM perorangan?',pilihSyarat,'penuh'),
        ...market.map(([n,p])=>label('Surat terakhir ke '+n+' tahun ini',p)),
        buat('div',{className:'aksi penuh',style:'margin-top:0'},simpan)))),
    buat('div',{className:'tumpuk'},panel('Penjual',buat('table',{},buat('tbody',{},
        ...[['Nama',d.namaPenjual(s)],['Jualan sebagai',profil.find(([v])=>v===s.profile)[1]],['Tahun pajak',s.year],['Data sampai',d.panjang(s.until)],['Tempat jualan',s.channels.map(c=>c.name).join(', ')]]
          .map(([k,v])=>buat('tr',{},buat('th',{scope:'row',style:'font-weight:400;white-space:nowrap'},k),buat('td',{className:'kanan',style:'white-space:normal'},v)))))),
      panel('Ganti tempat jualan',buat('p',{},'Daftar tempat jualan hanya bisa diganti lewat pemeriksaan baru.'),buat('div',{className:'aksi'},tautan('Pemeriksaan baru','baru','tombol garis'))),
      panel('Datamu disimpan di mana?',buat('p',{},'Di server PajakAgent, selama 7 hari sejak kamu pertama membuka halaman ini. Hanya browser ini yang bisa membukanya.'),
        buat('div',{className:'aksi'},tombolYakin('Hapus semua data','Ya, hapus semuanya','Menghapus…',async()=>{await d.hapusSemua();await d.muatContoh('bima')},{ke:'ringkasan',selesai:()=>'Semua datamu sudah dihapus. Ini contoh Bima.'})))))]
}

// Identitas hanya dipakai server untuk mengisi PDF.
function formIdentitas(){
  const {s}=toko, i=s.identity, huruf='[ -~\\u00a0-\\u00ff]+'
  const isian=(nilai,maks,lain={})=>buat('input',{type:'text',required:true,maxLength:maks,value:nilai??'',autocomplete:'off',pattern:huruf,title:'Pakai huruf latin, angka, dan tanda baca biasa',...lain})
  const nama=isian(i?.name,60), npwp=isian(i?.npwp,24,{inputMode:'numeric',pattern:'([\\s.\\-]*\\d){15,16}[\\s.\\-]*',title:'15 atau 16 angka'}), alamat=isian(i?.address,100), kota=isian(i?.city,40)
  const kirim=buat('button',{},'Simpan identitas')
  const form=buat('form',{className:'panel'},buat('header',{},buat('h2',{},'Identitas di surat'),i?tanda('Sudah diisi','siap'):tanda('Masih contoh','cek')),
    buat('p',{style:'margin-bottom:1rem'},'Dipakai untuk mengisi surat pernyataan. Tidak dikirim ke Gemini.'),
    s.downloads.length?buat('p',{className:'catatan',style:'margin-bottom:1rem'},'Suratmu sudah jadi. Mengubah identitas membuat suratnya harus disetujui ulang.'):null,
    buat('div',{className:'isian'},label('Nama lengkap',nama),label('NPWP atau NIK (15 atau 16 angka)',npwp),label('Alamat',alamat,'penuh'),label('Kota tanda tangan',kota)),
    buat('div',{className:'aksi'},kirim,i?tombolKerja('Pakai contoh lagi','Mengosongkan…',()=>d.tindak('/identity',{identity:null}),{kelas:'garis',selesai:()=>'Identitasmu dihapus dari pemeriksaan ini.'}):null))
  form.onsubmit=async e=>{
    e.preventDefault()
    if(!await jalankan(kirim,'Menyimpan…',()=>d.tindak('/identity',{identity:{name:nama.value,npwp:npwp.value,address:alamat.value,city:kota.value}}))) return
    tampilkan()
    kabari('Identitas tersimpan dan dipakai di surat.')
  }
  return form
}

/* ---------- Pemeriksaan baru ---------- */

function halBaru(){
  const daftar=buat('div'), tahun=2026, sampai=tahun+'-11-20'
  function tambah(nama,jenis){
    const market=jenis==='market', centang=buat('input',{type:'checkbox',checked:true}), isian=buat('input',{type:'text',required:true,maxLength:40,pattern:'[A-Za-z0-9_ \\-]+',title:'Huruf, angka, dan spasi saja'})
    const surat=pilih([['','Pilih jawaban'],...riwayat],'',{required:true}), {berkas,mulai,akhir,ket}=isianBerkas(tahun,sampai)
    const wadah=buat('fieldset',{'aria-label':nama||'Marketplace lain'},buat('div',{className:market?'':'penuh'},label('Berkas laporan',berkas),market?null:ketKasir()),
      market?label('Surat terakhir tahun ini',surat):null,label('Dari tanggal',mulai),label('Sampai tanggal',akhir),ket)
    const el=buat('div',{className:'kanal'},nama?buat('label',{className:'centang'},centang,nama):buat('div',{},label('Nama marketplace',isian),
      buat('button',{type:'button',className:'garis',style:'margin-top:.5rem',onclick:()=>{el.remove();tombolTambah.focus()}},'Hapus')),wadah)
    centang.onchange=()=>{wadah.disabled=!centang.checked;el.classList.toggle('tidak-dipakai',!centang.checked)}
    el.baca=()=>centang.checked&&{name:nama??isian.value.trim(),type:jenis,file:berkas.files[0],riwayat:surat.value,start:mulai.value,end:akhir.value}
    daftar.append(el)
    return isian
  }
  tambah('Shopee','market');tambah('Tokopedia','market');tambah('Toko Fisik','cashier')
  const tombolTambah=buat('button',{type:'button',className:'garis',onclick:()=>tambah(null,'market').focus()},'Tambah marketplace lain')
  const pilihProfil=pilih([['','Pilih jawaban'],...profil],'',{required:true}), pilihSyarat=pilih([['','Pilih jawaban'],...syarat],'',{required:true})
  const kirim=buat('button',{},'Baca berkas ini')
  const form=buat('form',{className:'panel'},buat('h2',{},'Tempat jualan'),
    buat('p',{className:'redup',style:'margin-bottom:.75rem'},'Centang semua tempat kamu jualan tahun '+tahun+', termasuk yang laporannya belum ada. Versi lomba ini menghitung penjualan 1 Januari sampai '+d.panjang(sampai)+'.'),
    daftar,tombolTambah,buat('h2',{style:'margin:2rem 0 .75rem'},'Tentang kamu'),
    buat('div',{className:'isian'},label('Jualan sebagai',pilihProfil),label('Memenuhi syarat pajak UMKM perorangan?',pilihSyarat)),buat('div',{className:'aksi'},kirim))
  form.onsubmit=async e=>{
    e.preventDefault()
    const beres=await jalankan(kirim,'Membaca berkas…',async kabar=>{
      const kanal=[...daftar.children].map(el=>el.baca()).filter(Boolean)
      if(!kanal.some(k=>k.type==='market')) throw Error('Centang minimal satu marketplace. Suratnya ditujukan ke marketplace.')
      if(!kanal.some(k=>k.file)) throw Error('Pilih minimal satu berkas laporan.')
      if(kanal.some(k=>!k.name)) throw Error('Isi nama marketplace yang kamu tambahkan, atau hapus.')
      if(new Set(kanal.map(k=>k.name.toLowerCase())).size!==kanal.length) throw Error('Ada nama tempat jualan yang sama.')
      await d.periksaBaru({seller:'Penjual Demo',profile:pilihProfil.value,eligibility:pilihSyarat.value,kanal},kabar)
    })
    if(beres){kosongkan();location.hash='laporan'}
  }
  return [buat('div',{className:'dua'},form,buat('div',{className:'tumpuk'},panel('Belum punya berkasnya?',buat('p',{},'Coba dulu dengan data contoh. Semua isinya fiktif.'),
    buat('div',{className:'aksi'},tombolContoh('bima','Contoh Bima'),tombolContoh('rina','Contoh Rina'))),
    panel('Yang dihitung sebagai omzet',buat('p',{},'Nilai penjualan sebelum dipotong diskon dan biaya marketplace, dari semua tempat jualan. Jadi bukan keuntungan, dan bukan uang yang cair ke rekening.'))))]
}
function tombolContoh(nama,teks){
  const b=buat('button',{type:'button',className:'garis'},teks)
  b.onclick=()=>gantiContoh(b,nama)
  return b
}
const gantiContoh=(tombol,nama)=>gantiData(tombol,kabar=>d.muatContoh(nama,kabar))
async function gantiData(tombol,muat){
  if(!await jalankan(tombol,'Memuat data…',muat)) return $('menu-akun').hidePopover()
  $('menu-akun').hidePopover()
  kosongkan()
  Object.assign(kal,{bulan:null,hari:null})
  if(hal==='ringkasan') tampilkan()
  else location.hash='ringkasan'
}

/* ---------- Kerangka ---------- */

const sapa=()=>{const j=new Date().getHours();return j<11?'pagi':j<15?'siang':j<18?'sore':'malam'}
const halaman={
  ringkasan:[()=>'Selamat '+sapa()+', '+d.namaPenjual(toko.s).replace(' Demo',''),()=>d.lengkap(toko.s.until)+' (tanggal simulasi)',halRingkasan],
  laporan:[()=>'Laporan',()=>'Berkas penjualan yang dipakai untuk menghitung omzet',halLaporan],
  penjualan:[()=>'Penjualan',()=>'Semua baris dari laporanmu, dan mana yang dihitung',halPenjualan],
  mirip:[()=>'Pesanan mirip',()=>'Kamu yang memutuskan, agen hanya menemukan',halMirip],
  omzet:[()=>'Omzet',()=>'Dibandingkan dengan batas Rp500 juta setahun',halOmzet],
  kalender:[()=>'Kalender',()=>'Penjualan harian dan tanggal yang perlu diingat',halKalender],
  surat:[()=>toko.s.status?.category&&d.suratAda(toko.s)?'Surat “'+toko.s.status.category+' Rp500 juta”':'Surat pernyataan',()=>'Tidak ada yang dikirim tanpa persetujuanmu',halSurat],
  penjual:[()=>'Data penjual',()=>'Identitas, syarat pajak, dan surat yang pernah dikirim',halPenjual],
  baru:[()=>'Pemeriksaan baru',()=>'Pakai laporan penjualanmu sendiri',halBaru]
}
const dariAlamat=()=>{const ke=location.hash.slice(1);return Object.keys(halaman).includes(ke)?ke:'ringkasan'}
let hal=dariAlamat()
const alat={list_reports:'Membuka daftar laporan',propose_column_mapping:'Mencocokkan nama kolom',check_missing_periods:'Mencari periode yang kosong',
  find_overlap_duplicates:'Mencari baris ganda di laporan yang tumpang tindih',find_cross_channel_matches:'Mencari pesanan yang tercatat di dua tempat',
  flag_uncertain_pairs:'Meminta Gemini menandai pasangan yang meragukan',calculate_turnover:'Menghitung omzet',evaluate_readiness:'Memeriksa kesiapan surat',request_approval:'Meminta keputusanmu'}

function isiKerangka(){
  const {s}=toko, nama=d.namaPenjual(s), daftar=d.tugas(s), belum=s.turnover?d.belumDijawab(s).length:0
  $('inisial').textContent=nama.split(' ').map(k=>k[0]).slice(0,2).join('').toUpperCase()
  $('akun-nama').textContent=nama
  $('akun-ket').textContent=s.seller==='Penjual Demo'?'Laporanmu sendiri':'Data contoh fiktif'
  $('akun').setAttribute('aria-label',nama+', ganti data')
  $('hitung-mirip').hidden=!belum
  $('hitung-mirip').textContent=belum>99?'99+':belum
  $('hitung-mirip').setAttribute('aria-label',belum+' belum dijawab')
  $('titik').hidden=!daftar.length
  $('titik').textContent=daftar.length
  $('lonceng').setAttribute('aria-label',daftar.length?daftar.length+' hal perlu dikerjakan':'Tidak ada yang perlu dikerjakan')
  $('isi-tugas').replaceChildren(...(daftar.length?daftar.map(t=>{
    const a=buat('a',{href:'#'+(t.ke??'ringkasan')},buat('b',{},t.teks),buat('span',{},t.tombol))
    a.onclick=()=>{if(t.saring) Object.assign(kosongkan(),t.saring);$('daftar-tugas').hidePopover()}
    return a
  }):[buat('p',{},'Semuanya beres untuk sekarang.')]))
  const versi=Math.max(...s.activity.map(a=>a.version)), langkah=s.activity.filter(a=>a.version===versi)
  $('agen-teks').textContent=s.error?'Berhenti, Gemini tidak menjawab':s.pending||d.rekap(s).some(r=>r.includes==='unknown')?'Menunggu keputusanmu':'Selesai, '+langkah.length+' langkah'
  $('mode').textContent=s.mode==='model'?'Gemini memilih urutan langkahnya.':'Berjalan tanpa Gemini. Urutan langkah dan kemiripan nama barang ditentukan kode.'
  $('pakai-gemini').hidden=!s.local
  $('langkah').replaceChildren(...langkah.map(a=>buat('li',{},alat[a.tool]+(/^(check|find|flag)/.test(a.tool)?': '+a.count+' temuan':''))))
}

function tampilkan(pindah=true){
  if(!toko.s) return
  const [judul,sub,isi]=halaman[hal]
  document.body.dataset.hal=hal
  $('judul').textContent=judul()
  $('sub').textContent=sub()
  document.title=judul()+' · PajakAgent'
  $('q').value=saring.q
  if(pindah) $('galat').textContent=''
  isiKerangka()
  $('halaman').className=''
  $('halaman').replaceChildren(...isi().filter(Boolean))
  for(const a of document.querySelectorAll('#samping nav a')) a.hash==='#'+hal?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current')
  if(!pindah) return
  tutupMenu()
  scrollTo(0,0)
  if(tampilkan.pernah) $('judul').focus({preventScroll:true})
  tampilkan.pernah=true
}
addEventListener('hashchange',()=>{
  hal=dariAlamat()
  for(const p of lembar) p.hidePopover()
  tampilkan()
})

/* Ponsel lama belum punya popover. Di sana daftarnya dibuka dan ditutup sendiri. */
const lembar=[...document.querySelectorAll('[popover]')]
if(!('popover' in HTMLElement.prototype)) for(const p of lembar){
  p.hidden=true
  p.hidePopover=()=>{p.hidden=true}
  document.querySelector(`[popovertarget=${p.id}]`).onclick=()=>{
    const buka=p.hidden
    for(const x of lembar) x.hidden=true
    p.hidden=!buka
    if(buka) p.dispatchEvent(Object.assign(new Event('toggle'),{newState:'open'}))
  }
}

/* Menu samping di layar kecil */
const kecilkah=matchMedia('(max-width:64rem)')
function bukaMenu(){
  $('samping').classList.add('buka')
  $('tirai').hidden=false
  $('badan').inert=true
  $('buka-menu').setAttribute('aria-expanded','true')
  $('tutup-menu').focus()
}
function tutupMenu(){
  if(!$('samping').classList.contains('buka')) return
  $('samping').classList.remove('buka')
  $('tirai').hidden=true
  $('badan').inert=false
  $('buka-menu').setAttribute('aria-expanded','false')
  $('buka-menu').focus()
}
$('buka-menu').onclick=bukaMenu
$('tutup-menu').onclick=$('tirai').onclick=tutupMenu
kecilkah.onchange=tutupMenu
addEventListener('keydown',e=>{if(e.key==='Escape') tutupMenu()})
$('samping').addEventListener('click',e=>{if(e.target.closest('a')) tutupMenu()})
$('lompat').onclick=()=>$('judul').focus()
$('agen').onclick=()=>{tutupMenu();$('aktivitas').showModal()}
$('pakai-gemini').onclick=async()=>{
  const beres=await jalankan($('pakai-gemini'),'Menghubungi Gemini…',()=>d.tindak('/reviews/retry',{local:false}))
  $('aktivitas').close()
  if(!beres) return
  tampilkan()
  kabari(ringkasHasil())
}

$('cari').onsubmit=e=>{
  e.preventDefault()
  const q=$('q').value
  kosongkan()
  saring.q=q
  if(hal==='penjualan') tampilkan(false)
  else location.hash='penjualan'
}
$('q').oninput=()=>{if(hal==='penjualan'){saring.q=$('q').value;halPenjualan.cari()}}
for(const b of document.querySelectorAll('[data-contoh]')) b.onclick=()=>gantiContoh(b,b.dataset.contoh)

// Pemeriksaan lama dibaca saat menunya dibuka, supaya daftarnya selalu baru.
$('menu-akun').addEventListener('toggle',async e=>{
  if(e.newState!=='open') return
  const daftar=(await d.tersimpan().catch(()=>[])).filter(r=>r.id!==toko.s?.id)
  $('tersimpan').replaceChildren(...(daftar.length?[buat('h2',{},'Pemeriksaan tersimpan'),...daftar.slice(0,6).map(r=>{
    const b=buat('button',{type:'button'},buat('b',{},r.name),buat('span',{},r.files+' berkas'+(r.lower===null?', belum dihitung':', '+rupiah(r.lower)+(r.upper>r.lower?' sampai '+rupiah(r.upper):''))),
      r.updated?buat('span',{},'Terakhir diubah '+new Date(r.updated).toLocaleString('id-ID',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})):'')
    b.onclick=()=>gantiData(b,()=>d.buka(r.id))
    return b
  })]:[]))
})

/* ---------- Mulai ---------- */

$('sub').textContent='Menyiapkan data…'
$('halaman').className='menunggu'
$('halaman').replaceChildren(buat('div',{className:'ringkas'},...['Omzet tercatat','Sisa sampai batas','Pesanan mirip','Tenggat surat'].map(j=>buat('div',{className:'panel kartu'},buat('h3',{},j),buat('p',{className:'angka'},'Rp0')))),
  panel('Penjualan terbaru',...Array.from({length:5},()=>buat('div',{className:'baris'}))))
async function mulai(){
  bekerja=true
  try {
    if(!await d.pulihkan()) await d.muatContoh('bima')
    tampilkan()
  }catch(err){
    $('sub').textContent='Data belum bisa dimuat'
    $('galat').textContent=err.message
    $('halaman').className=''
    $('halaman').replaceChildren(buat('button',{type:'button',onclick:()=>location.reload()},'Coba lagi'))
  }
  bekerja=false
}
mulai()
