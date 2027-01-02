// Data pemeriksaan dan hitungan turunannya. Tidak menyentuh tampilan.
export const BATAS=500_000_000
const tgl=(d,o)=>new Date(d).toLocaleDateString('id-ID',{timeZone:'UTC',...o})
export const rupiah=n=>'Rp'+n.toLocaleString('id-ID')
export const juta=n=>(n/1e6).toLocaleString('id-ID',{maximumFractionDigits:1})
export const panjang=d=>tgl(d,{day:'numeric',month:'long',year:'numeric'})
export const sedang=d=>tgl(d,{day:'numeric',month:'short',year:'numeric'})
export const pendek=d=>tgl(d,{day:'numeric',month:'short'})
export const lengkap=d=>tgl(d,{weekday:'long',day:'numeric',month:'long',year:'numeric'})
export const namaBulan=(tahun,b,gaya='long')=>tgl(Date.UTC(tahun,b,1),{month:gaya})
export const geser=(d,hari)=>new Date(Date.parse(d)+hari*86400000).toISOString().slice(0,10)
export const selisih=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000)
export const dan=kata=>new Intl.ListFormat('id').format(kata)

export const toko={s:null,token:null}

/* ---------- Backend ---------- */

const pesanGagal={401:'Data ini sudah dihapus atau lewat 7 hari. Muat ulang halaman ini untuk mulai lagi.',
  403:'Pemeriksaan ini sudah dihapus. Muat ulang halaman ini untuk membuka yang lain.',
  413:'Berkasnya terlalu besar. Pecah per beberapa bulan lalu unggah satu per satu.'}
export async function kirim(path,body,method='POST'){
  const isi=body&&JSON.stringify(body)
  // Server menolak kiriman di atas 1 MB. Lebih baik ketahuan sebelum kuotanya terpakai.
  if(isi?.length>1_000_000) throw Error(pesanGagal[413])
  let res
  try {
    res=await fetch('/api'+path,{method,body:isi,headers:{'Content-Type':'application/json',...(toko.token&&{Authorization:'Bearer '+toko.token})}})
  } catch {throw Error('Server tidak bisa dihubungi. Cek koneksimu dan pastikan programnya masih berjalan, lalu coba lagi.')}
  if(res.ok) return res
  // Hosting yang baru menyala menjawab dengan halaman HTML, bukan JSON.
  const {error}=await res.json().catch(()=>({}))
  throw Object.assign(Error(pesanGagal[res.status]??error??'Server belum siap menjawab. Tunggu sebentar, lalu coba lagi.'),{kode:res.status})
}
const json=async(...isi)=>(await kirim(...isi)).json()

// Kuncinya disimpan di browser ini, jadi datanya masih ada setelah tab ditutup.
// Browser yang melarang penyimpanan tetap bisa dipakai, hanya tidak diingat.
const ingatan={
  baca(){try {return JSON.parse(localStorage.getItem('pajakagent'))}catch{return null}},
  tulis(isi){try {localStorage.setItem('pajakagent',JSON.stringify(isi))}catch{}},
  hapus(){toko.token=null;try {localStorage.removeItem('pajakagent')}catch{}}
}
function simpan(baru){
  toko.s=baru
  ingatan.tulis({token:toko.token,id:baru.id})
}
const perintah=(path,body,dari,method)=>json(path,{id:dari.id,version:dari.version,...body},method)
export async function tindak(path,body,method){
  try {simpan(await perintah(path,body,toko.s,method))}
  catch(err){
    if(err.kode!==409) throw err
    await buka(toko.s.id)
    throw Object.assign(Error('Data ini baru saja diubah di tab lain. Versi terbarunya sudah dimuat, jadi periksa lagi lalu ulangi.'),{dimuatUlang:true})
  }
}

// Excel bisa menyimpan CSV sebagai UTF-16 atau huruf Windows lama.
function bacaTeks(isi){
  const awal=new Uint8Array(isi,0,Math.min(2,isi.byteLength))
  if(awal[0]===0xff&&awal[1]===0xfe) return new TextDecoder('utf-16le').decode(isi)
  try {return new TextDecoder('utf-8',{fatal:true}).decode(isi)}
  catch {return new TextDecoder('windows-1252').decode(isi)}
}
export async function isiLaporan({name,file,start,end}){
  if(!start||!end) throw Error('Isi tanggal awal dan akhir laporan.')
  const report={channel:name,file:file.name.slice(-90),start,end}
  if(/\.csv$/i.test(file.name)){
    if(file.size>950_000) throw Error(pesanGagal[413])
    report.csv=bacaTeks(await file.arrayBuffer())
  }else if(/\.xlsx$/i.test(file.name)){
    if(file.size>700_000) throw Error('Berkasnya lebih dari 700 KB. Pecah per beberapa bulan lalu unggah satu per satu.')
    let teks=''
    for(const b of new Uint8Array(await file.arrayBuffer())) teks+=String.fromCharCode(b)
    report.xlsx=btoa(teks)
  }else throw Error(/\.xls$/i.test(file.name)?'Berkas .xls belum bisa dibaca. Buka di Excel, simpan sebagai .xlsx, lalu pilih lagi.':'Pilih berkas .csv atau .xlsx.')
  return report
}
// Nama berkas ekspor sering memuat periodenya, misalnya Order.all.20260101_20260131.xlsx.
export function periodeBerkas(nama,tahun,sampai){
  const cocok=nama.match(/(20\d{2})-?(\d{2})-?(\d{2})\D{1,10}(20\d{2})-?(\d{2})-?(\d{2})(?!\d)/)
  if(!cocok) return null
  const dari=cocok.slice(1,4).join('-'), ke=cocok.slice(4,7).join('-')
  return [dari,ke].every(t=>!Number.isNaN(Date.parse(t)))&&dari<=ke&&dari>=tahun+'-01-01'&&dari<=sampai?[dari,ke>sampai?sampai:ke]:null
}

// Pemeriksaan baru hanya disimpan kalau semua berkasnya berhasil dibaca.
export async function periksaBaru({seller,profile,eligibility,kanal},kabar=()=>{},langsungCek=false){
  toko.token??=(await json('/sessions')).token
  const kosong=await json('/reviews',{seller,year:2026,profile,eligibility,
    channels:kanal.map(({name,type})=>({name,type})),
    history:Object.fromEntries(kanal.filter(k=>k.type==='market').map(k=>[k.name,k.riwayat]))})
  let baru=kosong
  for(const k of kanal.filter(k=>k.file)){
    kabar('Membaca '+k.name+'…')
    try {baru=await perintah('/reports',{report:await isiLaporan(k)},baru)}
    catch(err){
      await kirim('/reviews/'+kosong.id,undefined,'DELETE').catch(()=>{})
      throw Error(k.name+': '+err.message)
    }
  }
  if(langsungCek) baru=await perintah('/decisions',{kind:'mapping',confirm:true},baru)
  simpan(baru)
}

export async function berkasContoh(nama){
  const res=await fetch('/contoh/'+nama)
  if(!res.ok) throw Error('Berkas contoh '+nama+' tidak ditemukan.')
  return new File([await res.blob()],nama)
}
const contoh={
  bima:{seller:'Bima Demo',riwayat:'sampai dengan',berkas:{Shopee:'shopee_bima_2026.xlsx',Tokopedia:'tokopedia_bima_2026.csv','Toko Fisik':null}},
  rina:{seller:'Rina Demo',riwayat:'none',berkas:{Shopee:'shopee_rina_2026.xlsx',Tokopedia:'tokopedia_rina_2026.csv','Toko Fisik':'kasir_rina_2026.csv'}}
}
export async function muatContoh(nama,kabar){
  const c=contoh[nama]
  const kanal=await Promise.all(Object.entries(c.berkas).map(async([name,berkas])=>({name,riwayat:c.riwayat,
    type:name==='Toko Fisik'?'cashier':'market',start:'2026-01-01',end:'2026-11-20',file:berkas&&await berkasContoh(berkas)})))
  await periksaBaru({seller:c.seller,profile:'individual',eligibility:'confirmed',kanal},kabar,true)
}
export async function pulihkan(){
  const lama=ingatan.baca()
  if(!lama?.token) return false
  toko.token=lama.token
  try {await buka(lama.id);return true}
  catch(err){
    // Server yang mati bukan alasan untuk membuang kunci data lama.
    if(err.kode!==401&&err.kode!==403) throw err
    if(err.kode===401) ingatan.hapus()
    else {
      // Kuncinya masih berlaku, hanya pemeriksaan terakhirnya yang sudah dihapus.
      const [lain]=await tersimpan()
      if(lain){await buka(lain.id);return true}
    }
  }
  return false
}
export const buka=async id=>simpan(await json('/reviews/'+id,undefined,'GET'))
export const tersimpan=async()=>(await json('/reviews',undefined,'GET')).filter(r=>r.files)
export async function hapusSemua(){
  await kirim('/sessions',undefined,'DELETE')
  ingatan.hapus()
}

/* ---------- Hitungan turunan ---------- */

export const namaBarang=r=>[r.item,r.variant].filter(Boolean).join(', ')
export const namaPenjual=s=>s.identity?.name??s.seller
export const keadaanBaris={dihitung:'Dihitung',cek:'Belum pasti',ganda:'Pesanan ganda',proses:'Masih berjalan',batal:'Batal',tahan:'Ditahan',belum:'Belum dicek'}
export const rekap=s=>s.reports.filter(r=>r.rows[0].daily&&s.channels.some(c=>c.name===r.channel&&c.type==='cashier'))

// Memberi tiap baris penjualan satu keadaan, sesuai keputusan di pasangan pesanan mirip.
export function baris(s=toko.s){
  const ganda=new Set(), ragu=new Set()
  for(const f of s.findings??[]){
    if(f.choice==='same') ganda.add(f.ids[1])
    else if(f.choice==='unknown'||(!f.choice&&f.label!=='weak')) ragu.add(f.ids[1])
  }
  const keadaan=(r,laporan)=>r.status==='batal'?'batal':!s.turnover?'belum':ganda.has(r.id)?'ganda':r.status==='proses'?'proses'
    :r.status!=='selesai'?'tahan':laporan.includes!=='no'||ragu.has(r.id)?'cek':'dihitung'
  return s.reports.flatMap(l=>l.rows.map(r=>({...r,keadaan:keadaan(r,l)})))
    .sort((a,b)=>b.date.localeCompare(a.date)||b.row-a.row||a.channel.localeCompare(b.channel))
}
export const jumlah=rows=>rows.reduce((a,r)=>a+r.amount,0)
export const dihitung=rows=>rows.filter(r=>r.keadaan!=='ganda'&&r.keadaan!=='batal')

export const kuat=s=>(s.findings??[]).filter(f=>f.label!=='weak')
export const lemah=s=>(s.findings??[]).filter(f=>f.label==='weak')
export const belumDijawab=s=>kuat(s).filter(f=>!f.choice)
// Bulan di dalam periode laporan yang sama sekali tidak punya penjualan. Biasanya berarti tanggalnya salah isi.
export function bulanKosong(r){
  const ada=new Set(r.rows.map(x=>+x.date.slice(5,7))), kosong=[]
  for(let b=+r.start.slice(5,7);b<=+r.end.slice(5,7);b++) if(!ada.has(b)){
    if(kosong.at(-1)?.[1]===b-1) kosong.at(-1)[1]=b
    else kosong.push([b,b])
  }
  const nama=b=>namaBulan(r.start.slice(0,4),b-1)
  return dan(kosong.map(([a,b])=>a===b?nama(a):nama(a)+' sampai '+nama(b)))
}
// Hal yang membuat omzet masih berupa rentang.
export function penyebabRagu(s){
  const rows=baris(s), sebab=[], ragu=s.findings.filter(f=>f.choice==='unknown'||(!f.choice&&f.label!=='weak'))
  if(ragu.some(f=>f.kind==='overlap')) sebab.push('penjualan yang muncul di dua berkas')
  if(ragu.some(f=>f.kind!=='overlap')) sebab.push('pesanan mirip yang belum pasti')
  for(const r of rekap(s)) if(r.includes!=='no') sebab.push('rekap '+r.channel+(r.includes==='yes'?' yang tercampur pesanan marketplace':' yang mungkin memuat pesanan marketplace'))
  if(rows.some(r=>r.keadaan==='proses')) sebab.push('pesanan yang masih berjalan')
  return dan(sebab)
}
export const konflik=s=>!!s.status?.reason?.startsWith('Periksa konflik')
export const perluJawaban=s=>!!s.status&&s.profile==='individual'&&(konflik(s)||s.eligibility!=='confirmed'
  ||s.channels.some(c=>c.type==='market'&&(s.history[c.name]??'unknown')==='unknown'))
export const laporanKurang=s=>(s.missing??[]).map(m=>({channel:m.channel,dari:m.from,sampai:m.through??geser(m.before,-1)}))
export const suratAda=s=>!!s.status?.actions&&(s.pending?.kind==='draft'||s.downloads.length>0)
export const belumDikirim=s=>s.downloads.length?Object.keys(s.status.actions).filter(n=>s.status.actions[n]!=='sudah sesuai'&&s.deliveries[n]!=='sudah dikirim'):[]

export const semuaDikirim=s=>!!s.status?.reason?.startsWith('Semua tujuan')||(s.downloads.length>0&&!belumDikirim(s).length)
// Dilihat dari tanggal simulasi. Omzet yang lewat batas sejak awal tahun punya tenggat yang sudah lewat.
export function sisaTenggat(s){
  const hari=selisih(s.until,s.turnover.deadline)
  return hari>0?hari+' hari lagi':hari?'Sudah lewat '+-hari+' hari':'Hari ini'
}

// Satu kesimpulan untuk seluruh halaman: nada, label, kalimat, penjelasan.
export function simpulan(s){
  const {turnover:t,status}=s
  if(s.error) return ['gagal','Berhenti','Gemini tidak menjawab','Data yang sudah masuk tetap aman.']
  if(!t) return ['tunggu','Belum dicek','Angka dari berkasmu perlu dicocokkan','Pastikan totalnya sama dengan laporan aslimu.']
  if(t.lower===null) return ['tunggu','Belum siap','Omzetmu belum bisa dipastikan',
    baris(s).some(r=>r.keadaan==='tahan')?'Ada baris yang belum bisa dihitung.':'Ada penjualan yang muncul di beberapa berkas. Jawab dulu di halaman Pesanan mirip.']
  if(status.category==='melebihi') return ['siap','Cukup jelas','Omzetmu sudah lewat Rp500 juta',
    [t.crossingDate&&'Lewat batas pada '+panjang(t.crossingDate)+'.',semuaDikirim(s)?'Semua suratnya sudah kamu kirim.':t.deadline&&'Tenggat surat '+panjang(t.deadline)+(t.deadline<s.until?', sudah lewat.':'.')].filter(Boolean).join(' ')||'Bulan lewatnya masih perlu dipastikan.']
  if(status.category) return ['siap','Cukup jelas','Omzetmu belum lewat Rp500 juta','Hitungan sampai '+panjang(s.until)+'.']
  if(s.missing.length&&t.lower<=BATAS) return ['tunggu','Belum siap','Omzetmu belum bisa dipastikan','Laporan '+dan([...new Set(s.missing.map(m=>m.channel))])+' belum lengkap, jadi suratnya ditahan dulu.']
  if(status.reason.startsWith('Semua tujuan')) return ['siap','Sudah sesuai','Suratmu masih sesuai','Jenis surat yang sudah kamu kirim cocok dengan omzetmu.']
  if(s.profile!=='individual') return ['tunggu','Di luar cakupan','Suratnya belum bisa dibuat','Versi ini baru melayani penjual perorangan tanpa SKB. Hitungan omzetnya tetap bisa kamu lihat.']
  if(s.eligibility!=='confirmed') return ['tunggu','Belum siap','Suratnya belum bisa dibuat','Pastikan dulu kamu memenuhi syarat pajak UMKM perorangan.']
  if(konflik(s)) return ['tunggu','Belum siap','Hasilnya bertentangan dengan surat lama','Kamu pernah mengirim surat “melebihi”, tapi hitungan ini masih di bawah Rp500 juta.']
  if(t.lower<=BATAS&&t.upper>BATAS) return ['tunggu','Belum siap','Omzetmu belum bisa dipastikan','Antara '+rupiah(t.lower)+' dan '+rupiah(t.upper)+', karena ada '+penyebabRagu(s)+'.']
  return ['tunggu','Belum siap','Suratnya belum bisa dibuat',status.reason]
}

// Yang harus dikerjakan penjual, dari yang paling mendesak.
export function tugas(s){
  const t=[]
  if(s.error) t.push({teks:'Gemini tidak menjawab',tombol:'Coba lagi',ulangi:true})
  if(s.pending?.kind==='mapping') t.push({teks:'Cocokkan angka dari berkas yang baru dibaca',tombol:'Cek angkanya',ke:'laporan'})
  if(!s.turnover) return t
  const kurang=laporanKurang(s), belum=belumDijawab(s).length, tahan=baris(s).filter(r=>r.keadaan==='tahan').length
  if(suratAda(s)&&!s.downloads.length) t.push({teks:'Surat “'+s.status.category+'” siap kamu baca',tombol:'Baca suratnya',ke:'surat'})
  if(belumDikirim(s).length) t.push({teks:'Kirim surat ke '+dan(belumDikirim(s)),tombol:'Buka surat',ke:'surat'})
  for(const k of kurang) t.push({teks:'Laporan '+k.channel+' kosong, '+pendek(k.dari)+' sampai '+pendek(k.sampai),tombol:'Lengkapi laporan',ke:'laporan'})
  for(const r of rekap(s)) if(r.includes==='unknown'||(r.includes==='yes'&&!s.status.ready))
    t.push({teks:'Rekap '+r.channel+(r.includes==='yes'?' tercampur pesanan marketplace':': sudah termasuk pesanan marketplace atau belum?'),tombol:r.includes==='yes'?'Lihat rekapnya':'Jawab',ke:'laporan'})
  if(tahan) t.push({teks:tahan+' baris belum bisa dihitung',tombol:'Lihat barisnya',ke:'penjualan',saring:{keadaan:'tahan'}})
  if(perluJawaban(s)) t.push({teks:'Syarat atau riwayat suratmu belum jelas',tombol:'Lengkapi data',ke:'penjual'})
  if(belum) t.push({teks:belum+' pasangan pesanan mirip belum dijawab',tombol:'Cek pesanan mirip',ke:'mirip'})
  return t
}

export function tanggalPenting(s){
  const t=s.turnover, daftar=[]
  for(const k of laporanKurang(s)) daftar.push({d:k.dari,teks:k.channel+' kosong sampai '+pendek(k.sampai),nada:'cek'})
  if(t?.crossingDate) daftar.push({d:t.crossingDate,teks:'Omzet lewat Rp500 juta',nada:'lewat'})
  daftar.push({d:s.until,teks:'Data dihitung sampai hari ini',nada:'kini'})
  if(t?.deadline) daftar.push({d:t.deadline,teks:'Tenggat surat pernyataan',nada:'tenggat'})
  daftar.push({d:s.year+'-12-31',teks:'Hitungan omzet '+s.year+' ditutup',nada:''})
  return daftar.sort((a,b)=>a.d.localeCompare(b.d))
}
