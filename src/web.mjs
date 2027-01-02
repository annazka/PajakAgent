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
  '/ikon.svg':['web/ikon.svg','image/svg+xml'],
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

files['/index.html']=files['/']
const alamatApi=/^\/(api|sessions|reviews|reports|decisions|eligibility|identity|approvals|deliveries|documents)(\/|$)/
const aman={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
  'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}

const db=process.env.PAJAKAGENT_DB??'demo.sqlite', port=Number(process.env.PORT??3100), host=process.env.HOST??'127.0.0.1'
const berhenti=pesan=>{console.error(pesan);process.exit(1)}
let api
try {api=server(db)}
catch(err){berhenti('Penyimpanan '+db+' tidak bisa dibuka. Pastikan foldernya ada dan boleh ditulis, atau ganti PAJAKAGENT_DB. ('+err.message+')')}

const web=createServer(async(req,res)=>{
  const path=req.url.split('?')[0], file=Object.hasOwn(files,path)&&files[path], baca=req.method==='GET'||req.method==='HEAD'
  const jawab=(kode,isi)=>res.writeHead(kode,{'Content-Type':'text/html; charset=utf-8',...aman})
    .end('<!DOCTYPE html><html lang="id"><meta name="viewport" content="width=device-width"><title>PajakAgent</title><p>'+isi+' <a href="/">Buka PajakAgent</a></p></html>')
  if(alamatApi.test(path)){
    // Halaman memakai /api/..., sedangkan alamat API lama tanpa /api tetap berlaku.
    req.url=path.replace(/^\/api(?=\/|$)/,'')||'/'
    return api.emit('request',req,res)
  }
  if(!file)return jawab(404,'Halaman ini tidak ada.')
  if(!baca)return jawab(405,'Alamat ini hanya bisa dibuka.')
  try{
    const isi=await readFile(new URL('../'+file[0],import.meta.url))
    // Huruf tidak pernah berubah, jadi cukup diunduh sekali. Berkas lain selalu dicek versinya.
    res.writeHead(200,{'Content-Type':file[1],'Content-Length':isi.length,'Cache-Control':file[1]===woff?'public, max-age=604800':'no-cache',...aman})
    res.end(req.method==='HEAD'?undefined:isi)
  }catch{jawab(500,'Berkas halamannya hilang dari server.')}
})
web.on('error',err=>berhenti(err.code==='EADDRINUSE'?'Port '+port+' sedang dipakai program lain. Tutup program itu atau pakai PORT lain.':'Server tidak bisa menyala: '+err.message))
web.listen(port,host,()=>console.log('PajakAgent http://'+host+':'+web.address().port+(process.env.GEMINI_API_KEY?' dengan Gemini':' tanpa Gemini')))
// Hosting mengirim SIGTERM saat memasang versi baru. Permintaan yang sedang jalan diselesaikan dulu.
for(const sinyal of ['SIGTERM','SIGINT'])process.on(sinyal,()=>{
  web.close(()=>{api.emit('close');process.exit(0)})
  web.closeIdleConnections()
  setTimeout(()=>process.exit(0),5000).unref()
})
