import { evaluateReadiness } from './readiness.ts'

const threshold = 500_000_000
export const rulesForYear=year=>year===2026?'simulasi-v2':null
// Each candidate is a pair of rows that may describe one sale. The second row is the one removed.
// One source row may participate in at most one accepted correction.
function maximumDiscount(edges) {
  if (!edges.length) return 0
  if (edges.length > 16) return discountBound(edges)
  const [first,...rest] = edges
  const compatible = rest.filter(e => !e.ids.some(id => first.ids.includes(id)))
  return Math.max(first.amount + maximumDiscount(compatible), maximumDiscount(rest))
}

// Large clusters skip the exact search. Every row still counts once, so the real discount never exceeds this.
function discountBound(edges) {
  const total = side => {
    const highest = new Map()
    for (const e of edges) highest.set(e.ids[side],Math.max(highest.get(e.ids[side]) ?? 0,e.amount))
    return [...highest.values()].reduce((a,b)=>a+b,0)
  }
  return Math.min(total(0),total(1))
}

// Spreads the largest possible discount over the dates of the removed rows.
// Pairs may span several days, so each cluster is measured cumulatively.
function possibleDiscounts(edges) {
  const pending = new Set(edges), byDate = new Map(), manual = []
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
    const dates = [...new Set(group.map(e=>e.date))].sort()
    // Multi-copy overlap clusters require manual review.
    if (group.some(e=>e.kind === 'overlap') && (group.length > 16 || new Set(group.flatMap(e=>e.ids)).size > 2)) {
      manual.push(dates[0])
      continue
    }
    let before = 0
    for (const date of dates) {
      const discount = maximumDiscount(group.filter(e=>e.date <= date))
      byDate.set(date,(byDate.get(date) ?? 0)+discount-before)
      before = discount
    }
  }
  return {byDate,manual}
}

export function calculate_turnover(rows, findings, missing) {
  const channels = new Map(), days = new Map(), used = new Set(), unsure = new Set(), edges = []
  let initial = 0, unsafe = false
  for (const row of rows) {
    if (row.status === 'batal') continue
    initial += row.amount
    if (!Number.isSafeInteger(initial) || !Number.isSafeInteger(row.amount) || row.amount < 0)
      throw Error('Nominal rupiah tidak valid')
    channels.set(row.channel,(channels.get(row.channel) ?? 0)+row.amount)
    if (!days.has(row.date)) days.set(row.date,{total:0,unsure:0})
    days.get(row.date).total += row.amount
    // Unfinished orders and recaps that may repeat marketplace orders count from zero to full value.
    if (row.unsure || row.status === 'proses') {
      days.get(row.date).unsure += row.amount
      unsure.add(row.id)
    } else if (row.status !== 'selesai') unsafe = true
  }
  const corrections = findings.filter(e=>e.choice==='same')
  for (const e of corrections) {
    if (e.ids.some(id=>used.has(id))) throw Error('Satu baris hanya boleh punya satu pasangan yang sama. Periksa jawabanmu.')
    e.ids.forEach(id=>used.add(id))
    days.get(e.date).total -= e.amount
    if (unsure.has(e.ids[1])) days.get(e.date).unsure -= e.amount
    channels.set(e.removeChannel,channels.get(e.removeChannel)-e.amount)
  }
  for (const e of findings) {
    // Weak pairs stay out of the range until the seller answers them.
    if (e.choice==='unknown' || (!e.choice && e.label!=='weak')) {
      if (!e.ids.some(id=>used.has(id)) && !unsure.has(e.ids[1])) edges.push(e)
    }
  }
  const {byDate,manual} = possibleDiscounts(edges)
  let lower=0, upper=0
  const daily=[]
  for (const date of [...days.keys()].sort()) {
    const day=days.get(date)
    if (manual.includes(date)) unsafe=true
    upper+=day.total
    lower+=day.total-day.unsure-(byDate.get(date)??0)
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
