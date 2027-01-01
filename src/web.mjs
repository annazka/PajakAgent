import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {server} from './server.mjs'

const woff='font/woff2', css='text/css; charset=utf-8', js='text/javascript; charset=utf-8', csv='text/csv; charset=utf-8', biner='application/octet-stream'
// Hanya berkas di daftar ini yang bisa dibuka dari browser.
const files={
  '/':['web/index.html','text/html; charset=utf-8'],
  '/gaya.css':['web/gaya.css',css],
  '/halaman.js':['web/halaman.js',js],
  '/data.js':['web/data.js',js],
  '/grafik.js':['web/grafik.js',js],
  '/hiasan.svg':['web/hiasan.svg','image/svg+xml'],
  '/huruf/playfair-display.woff2':['web/huruf/playfair-display.woff2',woff],
  '/huruf/source-sans-3.woff2':['web/huruf/source-sans-3.woff2',woff],
  '/contoh/shopee_bima_2026.xlsx':['data-demo/bima/shopee_bima_2026.xlsx',biner],
  '/contoh/tokopedia_bima_2026.csv':['data-demo/bima/tokopedia_bima_2026.csv',csv],
  '/contoh/toko_fisik_bima_2026.xlsx':['data-demo/bima/toko_fisik_bima_2026.xlsx',biner],
  '/contoh/shopee_rina_2026.xlsx':['data-demo/rina/shopee_rina_2026.xlsx',biner],
  '/contoh/tokopedia_rina_2026.csv':['data-demo/rina/tokopedia_rina_2026.csv',csv],
  '/contoh/kasir_rina_2026.csv':['data-demo/rina/kasir_rina_2026.csv',csv],
  '/contoh/template_rekap_harian.xlsx':['data-demo/template_rekap_harian.xlsx',biner]
}

const api=server(process.env.PAJAKAGENT_DB??'demo.sqlite')
const port=Number(process.env.PORT??3100), host=process.env.HOST??'127.0.0.1'

createServer(async(req,res)=>{
  const file=req.method==='GET'&&Object.hasOwn(files,req.url)&&files[req.url]
  if(!file){
    // Halaman memakai /api/..., sedangkan alamat API lama tanpa /api tetap berlaku.
    if(req.url.startsWith('/api/'))req.url=req.url.slice(4)
    return api.emit('request',req,res)
  }
  try{
    const isi=await readFile(new URL('../'+file[0],import.meta.url))
    res.writeHead(200,{'Content-Type':file[1],'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
      'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"})
    res.end(isi)
  }catch{
    res.writeHead(500,{'Content-Type':'text/plain; charset=utf-8'})
    res.end('Berkas halaman tidak ada')
  }
}).listen(port,host,()=>console.log('PajakAgent http://'+host+':'+port+(process.env.GEMINI_API_KEY?' dengan Gemini':' tanpa Gemini')))
