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

export const toko={s:null,token:null}

/* ---------- Backend ---------- */

export async function kirim(path,body,method='POST'){
  let res
  try {
    res=await fetch('/api'+path,{method,body:body&&JSON.stringify(body),
      headers:{'Content-Type':'application/json',...(toko.token&&{Authorization:'Bearer '+toko.token})}})
  } catch {throw Error('Server tidak bisa dihubungi. Pastikan programnya masih berjalan, lalu coba lagi.')}
  if(res.status===401) throw Error('Data ini sudah lewat 7 hari dan terhapus. Muat ulang halaman ini untuk mulai lagi.')
  if(!res.ok) throw Error((await res.json()).error??'Permintaan ditolak server.')
  return res
}
const json=async(...isi)=>(await kirim(...isi)).json()
function simpan(baru){
  toko.s=baru
  // Kuncinya disimpan di browser ini, jadi datanya masih ada setelah tab ditutup.
  localStorage.setItem('pajakagent',JSON.stringify({token:toko.token,id:baru.id}))
}
const perintah=(path,body,dari,method)=>json(path,{id:dari.id,version:dari.version,...body},method)
export async function tindak(path,body,method){simpan(await perintah(path,body,toko.s,method))}

export async function isiLaporan({name,file,daily,start,end}){
  if(!start||!end) throw Error('Isi tanggal awal dan akhir laporan.')
  const report={channel:name,file:file.name.slice(-90),start,end,daily}
  if(/\.csv$/i.test(file.name)){
    report.csv=await file.text()
    if(file.size>900_000) throw Error('Berkas CSV terlalu besar. Pecah per beberapa bulan.')
  }else if(/\.xlsx$/i.test(file.name)){
    if(file.size>700_000) throw Error('Berkas lebih dari 700 KB. Pecah per beberapa bulan.')
    let teks=''
    for(const b of new Uint8Array(await file.arrayBuffer())) teks+=String.fromCharCode(b)
    report.xlsx=btoa(teks)
  }else throw Error('Pilih berkas .csv atau .xlsx.')
  return report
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
    type:name==='Toko Fisik'?'cashier':'market',daily:false,start:'2026-01-01',end:'2026-11-20',file:berkas&&await berkasContoh(berkas)})))
  await periksaBaru({seller:c.seller,profile:'individual',eligibility:'confirmed',kanal},kabar,true)
}
export async function pulihkan(){
  const lama=JSON.parse(localStorage.getItem('pajakagent')??'null')
  if(!lama) return false
  toko.token=lama.token
  // Server yang mati bukan alasan untuk membuang kunci data lama.
  try {await buka(lama.id);return true}
  catch(err){if(/dihubungi/.test(err.message)) throw err}
  toko.token=null
  localStorage.removeItem('pajakagent')
  return false
}
export const buka=async id=>simpan(await json('/reviews/'+id,undefined,'GET'))
export const tersimpan=async()=>(await json('/reviews',undefined,'GET')).filter(r=>r.files)
export async function hapusSemua(){
  await kirim('/sessions',undefined,'DELETE')
  toko.token=null
  localStorage.removeItem('pajakagent')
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
// Hal yang membuat omzet masih berupa rentang.
export function penyebabRagu(s){
  const rows=baris(s), sebab=[]
  if(kuat(s).some(f=>!f.choice||f.choice==='unknown')) sebab.push('pesanan mirip yang belum pasti')
  for(const r of rekap(s)) if(r.includes!=='no') sebab.push('rekap '+r.channel+(r.includes==='yes'?' yang tercampur pesanan marketplace':' yang mungkin memuat pesanan marketplace'))
  if(rows.some(r=>r.keadaan==='proses')) sebab.push('pesanan yang masih berjalan')
  return sebab.join(' dan ')
}
export const konflik=s=>!!s.status?.reason?.startsWith('Periksa konflik')
export const perluJawaban=s=>!!s.status&&s.profile==='individual'&&(konflik(s)||s.eligibility!=='confirmed'
  ||s.channels.some(c=>c.type==='market'&&(s.history[c.name]??'unknown')==='unknown'))
export const laporanKurang=s=>(s.missing??[]).map(m=>({channel:m.channel,dari:m.from,sampai:m.through??geser(m.before,-1)}))
export const suratAda=s=>!!s.status?.actions&&(s.pending?.kind==='draft'||s.downloads.length>0)
export const belumDikirim=s=>s.downloads.length?Object.keys(s.status.actions).filter(n=>s.status.actions[n]!=='sudah sesuai'&&s.deliveries[n]!=='sudah dikirim'):[]

// Satu kesimpulan untuk seluruh halaman: nada, label, kalimat, penjelasan.
export function simpulan(s){
  const {turnover:t,status}=s
  if(s.error) return ['gagal','Berhenti','Gemini tidak menjawab','Data yang sudah masuk tetap aman.']
  if(!t) return ['tunggu','Belum dicek','Angka dari berkasmu perlu dicocokkan','Pastikan totalnya sama dengan laporan aslimu.']
  if(t.lower===null) return ['tunggu','Belum siap','Omzetmu belum bisa dipastikan','Ada baris yang belum bisa dihitung.']
  if(status.category==='melebihi') return ['siap','Cukup jelas','Omzetmu sudah lewat Rp500 juta',
    [t.crossingDate&&'Lewat batas pada '+panjang(t.crossingDate)+'.',t.deadline&&'Tenggat surat '+panjang(t.deadline)+'.'].filter(Boolean).join(' ')||'Bulan lewatnya masih perlu dipastikan.']
  if(status.category) return ['siap','Cukup jelas','Omzetmu belum lewat Rp500 juta','Hitungan sampai '+panjang(s.until)+'.']
  if(s.missing.length&&t.lower<=BATAS) return ['tunggu','Belum siap','Omzetmu belum bisa dipastikan','Laporan '+[...new Set(s.missing.map(m=>m.channel))].join(' dan ')+' belum lengkap, jadi suratnya ditahan dulu.']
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
  if(belumDikirim(s).length) t.push({teks:'Kirim surat ke '+belumDikirim(s).join(' dan '),tombol:'Buka surat',ke:'surat'})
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
