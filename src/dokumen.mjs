// Dua PDF yang dibuat setelah penjual setuju: surat pernyataan dan lembar bukti hitungannya.
import {PDFDocument,StandardFonts,rgb} from 'pdf-lib'
import {readFile} from 'node:fs/promises'

const date=(d,month='long')=>new Date(d).toLocaleDateString('id-ID',{timeZone:'UTC',day:'numeric',month,year:'numeric'})
const rupiah=n=>n===null||n===undefined?'belum pasti':'Rp'+n.toLocaleString('id-ID')
const range=(low,high)=>low===high?rupiah(low):rupiah(low)+' sampai '+(high===null?'belum diketahui':rupiah(high))
// Contoh Rina dan Bima memakai tanggal simulasi. Dokumen penjual sendiri bertanggal hari dibuatnya.
const signed=s=>s.seller==='Penjual Demo'?new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Jakarta'}):s.until
const itemName=r=>[r.item,r.variant].filter(Boolean).join(', ')||'Total hari itu'

// Surat memakai lampiran resmi apa adanya. Hanya isian kosongnya yang ditulisi.
async function declaration(s) {
  const doc=await PDFDocument.create()
  const [form]=await doc.embedPdf(await readFile(new URL('./lampiran-a.pdf',import.meta.url)))
  const page=doc.addPage([612,792]), font=await doc.embedFont(StandardFonts.Helvetica)
  page.setFont(font)
  page.drawPage(form,{x:0,y:0})
  page.drawRectangle({x:0,y:615,width:612,height:177,color:rgb(1,1,1)})
  const fill=(x,y,width,text,height=15)=>{
    page.drawRectangle({x,y:y-4,width,height,color:rgb(1,1,1)})
    // Kecilkan huruf supaya nama dan alamat panjang tetap muat.
    page.drawText(text,{x,y,size:Math.min(10,10*width/font.widthOfTextAtSize(text,10))})
  }
  const who=s.identity??{name:s.seller,npwp:'ID FIKTIF',address:'Alamat simulasi, Bogor',city:'Bogor'}
  fill(220,523,300,who.name)
  fill(220,501,300,who.npwp)
  fill(220,479,300,who.address)
  fill(131,309,104,' '+s.status.category,12)
  fill(298,199,225,who.city+', '+date(signed(s)))
  fill(362,128,160,'  '+who.name)
  page.drawText('X',{x:225,y:457,size:10})
  return doc.saveAsBase64()
}

const ink=rgb(.09,.13,.23), soft=rgb(.35,.38,.44), line=rgb(.8,.78,.72)
async function evidence(s) {
  const t=s.turnover, doc=await PDFDocument.create()
  const regular=await doc.embedFont(StandardFonts.Helvetica), bold=await doc.embedFont(StandardFonts.HelveticaBold)
  const left=48, right=547, clean=v=>String(v??'').replace(/[“”]/g,'"').replace(/[^\x20-\x7e\xa0-\xff]/g,'?')
  doc.setTitle('Lembar bukti hitungan omzet '+s.year)
  let page, y=0
  const turn=()=>{page=doc.addPage([595,842]);y=790}
  const room=height=>{if(y-height<56)turn()}
  // Teks yang terlalu panjang untuk kolomnya dipotong, supaya tidak menimpa kolom sebelahnya.
  const fit=(text,width,font,size)=>{
    text=clean(text)
    if(font.widthOfTextAtSize(text,size)<=width) return text
    let n=Math.floor(text.length*width/font.widthOfTextAtSize(text,size))
    while(n>1&&font.widthOfTextAtSize(text.slice(0,n)+'...',size)>width) n--
    return text.slice(0,n).trimEnd()+'...'
  }
  const write=(text,{size=10,font=regular,color=ink,gap=4,x=left}={})=>{
    let row=''
    const put=()=>{room(size+gap);y-=size+gap;page.drawText(row,{x,y,size,font,color})}
    for(const word of clean(text).split(' ')) {
      if(row&&font.widthOfTextAtSize(row+' '+word,size)>right-x){put();row=word}
      else row=row?row+' '+word:word
    }
    put()
  }
  const heading=text=>{room(60);y-=16;write(text,{size:13,font:bold})}
  // columns: [judul, lebar, rata kanan]
  const table=(columns,rows,{size=8.5,foot}={})=>{
    const x=columns.map((c,i)=>left+columns.slice(0,i).reduce((a,[,w])=>a+w,0)), height=size+4.5
    const draw=(cells,font,color)=>{
      y-=height
      cells.forEach((cell,i)=>{
        const [,width,end]=columns[i], text=fit(cell,width-8,font,size)
        page.drawText(text,{x:end?x[i]+width-font.widthOfTextAtSize(text,size):x[i],y,size,font,color})
      })
    }
    const rule=()=>page.drawLine({start:{x:left,y:y-3.5},end:{x:right,y:y-3.5},thickness:.6,color:line})
    const head=()=>{draw(columns.map(c=>c[0]),bold,soft);rule();y-=2}
    room(height*3+8);y-=4;head()
    for(const row of rows){if(y-height<56){turn();head()}draw(row,regular,ink)}
    if(foot){if(y-height<56)turn();rule();y-=2;draw(foot,bold,ink)}
  }

  turn()
  write('Lembar bukti hitungan omzet '+s.year,{size:18,font:bold})
  write('Pendamping surat pernyataan, versi simulasi v2 menurut PMK 37/2025. Simpan sendiri, tidak perlu dikirim.',{color:soft,gap:6})
  write('Bukan aplikasi resmi DJP dan bukan pengganti konsultan pajak.',{color:soft})

  heading('Ringkasan')
  const over=s.status.category==='melebihi', facts=[['Penjual',s.identity?.name??(s.seller==='Penjual Demo'?'Identitas belum diisi':s.seller+' (data fiktif)')],
    ['Isi surat','Omzet '+s.status.category+' Rp500 juta'],['Omzet tercatat',range(t.lower,t.upper)],['Sebelum koreksi',rupiah(t.initial)],
    ['Data dihitung sampai',date(s.until)],over&&['Lewat batas',t.crossingDate?date(t.crossingDate):t.month?'bulan '+t.month.slice(5)+', tanggalnya belum pasti':'belum bisa ditetapkan'],
    over&&['Tenggat surat',t.deadline?date(t.deadline):'belum bisa ditetapkan'],
    ['Cara memeriksa',s.mode==='model'?'Gemini memilih langkah dan menandai pasangan yang meragukan. Angkanya dihitung kode.':'Langkah dan hitungannya dijalankan kode, tanpa Gemini.'],
    ['Dibuat',date(signed(s))+(s.seller==='Penjual Demo'?'':' (tanggal simulasi)')]].filter(Boolean)
  for(const [name,value] of facts){room(16);const start=y;write(value,{x:left+130,gap:5});page.drawText(name,{x:left,y:start-15,size:10,font:regular,color:soft})}
  if(s.status.warning?.trim()){y-=6;write('Catatan: '+s.status.warning.trim(),{font:bold})}

  heading('Per tempat jualan')
  const letter={none:'Belum pernah','sampai dengan':'Sampai dengan Rp500 juta',melebihi:'Melebihi Rp500 juta'}
  const action={'surat awal':'Surat pertama','perlu diganti':'Ganti surat lama','sudah sesuai':'Tidak perlu surat baru'}
  table([['Tempat jualan',130],['Surat sebelumnya',140],['Tindakan',120],['Omzet',109,true]],s.channels.map(c=>
    [c.name,c.type==='cashier'?'Toko sendiri':letter[s.sentHistory?.[c.name]??s.history[c.name]]??'-',action[s.status.actions[c.name]]??'-',rupiah(t.channels[c.name]??0)]),{size:9,foot:['Jumlah','','',rupiah(Object.values(t.channels).reduce((a,v)=>a+v,0))]})

  heading('Omzet terkumpul tiap bulan')
  const months=[...Map.groupBy(t.daily,d=>d.date.slice(0,7))].map(([m,days])=>[m,days.at(-1)]), sure=months.every(([,d])=>d.lower===d.upper)
  table([['Sampai akhir bulan',180],sure?['Terkumpul',150,true]:['Paling sedikit',150,true],...(sure?[]:[['Paling banyak',150,true]])],
    months.map(([m,d])=>[new Date(m+'-01').toLocaleDateString('id-ID',{timeZone:'UTC',month:'long',year:'numeric'}),rupiah(d.lower),...(sure?[]:[rupiah(d.upper)])]),{size:9})

  heading('Laporan yang dipakai')
  table([['Berkas',150],['Tempat jualan',78],['Periode',108],['Omzet dari kolom',118],['Baris',45,true]],s.reports.map(r=>
    [r.file,r.channel,date(r.start,'short').replace(/ \d+$/,'')+' - '+date(r.end,'short'),r.amountFrom,r.rows.length]))
  for(const r of s.reports.filter(r=>r.rows[0].daily&&s.channels.some(c=>c.name===r.channel&&c.type==='cashier')))
    write('Rekap '+r.file+' memuat pesanan marketplace menurut penjual: '+{no:'tidak',yes:'ya',unknown:'belum tahu'}[r.includes]+'.',{size:9,gap:6})

  const cross=s.findings.filter(e=>e.kind==='cross'), answered=choice=>s.findings.filter(e=>e.choice===choice).length
  heading('Pesanan yang mirip')
  if(!s.findings.length) write('Tidak ditemukan pesanan yang tercatat dua kali.',{size:9})
  else write('Ditemukan '+cross.filter(e=>e.label==='strong').length+' pasangan kuat dan '+cross.filter(e=>e.label==='weak').length+' pasangan lemah antara marketplace dan kasir'+
    (s.findings.length>cross.length?', serta '+(s.findings.length-cross.length)+' baris yang muncul di dua laporan':'')+'.',{size:9})
  if(s.findings.length) write('Jawaban penjual: '+answered('same')+' sama, '+answered('different')+' berbeda, '+answered('unknown')+' belum tahu, '+answered(undefined)+' tidak dijawab. Pasangan lemah yang tidak dijawab tetap dihitung dua-duanya.',{size:9})
  if(t.corrections.length) {
    room(90);y-=4
    write('Baris yang dikeluarkan karena penjual menjawab sama:',{size:9,font:bold})
    table([['Yang dipakai',210],['Yang dikeluarkan',199],['Nilai keluar',90,true]],t.corrections.map(e=>
      [...e.sources.map(r=>r.channel+' baris '+r.row+(r.order?', '+r.order:', '+date(r.date,'short'))),rupiah(e.amount)]),
      {foot:['Jumlah '+t.corrections.length+' baris','',rupiah(t.corrections.reduce((a,e)=>a+e.amount,0))]})
  }

  heading('Semua baris dari laporan')
  const out=new Set(t.corrections.map(e=>e.ids[1])), recap=new Set(s.reports.filter(r=>r.includes!=='no').map(r=>r.id))
  for(const r of s.reports) {
    room(50);y-=6
    write(r.channel+', '+r.file,{size:9,font:bold})
    table([['Baris',34],['Tanggal',62],['Nomor pesanan',130],['Produk',133],['Keadaan',60],['Nilai',80,true]],r.rows.map(row=>
      [row.row,date(row.date,'short'),row.order??'-',itemName(row),row.status==='batal'?'batal':out.has(row.id)?'dikeluarkan':recap.has(r.id)||row.status==='proses'?'rentang':'dihitung',rupiah(row.amount)]),{size:7.5})
  }
  doc.getPages().forEach((p,i,all)=>p.drawText('PajakAgent, halaman '+(i+1)+' dari '+all.length,{x:left,y:30,size:8,font:regular,color:soft}))
  return doc.saveAsBase64()
}

export const documents=async s=>({statement:await declaration(s),evidence:await evidence(s)})
