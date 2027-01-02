// Pencocokan marketplace dengan catatan kasir. Batasnya untuk data demo, belum diuji pada data nyata.
const maxDays=2, maxDifference=0.1
// Di atas batas ini penjual tidak mungkin menjawabnya satu per satu, dan servernya ikut lambat.
const maxPairs=10000, maxCompared=60000, maxWeak=200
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
const describe=row=>({sizes:sizes(row),base:name(row).map(skeleton),qty:Number(row.qty)||0})
// Mengembalikan pembeda dua barang, atau null bila barangnya cocok.
function difference(a,b) {
  const sized=a.sizes.length&&b.sizes.length&&!a.sizes.some(w=>b.sizes.includes(w))
  const rest=[...b.base], shortest=Math.min(a.base.length,rest.length)
  let shared=0
  for(const word of a.base) {
    const i=rest.indexOf(word)
    if(i>=0){rest.splice(i,1);shared++}
  }
  const counted=a.qty&&b.qty&&a.qty!==b.qty
  return shared<=shortest/2?'barang':sized?'ukuran':counted?'jumlah':null
}

function reason(a,b,days,differs) {
  const parts=[days===0?'Tanggalnya sama':'Tanggalnya beda '+Math.abs(days)+' hari',
    a.amount===b.amount?'nilainya sama':'nilainya beda sedikit',differs?'tapi '+differs+'nya berbeda.':'dan nama barangnya mirip.']
  return parts.join(', ').replace(', dan',' dan').replace(', tapi',' tapi')
}

export function crossMatches(s,copies=new Set()) {
  const cashiers=new Set(s.channels.filter(c=>c.type==='cashier').map(c=>c.name))
  const rows=s.reports.flatMap(r=>r.rows).filter(r=>!r.daily&&r.status!=='batal'&&!copies.has(r.id))
  const byDate=Map.groupBy(rows.filter(r=>cashiers.has(r.channel)),r=>r.date), described=new Map(rows.map(r=>[r.id,describe(r)]))
  const strong=[], weak=[]
  let compared=0
  for(const a of rows) {
    if(cashiers.has(a.channel)) continue
    for(let days=-maxDays;days<=maxDays;days++) for(const b of byDate.get(shift(a.date,days))??[]) {
      if(Math.abs(a.amount-b.amount)>a.amount*maxDifference) continue
      if(strong.length>=maxPairs||++compared>maxCompared) throw Error('Terlalu banyak penjualan yang mirip antara marketplace dan kasir. Hapus berkas kasirnya, lalu unggah sebagai rekap total per hari.')
      const differs=difference(described.get(a.id),described.get(b.id)), same=!differs, ids=[a.id,b.id], id=ids.join('/')
      // Nilai marketplace dipakai karena punya nomor pesanan. Catatan kasirnya yang dikeluarkan.
      ;(same?strong:weak).push({id,ids,kind:'cross',label:same?'strong':'weak',amount:b.amount,date:b.date,days:Math.abs(days),
        removeChannel:b.channel,sources:[a,b],choice:s.choices[id],reason:reason(a,b,days,differs)})
    }
  }
  // Baris yang sudah punya pasangan kuat tidak perlu ditawarkan lagi sebagai pasangan lemah.
  const paired=new Set(strong.flatMap(e=>e.ids))
  // Pasangan lemah tidak mengubah rentang, jadi cukup tampilkan yang nilainya paling besar.
  const open=weak.filter(e=>!e.choice&&!e.ids.some(id=>paired.has(id))).sort((a,b)=>b.amount-a.amount).slice(0,maxWeak)
  return [...strong,...weak.filter(e=>e.choice),...open]
}
