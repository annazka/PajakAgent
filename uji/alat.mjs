// Dipakai bersama oleh semua uji: menyalakan API di memori dan memanggilnya seperti halaman web.
import assert from 'node:assert/strict'
import {after} from 'node:test'
import {readFileSync} from 'node:fs'
import {server} from '../src/server.mjs'

export const demo=file=>readFileSync(new URL('../data-demo/'+file,import.meta.url))
export const isi=file=>file.endsWith('.xlsx')?{xlsx:demo(file).toString('base64')}:{csv:demo(file).toString()}
export const PESANAN='No. Pesanan,Tanggal,Produk,Variasi,Jumlah,Status,Omzet\n', KASIR='no_struk,tanggal,barang,variasi,qty,total\n'

// Uji yang gagal di tengah tidak sempat menutup servernya. Tanpa ini prosesnya menunggu selamanya.
const terbuka=new Set()
after(()=>Promise.all([...terbuka].map(tutup=>tutup())))

export async function buka(path=':memory:',choose=null){
  const api=server(path,choose)
  await new Promise(r=>api.listen(0,'127.0.0.1',r))
  const alamat='http://127.0.0.1:'+api.address().port
  let token
  const minta=async(method,route,body,kunci=token)=>{
    const res=await fetch(alamat+route,{method,headers:{...(kunci&&{Authorization:'Bearer '+kunci})},
      body:body===undefined?undefined:typeof body==='string'?body:JSON.stringify(body)})
    const pdf=res.headers.get('content-type')==='application/pdf'
    return {kode:res.status,isi:pdf?Buffer.from(await res.arrayBuffer()):await res.json()}
  }
  token=(await minta('POST','/sessions')).isi.token
  const tutup=()=>new Promise(r=>{terbuka.delete(tutup);api.closeAllConnections();api.close(r)})
  terbuka.add(tutup)
  const x={minta,token,tutup,pakai:t=>token=t,
    async mulai(seller,riwayat,channels=[['Shopee','market'],['Tokopedia','market'],['Toko Fisik','cashier']],lain){
      const {kode,isi}=await minta('POST','/reviews',{seller,year:2026,profile:'individual',eligibility:'confirmed',
        channels:channels.map(([name,type])=>({name,type})),history:Object.fromEntries(channels.filter(c=>c[1]==='market').map(c=>[c[0],riwayat])),...lain})
      assert.equal(kode,201,isi.error);x.s=isi
    },
    async coba(route,body,method='POST'){return minta(method,route,{id:x.s.id,version:x.s.version,...body})},
    async kirim(route,body,method){const {kode,isi}=await x.coba(route,body,method);assert.equal(kode,200,isi.error);return x.s=isi},
    // Nama berkas di data-demo, atau langsung isi CSV-nya.
    unggah:(channel,file,lain={})=>x.kirim('/reports',{report:{channel,start:'2026-01-01',end:'2026-11-20',daily:false,
      ...(file.includes('\n')?{file:'uji.csv',csv:file}:{file:file.split('/').pop(),...isi(file)}),...lain}}),
    cek:()=>x.kirim('/decisions',{kind:'mapping',confirm:true}),
    jawab:choices=>x.kirim('/decisions',{kind:'correction',choices}),
    semua:choice=>x.jawab(x.s.findings.filter(f=>!f.choice&&f.label!=='weak').map(f=>({id:f.id,choice}))),
    rentang:()=>[x.s.turnover.lower,x.s.turnover.upper]}
  return x
}
export const kuat=s=>s.findings.filter(e=>e.label==='strong'), lemah=s=>s.findings.filter(e=>e.label==='weak')
export const rina=async x=>{
  await x.mulai('Rina Demo','none')
  await x.unggah('Shopee','rina/shopee_rina_2026.xlsx');await x.unggah('Tokopedia','rina/tokopedia_rina_2026.csv')
  await x.unggah('Toko Fisik','rina/kasir_rina_2026.csv');await x.cek()
}
