import {readSheet} from 'read-excel-file/node'
import Papa from 'papaparse'

// Tanggal dari Excel dibaca sebagai tengah malam UTC, jadi ambil bagian tanggalnya saja.
const cell=value=>value instanceof Date?value.toISOString().slice(0,10):String(value??'').trim()

// Mengubah lembar pertama menjadi CSV supaya aturan pemeriksaannya sama dengan unggahan CSV.
export async function excelToCsv(base64) {
  const file=Buffer.from(typeof base64==='string'?base64:'','base64')
  // Berkas .xlsx selalu diawali PK. Berkas .xls lama dan CSV tidak.
  if(file.toString('latin1',0,2)!=='PK') throw Error('Berkas harus berformat .xlsx')
  let rows
  try {rows=await readSheet(file)}
  catch {throw Error('Excel tidak bisa dibaca. Simpan ulang sebagai .xlsx lalu coba lagi.')}
  return Papa.unparse(rows.map(row=>row.map(cell)),{newline:'\n'})
}
