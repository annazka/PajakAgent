import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {randomUUID,randomBytes} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {PDFDocument,StandardFonts,rgb} from 'pdf-lib'
import {readFile} from 'node:fs/promises'
import {gemini,hash,setup,parseReport,review,declarationInfo,identity,includes} from './agent.mjs'
import {excelToCsv} from './excel.mjs'

// Data demo dihapus setelah sesinya berakhir.
const sessionAge=7*86400000

function validateHistory(channels,history){
  if(Object.keys(history).some(name=>!channels.some(c=>c.type==='market'&&c.name===name)))
    throw Error('Riwayat harus sesuai tujuan marketplace')
}

async function pdf(lines) {
  const doc=await PDFDocument.create()
  let page,y=0
  for(const line of lines) {
    for(const part of String(line).replace(/[^\x20-\x7e]/g,'?').match(/.{1,85}/g)??[]) {
      if(y<50){page=doc.addPage();y=785}
      page.drawText(part,{x:40,y,size:10})
      y-=16
    }
  }
  return doc.saveAsBase64()
}

async function declaration(s) {
  const doc=await PDFDocument.create()
  const [form]=await doc.embedPdf(await readFile(new URL('./lampiran-a.pdf',import.meta.url)))
  const page=doc.addPage([612,792]), font=await doc.embedFont(StandardFonts.Helvetica)
  page.setFont(font)
  page.drawPage(form,{x:0,y:0})
  page.drawRectangle({x:0,y:615,width:612,height:177,color:rgb(1,1,1)})
  const fill=(x,y,width,text)=>{
    page.drawRectangle({x,y:y-4,width,height:15,color:rgb(1,1,1)})
    // Kecilkan huruf supaya nama dan alamat panjang tetap muat.
    page.drawText(text,{x,y,size:Math.min(10,10*width/font.widthOfTextAtSize(text,10))})
  }
  const who=s.identity??{name:s.seller,npwp:'ID FIKTIF',address:'Alamat simulasi, Bogor',city:'Bogor'}
  const name=who.name
  fill(220,523,300,name)
  fill(220,501,300,who.npwp)
  fill(220,479,300,who.address)
  fill(131,309,104,' '+s.status.category)
  fill(298,199,225,who.city+', '+new Date(s.until).toLocaleDateString('id-ID',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'}))
  fill(362,128,160,'  '+name)
  page.drawText('X',{x:225,y:457,size:10})
  return doc.saveAsBase64()
}

async function documents(s) {
  const t=s.turnover, cross=s.findings.filter(e=>e.kind==='cross')
  const count=(list,choice)=>list.filter(e=>e.choice===choice).length
  const statement=await declaration(s)
  const evidence=await pdf(['Lembar bukti simulasi v2 - PMK 37/2025','Bantuan administrasi, periksa dengan konsultan pajak.',
    (s.identity?.name??s.seller)+' / '+s.year+' / '+s.status.category,
    'Tujuan '+s.channels.filter(c=>c.type==='market').map(c=>c.name).join(', '),
    ...Object.entries(s.status.actions).map(([name,action])=>name+' | Surat sebelumnya: '+(s.sentHistory?.[name]??s.history[name])+' | '+action),
    'Tanggal melewati batas '+(t.crossingDate??'belum ditetapkan'),
    'Awal '+t.initial,'Rentang '+t.lower+' - '+(t.upper??'belum lengkap'),
    'Tenggat '+(t.deadline??'belum ditetapkan'),s.status.warning??'',
    ...Object.entries(t.channels).map(([k,v])=>k+' '+v),
    'Pasangan mirip: '+cross.filter(e=>e.label==='strong').length+' kuat, '+cross.filter(e=>e.label==='weak').length+' lemah',
    'Jawaban penjual: '+count(s.findings,'same')+' sama, '+count(s.findings,'different')+' berbeda, '+count(s.findings,'unknown')+' belum tahu, '+count(s.findings,undefined)+' tidak dijawab',
    ...s.reports.filter(r=>r.rows[0].daily).map(r=>'Rekap '+r.file+' memuat pesanan marketplace: '+{no:'tidak',yes:'ya',unknown:'belum tahu'}[r.includes]),
    ...s.reports.map(r=>'Omzet '+r.file+' diambil dari kolom '+r.amountFrom),
    ...t.corrections.map(e=>'Koreksi '+e.id+' -'+e.amount),
    ...s.reports.flatMap(r=>r.rows.map(row=>[row.id,row.channel,row.file,row.row,row.date,row.amount,row.status].join(' | ')))])
  return {statement,evidence}
}

export function server(path=':memory:',choose=process.env.GEMINI_API_KEY?gemini:null) {
  const db=new DatabaseSync(path)
  db.exec('CREATE TABLE IF NOT EXISTS sessions(owner TEXT PRIMARY KEY, expires INTEGER)')
  db.exec('CREATE TABLE IF NOT EXISTS reviews(id TEXT PRIMARY KEY, owner TEXT, revision INTEGER, data TEXT)')
  // Hapus data yang sesinya sudah berakhir.
  function forget(condition,value) {
    db.prepare('DELETE FROM reviews WHERE owner IN (SELECT owner FROM sessions WHERE '+condition+')').run(value)
    db.prepare('DELETE FROM sessions WHERE '+condition).run(value)
  }
  const api=createServer(async(req,res)=>{
    function send(code,data) {
      res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'})
      res.end(JSON.stringify(data))
    }
    try {
      const route=req.url
      if(req.method==='POST' && route==='/sessions'){
        forget('expires<?',Date.now())
        const token=randomBytes(32).toString('hex')
        db.prepare('INSERT INTO sessions VALUES (?,?)').run(hash(token),Date.now()+sessionAge)
        return send(201,{token})
      }
      const token=req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
      if(!token) return send(401,{error:'Sesi diperlukan'})
      const owner=hash(token)
      if(!db.prepare('SELECT 1 FROM sessions WHERE owner=? AND expires>?').get(owner,Date.now()))
        return send(401,{error:'Sesi berakhir'})
      if(req.method==='DELETE'&&route==='/sessions'){
        forget('owner=?',owner)
        return send(200,{})
      }
      if(req.method==='GET'&&route==='/reviews')
        return send(200,db.prepare('SELECT data FROM reviews WHERE owner=? ORDER BY rowid DESC LIMIT 20').all(owner).map(r=>{
          const {id,seller,identity,year,reports,turnover,activity}=JSON.parse(r.data)
          return {id,name:identity?.name??seller,year,files:reports.length,updated:activity.at(-1)?.time??null,lower:turnover?.lower??null,upper:turnover?.upper??null}
        }))
      const chunks=[]
      let size=0
      for await(const part of req){
        size+=part.length
        if(size>1000000)return send(413,{error:'Berkas terlalu besar'})
        chunks.push(part)
      }
      const b=JSON.parse(Buffer.concat(chunks).toString()||'{}')
      const mode=choose?'model':'simulasi lokal'
      if(req.method==='POST'&&route==='/reviews'){
        const input=setup.parse(b)
        validateHistory(input.channels,input.history)
        if(new Set(input.channels.map(c=>c.name)).size!==input.channels.length) throw Error('Kanal ganda')
        const s={...input,id:randomUUID(),until:input.year+'-11-20',version:1,mode,reports:[],activity:[],choices:{},mapped:false,deliveries:{}}
        db.prepare('INSERT INTO reviews VALUES (?,?,?,?)').run(s.id,owner,1,JSON.stringify(s))
        return send(201,s)
      }
      const [,resource,id,kind]=route.split('/')
      const record=db.prepare('SELECT * FROM reviews WHERE id=?').get(resource==='reviews'&&id==='retry'?b.id:id??b.id??'')
      if(!record||record.owner!==owner)return send(403,{error:'Akses ditolak'})
      const s=JSON.parse(record.data)
      function view(){
        const {files,...rest}=s
        return send(200,{...rest,downloads:Object.keys(files??{})})
      }
      if(req.method==='GET'&&resource==='reviews')return view()
      if(req.method==='DELETE'&&resource==='reviews'){
        db.prepare('DELETE FROM reviews WHERE id=?').run(s.id)
        return send(200,{})
      }
      if(req.method==='GET'&&resource==='documents'&&['statement','evidence'].includes(kind)&&s.files){
        res.writeHead(200,{'Content-Type':'application/pdf','Cache-Control':'no-store'})
        return res.end(Buffer.from(s.files[kind],'base64'))
      }
      if(b.key && b.key===s.lastKey && hash([route,b])===s.lastRequest)return view()
      if(b.version!==s.version)return send(409,{error:'Muat ulang versi terbaru'})
      if(req.method==='PATCH'&&resource==='deliveries'){
        if(!s.files||s.status?.actions?.[b.channel]==='sudah sesuai'||!s.channels.some(c=>c.type==='market'&&c.name===b.channel)||b.sent!==true)
          return send(422,{error:'Periksa tujuan'})
        s.deliveries[b.channel]='sudah dikirim'
        s.sentHistory={...s.sentHistory,[b.channel]:s.status.category}
      }else if(req.method!=='POST')return send(405,{})
      else if(route==='/approvals'){
        if(!s.status?.actions||!s.status?.ready||s.pending?.kind!=='draft'||b.digest!==s.digest||b.approve!==true)
          return send(422,{error:'Draf belum disetujui'})
        s.files=await documents(s)
        s.approvedDigest=s.digest
        s.pending=null
      }else{
        if(route==='/eligibility'){
          const info=declarationInfo.parse(b)
          validateHistory(s.channels,info.history)
          Object.assign(s,info)
        }else if(route==='/identity')s.identity=identity.parse(b.identity)
        else if(route==='/reports'){
          if(b.remove!==undefined){
            if(!s.reports.some(r=>r.id===b.remove))return send(422,{error:'Berkas tidak ada'})
            s.reports=s.reports.filter(r=>r.id!==b.remove)
            // Tanpa berkas tidak ada kolom yang perlu dikonfirmasi.
            if(!s.reports.length)s.mapped=true
            for(const pair of Object.keys(s.choices))
              if(pair.split('/').some(row=>row.startsWith(b.remove+'-')))delete s.choices[pair]
          }else{
            const {xlsx,...report}=b.report??{}
            if(xlsx!==undefined)report.csv=await excelToCsv(xlsx)
            // Nomor baris lama tidak berubah, jadi jawaban yang sudah ada tetap dipakai.
            s.reports.push(parseReport(s,report))
            s.mapped=false
          }
        }else if(route==='/decisions'){
          // Jawaban boleh diubah kapan saja. Persetujuan surat lama ikut dibatalkan di bawah.
          if(b.kind==='mapping'?s.pending?.kind!=='mapping':!s.turnover)return send(422,{error:'Periksa jenis keputusan'})
          if(b.kind==='mapping'&&b.confirm===true)s.mapped=true
          else if(b.kind==='recap'){
            const report=s.reports.find(r=>r.id===b.report&&r.rows[0].daily&&s.channels.some(c=>c.name===r.channel&&c.type==='cashier'))
            if(!report)return send(422,{error:'Rekap tidak ada'})
            report.includes=includes.parse(b.includes)
          }else if(b.kind==='correction'&&Array.isArray(b.choices)&&b.choices.length){
            for(const {id,choice} of b.choices){
              if(!s.findings.some(e=>e.id===id)||!['same','different','unknown'].includes(choice))
                return send(422,{error:'Temuan atau keputusan salah'})
              s.choices[id]=choice
            }
          }else return send(422,{error:'Konfirmasi diperlukan'})
        }else if(route!=='/reviews/retry' || !s.error)return send(422,{})
        for(const key of ['files','approvedDigest','digest','status','turnover','pending','findings','error','missing']) delete s[key]
        for(const key of Object.keys(s.deliveries))s.deliveries[key]='perlu ditinjau'
        s.mode=mode
        s.version++
        try {await review(s,choose)}
        catch(err){
          if(err.message!=='Gemini gagal. Coba lagi.')throw err
          s.error=err.message
        }
      }
      s.lastKey=b.key
      s.lastRequest=hash([route,b])
      if(s.version===record.revision)s.version++
      const result=db.prepare('UPDATE reviews SET revision=?,data=? WHERE id=? AND revision=?').run(s.version,JSON.stringify(s),s.id,record.revision)
      if(!result.changes)return send(409,{error:'Versi berubah'})
      return view()
    }catch(err){send(422,{error:err.name==='ZodError'?'Format input salah':err.message})}
  })
  api.on('close',()=>db.close())
  return api
}
if(import.meta.url===pathToFileURL(process.argv[1]).href)
  server('demo.sqlite').listen(3100,'127.0.0.1',()=>console.log('API demo http://127.0.0.1:3100'))
