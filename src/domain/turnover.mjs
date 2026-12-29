import { evaluateReadiness } from './readiness.ts'

const threshold = 500_000_000
export const rulesForYear=year=>year===2026?'simulasi-v2':null
// Each candidate is a pair of equal-value sales on the same day.
// One source row may participate in at most one accepted correction.
function maximumDiscount(edges) {
  if (!edges.length) return 0
  const [first,...rest] = edges
  const compatible = rest.filter(e => !e.ids.some(id => first.ids.includes(id)))
  return Math.max(first.amount + maximumDiscount(compatible), maximumDiscount(rest))
}

function possibleDiscount(edges) {
  const pending = new Set(edges)
  let discount = 0
  for (const seed of pending) {
    const group = [seed]
    pending.delete(seed)
    for (const edge of group) {
      for (const next of pending) {
        if (next.ids.some(id => edge.ids.includes(id))) {
          pending.delete(next)
          group.push(next)
        }
      }
    }
    // Larger or multi-copy clusters require manual review.
    if (group.length > 16 || new Set(group.flatMap(e=>e.ids)).size > 2 &&
        group.some(e=>e.kind === 'overlap')) return null
    discount += maximumDiscount(group)
  }
  return discount
}

export function calculate_turnover(rows, findings, missing) {
  const channels = new Map(), days = new Map(), used = new Set()
  let initial = 0, unsafe = false
  for (const row of rows) {
    initial += row.amount
    if (!Number.isSafeInteger(initial) || !Number.isSafeInteger(row.amount) || row.amount < 0)
      throw Error('Nominal rupiah tidak valid')
    channels.set(row.channel,(channels.get(row.channel) ?? 0)+row.amount)
    if (!days.has(row.date)) days.set(row.date,{total:0,edges:[]})
    days.get(row.date).total += row.amount
    if (row.status !== 'selesai') unsafe = true
  }
  const corrections = findings.filter(e=>e.choice==='same')
  for (const e of corrections) {
    if (e.ids.some(id=>used.has(id))) throw Error('Koreksi berbagi baris')
    e.ids.forEach(id=>used.add(id))
    days.get(e.date).total -= e.amount
    channels.set(e.removeChannel,channels.get(e.removeChannel)-e.amount)
  }
  for (const e of findings) {
    if (!e.choice || e.choice==='unknown') {
      if (!e.ids.some(id=>used.has(id))) days.get(e.date).edges.push(e)
    }
  }
  let lower=0, upper=0
  const daily=[]
  for (const date of [...days.keys()].sort()) {
    const day=days.get(date)
    const discount=possibleDiscount(day.edges)
    if (discount===null) unsafe=true
    upper+=day.total
    lower+=day.total-(discount??0)
    daily.push({date,lower:unsafe?null:lower,upper:unsafe?null:upper})
  }
  const earliest=daily.find(d=>d.upper>threshold)?.date
  const latest=daily.find(d=>d.lower>threshold)?.date
  const month=!unsafe && !missing && latest && earliest.slice(0,7)===latest.slice(0,7)
    ? latest.slice(0,7) : null
  const deadline=month ? new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).toISOString().slice(0,10) : null
  return {initial,channels:Object.fromEntries(channels),corrections,daily,
    lower:unsafe?null:lower,upper:unsafe||missing?null:upper,
    crossingDate:month && earliest===latest?latest:null,month,deadline}
}

export function evaluate_readiness(s) {
  const t=s.turnover
  const result=evaluateReadiness({eligible:s.profile==='individual' && s.eligibility==='confirmed' && s.channels.some(c=>c.type==='market'),
    rulesVersion:rulesForYear(s.year),mappingConfirmed:s.mapped,
    coverage:s.missing.length?'missing-additions-only':'complete',
    lower:t.lower,upper:t.upper,crossingMonthKnown:!!t.month})
  if(!result.ready)return result
  const hold=reason=>({ready:false,reason})
  const actions=Object.create(null)
  for(const {name,type} of s.channels){
    if(type!=='market')continue
    const prior=s.sentHistory?.[name]??s.history?.[name]
    if(!prior||prior==='unknown')return hold('Konfirmasi riwayat surat tahun ini untuk '+name)
    if(prior==='melebihi'&&result.category==='sampai dengan')
      return hold('Periksa konflik dengan surat sebelumnya untuk '+name)
    actions[name]=prior===result.category?'sudah sesuai':prior==='none'?'surat awal':'perlu diganti'
  }
  if(Object.values(actions).every(a=>a==='sudah sesuai'))return hold('Semua tujuan sudah memiliki surat dengan kategori ini.')
  const warning=Object.values(actions).includes('surat awal')
    ?'Periksa waktu penyampaian awal dan penghasilan yang sudah diterima. '+(result.warning??'')
    :result.warning
  return {...result,actions,warning}
}
