import {z} from 'zod'
import {createHash} from 'node:crypto'
import {readTable} from './format.mjs'
import {crossMatches,skeleton} from './match.mjs'
import {calculate_turnover,evaluate_readiness,rulesForYear} from './domain/turnover.mjs'

export const hash = value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
const date=z.iso.date()
export const declarationInfo=z.object({
  eligibility:z.enum(['confirmed','unknown','ineligible']).default('unknown'),
  history:z.record(z.string(),z.enum(['none','unknown','sampai dengan','melebihi'])).default({})
})
export const setup=declarationInfo.extend({seller:z.enum(['Rina Demo','Bima Demo','Penjual Demo']).default('Penjual Demo'),year:z.number().int().min(2000).max(2099),profile:z.enum(['individual','company','skb']),
  channels:z.array(z.object({name:z.string().regex(/^[\w -]{1,40}$/),type:z.enum(['market','cashier'])})).min(1).max(12)})
// Jawaban penjual: apakah rekap harian toko memuat pesanan marketplace.
export const includes=z.enum(['no','yes','unknown'])
export const upload=z.object({channel:z.string(),file:z.string().max(90),start:date,end:date,
  daily:z.boolean().optional(),includes:includes.default('unknown'),csv:z.string().max(2000000)})
const text=max=>z.string().trim().min(1).max(max).regex(/^[\x20-\x7e\u00a0-\u00ff]+$/)
export const identity=z.object({name:text(60),npwp:z.string().transform(v=>v.replace(/[\s.-]/g,'')).pipe(z.string().regex(/^\d{15,16}$/)),
  address:text(100),city:text(40)}).nullable()
const long=d=>new Date(d).toLocaleDateString('id-ID',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'})
export function parseReport(s,input) {
  const r=upload.parse(input), type=s.channels.find(c=>c.name===r.channel)?.type, first=s.year+'-01-01'
  if(!type) throw Error('Tempat jualan '+r.channel+' tidak terdaftar di pemeriksaan ini.')
  if(r.start>r.end) throw Error('Tanggal awal laporan harus sebelum tanggal akhirnya.')
  if(r.start<first||r.end>s.until) throw Error('Periode laporan harus di antara '+long(first)+' dan '+long(s.until)+'.')
  const table=readTable(r.csv), cashier=type==='cashier'
  // Catatan per transaksi punya nomor pesanan dan nama produk. Selain itu dianggap total per hari.
  const daily=!(table.columns.includes('order')&&table.columns.includes('item'))
  if(r.daily!==undefined&&r.daily!==daily) throw Error(daily
    ?'Berkas ini berisi total per hari, bukan penjualan satu per satu.':'Berkas ini berisi penjualan satu per satu, bukan total per hari.')
  if(r.daily===undefined&&daily&&!cashier)
    throw Error('Laporan '+r.channel+' harus punya nomor pesanan dan nama produk. Total per hari hanya untuk toko sendiri.')
  const other=s.reports.find(x=>x.channel===r.channel&&x.rows[0].daily!==daily&&x.start<=r.end&&r.start<=x.end)
  if(other) throw Error(r.channel+' sudah punya '+(daily?'catatan per transaksi':'rekap harian')+' untuk periode itu, yaitu '+other.file+
    '. Kalau dipakai dua-duanya, penjualannya dihitung dua kali. Hapus dulu salah satunya.')
  // Nomor berkas tidak dipakai ulang walaupun ada berkas yang dihapus.
  const id=String(Math.max(0,...s.reports.map(r=>Number(r.id)))+1)
  const read=line=>{
    const v=table.read(line), at=' pada baris '+line.row
    if(v.channel!==undefined&&v.channel!==r.channel) throw Error('Kanal berbeda'+at)
    if(!date.safeParse(v.date).success) throw Error('Tanggal tidak terbaca'+at)
    if(v.date<r.start||v.date>r.end) throw Error('Tanggal '+v.date+' di luar periode laporan'+at)
    if(!Number.isSafeInteger(v.amount)) throw Error('Nominal tidak terbaca'+at)
    const empty=[!v.order&&'nomor pesanan',!v.item&&'nama produk',!v.status&&!cashier&&'status'].filter(Boolean)
    if(!daily&&empty.length) throw Error('Data '+empty.join(' dan ')+' kosong'+at)
    return {...v,id:id+'-'+line.row,channel:r.channel,file:r.file,row:line.row,daily,status:v.status||'selesai'}
  }
  // Semua baris dibaca dulu, supaya penjual bisa membetulkan beberapa kesalahan sekaligus.
  const rows=[], wrong=[]
  for(const line of table.rows) try {rows.push(read(line))}catch(err){
    if(err.constructor!==Error) throw err
    wrong.push(err.message)
  }
  if(wrong.length) throw Error(wrong.length===1?wrong[0]:wrong.slice(0,3).join('. ')+'.'+(wrong.length>3?' '+(wrong.length-3)+' baris lain juga bermasalah.':''))
  return {id,channel:r.channel,file:r.file,start:r.start,end:r.end,format:table.format,amountFrom:table.amountFrom,skipped:table.skipped,
    includes:daily&&cashier?r.includes:'no',columns:table.columns,rows,fingerprint:hash(r.csv)}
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
    // Singkatan dan kata lengkapnya mendapat kode yang sama.
    const base=skeleton(word)
    if(!codes.has(base))codes.set(base,'T'+codes.size)
    return codes.get(base)
  })
  return {index,items:pair.sources.map(r=>encode([r.item,r.variant].filter(Boolean).join(' ')))}
}
// Status pesanan hanya bergerak maju, jadi tahap tertinggi berarti laporan yang lebih baru.
const stage=r=>r.status==='batal'?3:r.returned?2:r.status==='selesai'?1:0
// Satu penjualan bisa muncul di beberapa laporan dari tempat jualan yang sama. Tiap salinan
// dipasangkan dengan satu baris yang dipertahankan, jadi tidak ada baris yang dikurangi dua kali.
function overlaps(s) {
  const reports=new Map(s.reports.map(r=>[r.id,r])), market=new Set(s.channels.filter(c=>c.type==='market').map(c=>c.name))
  const groups=new Map(), result=[]
  for(const report of s.reports) {
    for(const [key,rows] of Map.groupBy(report.rows,r=>JSON.stringify([r.channel,r.date,r.order]))) {
      const sales=groups.get(key)??[], free=new Set(sales), left=new Set(rows)
      // Yang paling mirip dipasangkan dulu. Nomor pesanan kasir bisa berulang, jadi barangnya harus sama.
      const levels=[['line','item','variant','qty','amount'],['line','item','variant'],...(market.has(report.channel)?[[]]:[])]
      for(const keys of levels) for(const row of left) for(const sale of free) {
        if(!keys.every(k=>sale[0][k]===row[k])) continue
        sale.push(row)
        free.delete(sale)
        left.delete(row)
        break
      }
      // Baris kembar di dalam satu berkas adalah penjualan yang berbeda.
      for(const row of left) sales.push([row])
      groups.set(key,sales)
    }
  }
  for(const sale of [...groups.values()].flat()) {
    const kept=sale.reduce((a,b)=>stage(b)>stage(a)||(stage(b)===stage(a)&&b.amount>a.amount)?b:a)
    for(const copy of sale) {
      if(copy===kept||copy.status==='batal') continue
      const ids=[kept.id,copy.id], id=ids.join('/'), same=reports.get(kept.id.split('-')[0]).fingerprint===reports.get(copy.id.split('-')[0]).fingerprint
      result.push({id,ids,kind:'overlap',amount:copy.amount,date:copy.date,removeChannel:copy.channel,sources:[kept,copy],choice:s.choices[id],
        reason:[same?'Isi kedua berkas ini sama persis.':(copy.daily?'Tanggal':'Nomor pesanan')+' yang sama ada di dua berkas.',
          kept.item!==copy.item||kept.variant!==copy.variant?'Nama barangnya ditulis berbeda.':'',
          stage(kept)!==stage(copy)?'Statusnya sudah berubah, jadi yang dipakai status terbarunya.':kept.amount!==copy.amount?'Nilainya berbeda, jadi yang dipakai yang lebih besar.':''].filter(Boolean).join(' ')})
    }
  }
  return result
}

// No raw headers, customer data, workspace identifiers or free text leave the server.
export async function gemini(names,context,assess=false) {
  const model=process.env.GEMINI_MODEL||'gemini-3.5-flash-lite'
  const declarations=names.map(name=>({name,description:'Pilih langkah pemeriksaan '+name,
    parameters:{type:'OBJECT',properties:{reason:{type:'STRING',enum:['coverage','overlap','product','mapping']}},required:['reason']}}))
  if(assess) declarations[0].parameters={type:'OBJECT',properties:{
    uncertain:{type:'ARRAY',items:{type:'INTEGER'}}},required:['uncertain']}
  for(let attempt=0;attempt<2;attempt++) {
    try {
      const res=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent',{
        method:'POST',headers:{'x-goog-api-key':process.env.GEMINI_API_KEY,'Content-Type':'application/json'},
        signal:AbortSignal.timeout(10000),body:JSON.stringify({
          contents:[{role:'user',parts:[{text:(assess?'Bandingkan dua daftar kata per index. T dan angka adalah kode kata privat yang konsisten hanya di dalam satu pasangan. Kode sama berarti kata sama. Masukkan index ke uncertain bila ada kata atau kode berbeda, hilang, atau tambahan yang bisa membedakan produk. Daftar identik tidak meragukan. Bila semua identik kembalikan []. ':'Pilih pemeriksaan berikut sesuai bukti. ')+JSON.stringify(context)}]}],
          tools:[{functionDeclarations:declarations}],toolConfig:{functionCallingConfig:{mode:'ANY'}}})})
      if(!res.ok) {
        // 400 atau 403 berarti kuncinya salah, 404 nama modelnya, 429 kuotanya habis.
        console.error('Gemini '+model+' menjawab HTTP '+res.status)
        continue
      }
      const call=(await res.json()).candidates[0].content.parts.find(p=>p.functionCall).functionCall
      if(assess) {
        if(call.name!==names[0])continue
        const indices=z.array(z.number().int().min(0).max(context.length-1)).max(context.length).parse(call.args.uncertain)
        if(new Set(indices).size!==indices.length)continue
        return indices
      }
      return z.object({name:z.enum(names),args:z.object({reason:z.enum(['coverage','overlap','product','mapping'])}).strict()}).parse(call).name
    } catch(err) {
      console.error('Gemini '+model+' gagal: '+err.name)
    }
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
  let copies
  const doubled=()=>copies??=overlaps(s)
  if(reports.some((r,i)=>reports.slice(0,i).some(a=>a.channel===r.channel&&a.start<=r.end&&r.start<=a.end)))
    tools.find_overlap_duplicates=doubled
  const detailed=new Set(reports.filter(r=>!r.rows[0].daily).map(r=>s.channels.find(c=>c.name===r.channel).type))
  if(detailed.has('market')&&detailed.has('cashier'))
    // Salinan laporan tidak dicari pasangan kasirnya, kecuali penjual bilang itu penjualan lain.
    tools.find_cross_channel_matches=()=>crossMatches(s,new Set(doubled().filter(e=>e.choice!=='different').map(e=>e.ids[1])))
  let findings=[]
  while(Object.keys(tools).length) {
    const names=Object.keys(tools)
    const name=choose?await choose(names,{reports:reports.length,missing:s.missing.length,found:findings.length}):names[0]
    if(!names.includes(name)) throw Error('Alat tidak tersedia')
    findings.push(...run(name,tools[name]))
    delete tools[name]
  }
  // Pesanan yang sudah punya pasangan kasir tidak ditawari pasangan lain. Salinan laporan tetap ditanyakan.
  const paired=new Set(findings.filter(e=>e.kind==='cross'&&e.choice==='same').flatMap(e=>e.ids))
  findings=findings.filter(e=>e.kind==='overlap'||e.choice||!e.ids.some(id=>paired.has(id)))
  if(choose===gemini) {
    const pending=findings.filter(e=>e.label==='strong'&&!e.choice)
    for(const e of pending)e.assessment='manual'
    const pairs=pending.filter(e=>e.sources.every(r=>r.item.length<=120)).slice(0,50)
    if(pairs.length){
      const uncertain=await gemini(['flag_uncertain_pairs'],pairs.map(productEvidence),true)
      for(const pair of pairs)pair.assessment='similar'
      run('flag_uncertain_pairs',()=>uncertain.map(i=>{
        pairs[i].assessment='uncertain'
        pairs[i].reason+=' Gemini ragu barangnya sama, jadi cek lagi namanya.'
        return pairs[i].id
      }))
    }
  }
  s.findings=findings.sort((a,b)=>b.amount-a.amount)
  s.turnover=run('calculate_turnover',()=>calculate_turnover(
    reports.flatMap(r=>r.includes==='no'?r.rows:r.rows.map(row=>({...row,unsure:true}))),findings,s.missing.length))
  s.status=run('evaluate_readiness',()=>evaluate_readiness(s))
  for(const key of Object.keys(s.deliveries)) {
    const action=s.status.actions?.[key]
    if(action)s.deliveries[key]=action==='sudah sesuai'?'sudah dikirim':action
  }
  s.rulesVersion=rulesForYear(s.year)
  s.destinations=s.channels.filter(c=>c.type==='market').map(c=>c.name)
  s.pending=findings.some(e=>!e.choice&&e.label!=='weak')||(!s.status.ready&&findings.some(e=>e.choice==='unknown'))
    ?propose('correction'):s.status.ready?propose('draft'):null
  s.digest=hash([s.id,s.seller,s.identity,s.version,s.profile,s.eligibility,s.history,s.sentHistory,s.turnover,s.status,s.year,s.rulesVersion,s.channels,s.reports.map(r=>[r.fingerprint,r.includes])])
}
