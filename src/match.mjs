// Pencocokan marketplace dengan catatan kasir. Batasnya untuk data demo, belum diuji pada data nyata.
const maxDays=2, maxDifference=0.1
const shift=(date,days)=>new Date(Date.parse(date)+days*86400000).toISOString().slice(0,10)

export const words=text=>(text??'').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,' ')
  .replace(/(\d)\s+(kg|g|ml|l|cm|m|gb|tb)\b/g,'$1$2').split(/\s+/).filter(Boolean)
// Kerangka konsonan, supaya "clna" sama dengan "celana" dan "kng" sama dengan "kuning".
// Ukuran dan angka harus persis.
export const skeleton=word=>word.length<3||/\d/.test(word)?word:
  word.replaceAll('sh','s').replace(/(?!^)[aeiou]/g,'').replace(/(.)\1+/g,'$1')

// Satuan dibuang, jadi "24 cm" sama dengan "24".
const name=row=>words([row.item,row.variant].filter(Boolean).join(' ')).map(w=>w.replace(/^(\d+)[a-z]+$/,'$1'))
const sizes=row=>name(row).filter(w=>/^(x*[sl]|m)$/.test(w)||/\d/.test(w))
// Mengembalikan pembeda dua barang, atau null bila barangnya cocok.
function difference(a,b) {
  const mine=sizes(a), other=sizes(b)
  const sized=mine.length&&other.length&&!mine.some(w=>other.includes(w))
  const first=name(a).map(skeleton), rest=name(b).map(skeleton), shortest=Math.min(first.length,rest.length)
  let shared=0
  for(const word of first) {
    const i=rest.indexOf(word)
    if(i>=0){rest.splice(i,1);shared++}
  }
  const counted=a.qty&&b.qty&&Number(a.qty)!==Number(b.qty)
  return shared<=shortest/2?'barang':sized?'ukuran':counted?'jumlah':null
}

function reason(a,b,days,differs) {
  const parts=[days===0?'Tanggalnya sama':'Tanggalnya beda '+Math.abs(days)+' hari',
    a.amount===b.amount?'nilainya sama':'nilainya beda sedikit',differs?'tapi '+differs+'nya berbeda.':'dan nama barangnya mirip.']
  return parts.join(', ').replace(', dan',' dan').replace(', tapi',' tapi')
}

export function crossMatches(s) {
  const cashiers=new Set(s.channels.filter(c=>c.type==='cashier').map(c=>c.name))
  const rows=s.reports.flatMap(r=>r.rows).filter(r=>!r.daily&&r.status!=='batal')
  const byDate=Map.groupBy(rows.filter(r=>cashiers.has(r.channel)),r=>r.date)
  const strong=[], weak=[]
  for(const a of rows) {
    if(cashiers.has(a.channel)) continue
    for(let days=-maxDays;days<=maxDays;days++) for(const b of byDate.get(shift(a.date,days))??[]) {
      if(Math.abs(a.amount-b.amount)>a.amount*maxDifference) continue
      const differs=difference(a,b), same=!differs, ids=[a.id,b.id], id=ids.join('/')
      // Nilai marketplace dipakai karena punya nomor pesanan. Catatan kasirnya yang dikeluarkan.
      ;(same?strong:weak).push({id,ids,kind:'cross',label:same?'strong':'weak',amount:b.amount,date:b.date,days:Math.abs(days),
        removeChannel:b.channel,sources:[a,b],choice:s.choices[id],reason:reason(a,b,days,differs)})
      if(strong.length>3000) throw Error('Terlalu banyak pasangan. Periksa berkas.')
    }
  }
  // Baris yang sudah punya pasangan kuat tidak perlu ditawarkan lagi sebagai pasangan lemah.
  const paired=new Set(strong.flatMap(e=>e.ids))
  return [...strong,...weak.filter(e=>e.choice||!e.ids.some(id=>paired.has(id)))]
}
