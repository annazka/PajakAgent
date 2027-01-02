import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import Papa from 'papaparse'
import {excelToCsv} from '../src/excel.mjs'

const base64=file=>readFileSync(new URL('../data-demo/'+file,import.meta.url)).toString('base64')

test('rekap Excel Bima sama dengan versi CSV',async()=>{
  const excel=Papa.parse(await excelToCsv(base64('bima/toko_fisik_bima_2026.xlsx')),{header:true}).data
  const csv=Papa.parse(readFileSync(new URL('../data-demo/siap-impor/bima_toko_fisik.csv',import.meta.url),'utf8'),{header:true,skipEmptyLines:true}).data
  assert.deepEqual(excel.map(r=>[r.tanggal,r.omzet]),csv.map(r=>[r.tanggal,r.omzet]))
})

test('berkas selain .xlsx ditolak dengan pesan jelas',async()=>{
  const csv=Buffer.from('tanggal,omzet\n2026-11-14,1').toString('base64')
  await assert.rejects(excelToCsv(csv),/berformat \.xlsx/)
  await assert.rejects(excelToCsv(123),/berformat \.xlsx/)
  await assert.rejects(excelToCsv(Buffer.from('PKrusak').toString('base64')),/tidak bisa dibaca/)
})
