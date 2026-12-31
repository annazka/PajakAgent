import Papa from 'papaparse'

// Format laporan yang dikenali. Arti kolomnya sudah diketahui, jadi kolom lain bisa diabaikan.
// Omzet memakai harga sebelum diskon (PMK 37/2025 pasal 1 angka 10).
const formats=[
  {name:'Shopee',need:['no. pesanan','status pesanan','waktu pesanan dibuat','total harga produk'],
    fields:{'no. pesanan':'order','status pesanan':'status','waktu pesanan dibuat':'date','nama produk':'item','nama variasi':'variant',variasi:'variant',
      jumlah:'qty','total harga produk':'amount','harga awal':'price','returned quantity':'returned'}},
  {name:'Tokopedia & TikTok Shop',need:['order id','order status','created time','sku subtotal before discount'],
    fields:{'order id':'order','order status':'status','created time':'date','product name':'item',variation:'variant',
      quantity:'qty','sku subtotal before discount':'amount','sku quantity of return':'returned'}},
  {name:'Tokopedia',need:['invoice','tanggal pembayaran','status terakhir','nilai penjualan (idr)'],
    fields:{invoice:'order','tanggal pembayaran':'date','status terakhir':'status','nama produk':'item',
      'jumlah produk dibeli':'qty','nilai penjualan (idr)':'amount'}}
]
const aliases={date:'tanggal|date',amount:'omzet|bruto|gross sales|total harga produk|amount|total',order:'no. pesanan|order id|order|no_struk|no. struk|nomor struk',
  item:'produk|item|barang|nama barang',qty:'jumlah|qty',variant:'variasi|variant',status:'status',line:'line|baris',net:'net|pencairan',
  review:'voucher|ongkir|retur|pajak|pembatalan|diskon|ppn|refund|potongan harga',channel:'kanal'}
const template=Object.fromEntries(Object.entries(aliases).flatMap(([field,names])=>names.split('|').map(name=>[name,field])))
const ignored=/^(nama|alamat|nik|npwp|nama pembeli|catatan|jam)$/

const key=text=>text.trim().toLowerCase()
const find=header=>formats.find(f=>f.need.every(name=>header.includes(name)))

// Tanggal Indonesia ditulis hari dulu, jadi 03/04/2026 berarti 3 April.
export function toDate(text) {
  const iso=text.match(/^(\d{4})[-/](\d{2})[-/](\d{2})(?!\d)/)
  if(iso) return iso.slice(1,4).join('-')
  const local=text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?!\d)/)
  return local?[local[3],local[2].padStart(2,'0'),local[1].padStart(2,'0')].join('-'):text
}
export function toRupiah(text) {
  const n=text.replace(/^(rp|idr)\.?\s*/i,'')
  if(/^\d+$/.test(n)) return Number(n)
  if(/^\d{1,3}(\.\d{3})+(,0+)?$/.test(n)) return Number(n.split(',')[0].replaceAll('.',''))
  if(/^\d{1,3}(,\d{3})+(\.0+)?$/.test(n)) return Number(n.split('.')[0].replaceAll(',',''))
  return NaN
}
// selesai dihitung, batal tidak, proses menjadi rentang. Status lain menunggu pemeriksaan.
export function toStatus(text) {
  const status=key(text).replace(/^pesanan /,'')
  if(/^(selesai|completed)$/.test(status)) return 'selesai'
  if(/^(batal|dibatalkan|cancell?ed|belum (di)?bayar|unpaid)$/.test(status)) return 'batal'
  if(/^(perlu dikirim|siap dikirim|sedang dikirim|dikirim|telah dikirim|diproses|sedang diproses|to ship|awaiting shipment|awaiting collection|shipped|in transit|delivered|tiba di tujuan)$/.test(status)) return 'proses'
  return status
}

export function readTable(csv) {
  const {data,errors}=Papa.parse(csv,{skipEmptyLines:true,delimitersToGuess:[',',';','\t']})
  if(errors.length||!data.length) throw Error('CSV tidak valid')
  // Beberapa laporan marketplace diawali keterangan toko dan periode sebelum tajuk kolom.
  const top=Math.max(0,data.slice(0,10).findIndex(row=>find(row.map(key))))
  const headers=data[top], names=headers.map(key), format=find(names)
  if(!format&&headers.length>30) throw Error('CSV tidak valid')
  const columns=names.map(name=>format?format.fields[name]:template[name])
  if(!format&&columns.some((c,i)=>!c&&!ignored.test(names[i])))
    throw Error('Kolom belum dikenali. Gunakan template dan periksa komponen omzet.')
  if(columns.filter(c=>c==='amount').length!==1||columns.filter(c=>c==='date').length!==1)
    throw Error('Konfirmasi tanggal dan bruto. Gunakan kolom tanggal dan omzet pada template.')
  let rows=data.slice(top+1).map((values,i)=>({row:top+i+2,values}))
  // Ekspor TikTok menaruh penjelasan kolom tepat di bawah tajuk.
  if(format&&rows.length&&!/\d/.test(rows[0].values[columns.indexOf('order')])) rows=rows.slice(1)
  if(!rows.length) throw Error('Berkas tidak berisi baris penjualan')
  if(rows.length>2000) throw Error('Berkas berisi lebih dari 2.000 baris. Pecah per bulan.')
  const price=columns.includes('price')&&columns.includes('qty')
  return {format:format?.name??null,columns,rows,
    amountFrom:price?'Harga Awal × Jumlah':headers[columns.indexOf('amount')].trim(),
    read({row,values}) {
      if(values.length!==headers.length) throw Error('Jumlah kolom salah pada baris '+row)
      const v={}
      columns.forEach((c,j)=>{if(c&&c!=='review'&&c!=='net') v[c]=values[j].trim()})
      const adjusted=columns.some((c,j)=>c==='review'&&values[j].trim()&&values[j].trim()!=='0')
      const {price:unit,returned,channel,...rest}=v
      const amount=price?toRupiah(unit)*toRupiah(v.qty):toRupiah(v.amount)
      const status=v.status===undefined?undefined:toStatus(v.status)
      return {...rest,date:toDate(v.date),amount,channel,
        status:adjusted?'periksa':status==='selesai'&&Number(returned)>0?'proses':status}
    }}
}
