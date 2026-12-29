import {z} from 'zod'
import Papa from 'papaparse'
import {createHash} from 'node:crypto'
import {calculate_turnover,evaluate_readiness,rulesForYear} from './domain/turnover.mjs'

export const hash = value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
const date=z.iso.date()
export const declarationInfo=z.object({
  eligibility:z.enum(['confirmed','unknown','ineligible']).default('unknown'),
  history:z.record(z.string(),z.enum(['none','unknown','sampai dengan','melebihi'])).default({})
})
export const setup=declarationInfo.extend({seller:z.enum(['Rina Demo','Bima Demo','Penjual Demo']).default('Penjual Demo'),year:z.number().int().min(2000).max(2099),profile:z.enum(['individual','company','skb']),
  channels:z.array(z.object({name:z.string().regex(/^[\w -]{1,40}$/),type:z.enum(['market','cashier'])})).min(1).max(12)})
export const upload=z.object({channel:z.string(),file:z.string().max(90),start:date,end:date,
  daily:z.boolean(),csv:z.string().max(500000)})
const fields=['date','amount','order','item','qty','variant','status','line','net','review']
const aliases=['tanggal|date','omzet|bruto|gross sales|total harga produk|amount','no. pesanan|order id|order','produk|item','jumlah|qty','variasi|variant','status','line|baris','net|pencairan','voucher|ongkir|retur|pajak|pembatalan|diskon|ppn|refund|potongan harga']
const field=h=>fields[aliases.findIndex(a=>a.split('|').includes(h.trim().toLowerCase()))]
export function parseReport(s,input) {
  const r=upload.parse(input)
  if(!s.channels.some(c=>c.name===r.channel)||r.start>r.end||
     ![r.start,r.end].every(d=>d.startsWith(String(s.year))&&d<=s.until)) throw Error('Periode atau kanal salah')
  const {data,errors}=Papa.parse(r.csv,{skipEmptyLines:true,delimiter:','})
  const headers=data.shift()
  if(errors.length||!headers?.length||headers.length>30||!data.length||data.length>2000) throw Error('CSV tidak valid')
  const columns=headers.map(field)
  if(columns.some((c,i)=>!c && !/^(nama|alamat|nik|npwp|nama pembeli|catatan|kanal)$/i.test(headers[i].trim())))
    throw Error('Kolom belum dikenali. Gunakan template dan periksa komponen omzet.')
  if(columns.filter(c=>c==='amount').length!==1 || columns.filter(c=>c==='date').length!==1)
    throw Error('Konfirmasi tanggal dan bruto. Gunakan kolom tanggal dan omzet pada template.')
  const id=String(s.reports.length+1)
  const rows=data.map((values,i)=>{
    const v={}
    if(values.length!==headers.length) throw Error('Jumlah kolom salah pada baris '+(i+2))
    columns.forEach((c,j)=>{
      if(headers[j].trim().toLowerCase()==='kanal'&&values[j].trim()!==r.channel)
        throw Error('Kanal berbeda pada baris '+(i+2))
      if(c && c!=='net' && c!=='review') v[c]=values[j].trim()
    })
    const uncertain=columns.some((c,j)=>c==='review'&&values[j].trim()&&values[j].trim()!=='0')
    if(!date.safeParse(v.date).success||v.date<r.start||v.date>r.end||!/^\d+$/.test(v.amount)||
      !Number.isSafeInteger(Number(v.amount))||(!r.daily&&(!v.order||!v.item||!v.status)))
      throw Error('Periksa data baris '+(i+2))
    return {...v,id:id+'-'+(i+2),channel:r.channel,file:r.file,row:i+2,daily:r.daily,
      amount:Number(v.amount),status:uncertain?'periksa':v.status?.toLowerCase()??'selesai'}
  })
  return {id,channel:r.channel,file:r.file,start:r.start,end:r.end,columns,rows,fingerprint:hash(r.csv)}
}

function missingPeriods(s) {
  const gaps=[]
  for(const c of s.channels) {
    let next=s.year+'-01-01'
    const reports=s.reports.filter(r=>r.channel===c.name).sort((a,b)=>a.start.localeCompare(b.start))
    for(const r of reports) {
      if(r.start>next) gaps.push({channel:c.name,from:next,before:r.start})
      if(r.end>=next) next=new Date(Date.parse(r.end)+86400000).toISOString().slice(0,10)
    }
    if(next<=s.until) gaps.push({channel:c.name,from:next,through:s.until})
  }
  return gaps
}

const normalize=v=>(v??'').toLowerCase().replace(/\bkmj\b/g,'kemeja').replace(/\bnvy\b/g,'navy')
  .replace(/(\d)\s+(kg|g|ml|l|cm|m|gb|tb)\b/g,'$1$2').trim()

// A fresh dictionary per pair preserves equality without exposing unknown text.
export function productEvidence(pair,index) {
  const codes=new Map()
  const encode=item=>normalize(item).split(/\s+/).map(word=>{
    if(['kemeja','flanel','navy','l','s','xl','m','kain','buku'].includes(word))return word
    if(!codes.has(word))codes.set(word,'T'+codes.size)
    return codes.get(word)
  })
  return {index,items:pair.sources.map(r=>encode(r.item))}
}
function candidates(s,cross) {
  const result=[]
  const buckets=new Map()
  const reports=new Map(s.reports.map(r=>[r.id,r]))
  for(const report of s.reports) for(const b of report.rows) {
    const key=b.date+'-'+b.amount
    const prev=buckets.get(key)??[]
    for(const a of prev) {
      if((a.channel!==b.channel)!==cross) continue
      const sameFile=reports.get(a.id.split('-')[0]).fingerprint===report.fingerprint
      if(a.daily||b.daily) {
        if(cross||!a.daily||!b.daily) continue
      } else if(cross) {
        if(a.qty!==b.qty||a.variant!==b.variant) continue
        const words=normalize(a.item).split(/\s+/)
        const other=normalize(b.item).split(/\s+/)
        if(!words.some(w=>other.includes(w))) continue
      } else if(a.order!==b.order||a.line!==b.line||a.item!==b.item||a.status!==b.status) continue
      const ids=[a.id,b.id]
      const id=ids.join('/')
      result.push({id,ids,kind:cross?'cross':'overlap',amount:b.amount,date:b.date,
        removeChannel:b.channel,sources:[a,b],choice:s.choices[id],
        reason:cross?'Tanggal dan nilai cocok, nama barang mirip. Periksa apakah pesanan berbeda.':
        sameFile?'Sidik berkas sama. Periksa sumber.':'Periode dan nilai beririsan. Periksa kedua baris.'})
      if(result.length>3000) throw Error('Terlalu banyak pasangan. Periksa berkas.')
    }
    prev.push(b)
    buckets.set(key,prev)
  }
  return result
}

// No raw headers, customer data, workspace identifiers or free text leave the server.
export async function gemini(names,context,assess=false) {
  const model=process.env.GEMINI_MODEL
  if(!model||!/^[\w.-]+$/.test(model)) throw Error('Periksa GEMINI_MODEL')
  const declarations=names.map(name=>({name,description:'Pilih langkah pemeriksaan '+name,
    parameters:{type:'OBJECT',properties:{reason:{type:'STRING',enum:['coverage','overlap','product','mapping']}},required:['reason']}}))
  if(assess) declarations[0].parameters={type:'OBJECT',properties:{
    uncertain:{type:'ARRAY',items:{type:'INTEGER'}}},required:['uncertain']}
  for(let attempt=0;attempt<2;attempt++) {
    try {
      const res=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{
        method:'POST',headers:{'x-goog-api-key':process.env.GEMINI_API_KEY,'Content-Type':'application/json'},
        signal:AbortSignal.timeout(10000),body:JSON.stringify({
          contents:[{role:'user',parts:[{text:(assess?'Bandingkan dua daftar kata per index. T dan angka adalah kode kata privat yang konsisten hanya di dalam satu pasangan. Kode sama berarti kata sama. Masukkan index ke uncertain bila ada kata atau kode berbeda, hilang, atau tambahan yang bisa membedakan produk. Daftar identik tidak meragukan. Bila semua identik kembalikan []. ':'Pilih pemeriksaan berikut sesuai bukti. ')+JSON.stringify(context)}]}],
          tools:[{functionDeclarations:declarations}],toolConfig:{functionCallingConfig:{mode:'ANY'}}})})
      if(!res.ok) continue
      const call=(await res.json()).candidates[0].content.parts.find(p=>p.functionCall).functionCall
      if(assess) {
        if(call.name!==names[0])continue
        const indices=z.array(z.number().int().min(0).max(context.length-1)).max(context.length).parse(call.args.uncertain)
        if(new Set(indices).size!==indices.length)continue
        return indices
      }
      return z.object({name:z.enum(names),args:z.object({reason:z.enum(['coverage','overlap','product','mapping'])}).strict()}).parse(call).name
    } catch {}
  }
  throw Error('Gemini gagal. Coba lagi.')
}

export async function review(s,choose) {
  const run=(tool,fn)=>{
    const value=fn()
    s.activity.push({tool,time:new Date().toISOString(),version:s.version,count:Array.isArray(value)?value.length:1})
    return value
  }
  const reports=run('list_reports',()=>s.reports)
  const propose=kind=>run('request_approval',()=>({kind,version:s.version}))
  if(!s.mapped) {
    s.mapping=run('propose_column_mapping',()=>reports.map(r=>({id:r.id,columns:r.columns,
      reason:'Cocokkan urutan kolom sumber. Bruto digunakan untuk omzet, pencairan dipisahkan.'})))
    s.pending=propose('mapping')
    return
  }
  s.missing=run('check_missing_periods',()=>missingPeriods(s))
  const tools={}
  if(reports.some((r,i)=>reports.slice(0,i).some(a=>a.channel===r.channel&&a.start<=r.end&&r.start<=a.end)))
    tools.find_overlap_duplicates=()=>candidates(s,false)
  if(new Set(reports.filter(r=>!r.rows[0].daily).map(r=>r.channel)).size>1)
    tools.find_cross_channel_matches=()=>candidates(s,true)
  const findings=[]
  while(Object.keys(tools).length) {
    const names=Object.keys(tools)
    const name=choose?await choose(names,{reports:reports.length,missing:s.missing.length,found:findings.length}):names[0]
    if(!names.includes(name)) throw Error('Alat tidak tersedia')
    findings.push(...run(name,tools[name]))
    delete tools[name]
  }
  if(choose===gemini) {
    const pending=findings.filter(e=>e.kind==='cross'&&!e.choice)
    for(const e of pending)e.assessment='manual'
    const pairs=pending.filter(e=>e.sources.every(r=>r.item.length<=120)).slice(0,50)
    if(pairs.length){
      const uncertain=await gemini(['flag_uncertain_pairs'],pairs.map(productEvidence),true)
      for(const pair of pairs)pair.assessment='similar'
      run('flag_uncertain_pairs',()=>uncertain.map(i=>{
        pairs[i].assessment='uncertain'
        pairs[i].reason+=' Model meminta pemeriksaan ulang deskripsi.'
        return pairs[i].id
      }))
    }
  }
  s.findings=findings.sort((a,b)=>b.amount-a.amount)
  s.turnover=run('calculate_turnover',()=>calculate_turnover(reports.flatMap(r=>r.rows),findings,s.missing.length))
  s.status=run('evaluate_readiness',()=>evaluate_readiness(s))
  for(const key of Object.keys(s.deliveries)) {
    const action=s.status.actions?.[key]
    if(action)s.deliveries[key]=action==='sudah sesuai'?'sudah dikirim':action
  }
  s.rulesVersion=rulesForYear(s.year)
  s.destinations=s.channels.filter(c=>c.type==='market').map(c=>c.name)
  s.pending=findings.some(e=>!e.choice)||(!s.status.ready&&findings.some(e=>e.choice==='unknown'))
    ?propose('correction'):s.status.ready?propose('draft'):null
  s.digest=hash([s.id,s.seller,s.version,s.profile,s.eligibility,s.history,s.sentHistory,s.turnover,s.status,s.year,s.rulesVersion,s.channels,s.reports.map(r=>r.fingerprint)])
}
