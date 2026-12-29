import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {randomUUID,randomBytes} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {PDFDocument,rgb} from 'pdf-lib'
import {readFile} from 'node:fs/promises'
import {gemini,hash,setup,parseReport,review,declarationInfo} from './agent.mjs'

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
  const page=doc.addPage([612,792])
  page.drawPage(form,{x:0,y:0})
  page.drawRectangle({x:0,y:615,width:612,height:177,color:rgb(1,1,1)})
  const fill=(x,y,width,text)=>{
    page.drawRectangle({x,y:y-4,width,height:15,color:rgb(1,1,1)})
    page.drawText(text,{x,y,size:10})
  }
  const name=s.seller
  fill(220,523,300,name)
  fill(220,501,300,'ID FIKTIF')
  fill(220,479,300,'Alamat simulasi, Bogor')
  fill(131,309,104,' '+s.status.category)
  fill(298,199,225,'Bogor, 20 November 2026')
  fill(362,128,160,name)
  page.drawText('X',{x:225,y:457,size:10})
  return doc.saveAsBase64()
}

async function documents(s) {
  const t=s.turnover
  const statement=await declaration(s)
  const evidence=await pdf(['Lembar bukti simulasi v2 - PMK 37/2025','Bantuan administrasi, periksa dengan konsultan pajak.',
    s.seller+' / '+s.year+' / '+s.status.category,
    'Tujuan '+s.channels.filter(c=>c.type==='market').map(c=>c.name).join(', '),
    ...Object.entries(s.status.actions).map(([name,action])=>name+' | Surat sebelumnya: '+(s.sentHistory?.[name]??s.history[name])+' | '+action),
    'Tanggal melewati batas '+(t.crossingDate??'belum ditetapkan'),
    'Awal '+t.initial,'Rentang '+t.lower+' - '+(t.upper??'belum lengkap'),
    'Tenggat '+(t.deadline??'belum ditetapkan'),s.status.warning??'',
    ...Object.entries(t.channels).map(([k,v])=>k+' '+v),
    ...t.corrections.map(e=>'Koreksi '+e.id+' -'+e.amount),
    ...s.reports.flatMap(r=>r.rows.map(row=>[row.id,row.channel,row.file,row.row,row.date,row.amount].join(' | ')))])
  return {statement,evidence}
}

export function server(path=':memory:',choose=process.env.GEMINI_API_KEY?gemini:null) {
  const db=new DatabaseSync(path)
  db.exec('CREATE TABLE IF NOT EXISTS sessions(owner TEXT PRIMARY KEY, expires INTEGER)')
  db.exec('CREATE TABLE IF NOT EXISTS reviews(id TEXT PRIMARY KEY, owner TEXT, revision INTEGER, data TEXT)')
  const api=createServer(async(req,res)=>{
    function send(code,data) {
      res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'})
      res.end(JSON.stringify(data))
    }
    try {
      const route=req.url
      if(req.method==='POST' && route==='/sessions'){
        const token=randomBytes(32).toString('hex')
        db.prepare('INSERT INTO sessions VALUES (?,?)').run(hash(token),Date.now()+86400000)
        return send(201,{token})
      }
      const token=req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
      if(!token) return send(401,{error:'Sesi diperlukan'})
      const owner=hash(token)
      if(!db.prepare('SELECT 1 FROM sessions WHERE owner=? AND expires>?').get(owner,Date.now()))
        return send(401,{error:'Sesi berakhir'})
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
        }else if(route==='/reports'){
          s.reports.push(parseReport(s,b.report))
          s.mapped=false
          s.choices={}
        }else if(route==='/decisions'){
          if(b.kind!==s.pending?.kind)return send(422,{error:'Periksa jenis keputusan'})
          if(b.kind==='mapping'&&b.confirm===true)s.mapped=true
          else if(b.kind==='correction'&&Array.isArray(b.choices)&&b.choices.length){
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
