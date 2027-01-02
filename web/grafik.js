import {BATAS,rupiah,juta,panjang,pendek,namaBulan} from './data.js'

const NS='http://www.w3.org/2000/svg'
export function svg(tag,atribut={},...isi){
  const el=document.createElementNS(NS,tag)
  for(const [k,v] of Object.entries(atribut)) el.setAttribute(k,v)
  el.append(...isi)
  return el
}

// Garis kecil di kartu ringkasan. Hanya bentuk, angkanya ada di kartu.
export function garisKecil(titik,l=52,t=26){
  const maks=Math.max(...titik), langkah=l/(titik.length-1)
  return svg('svg',{class:'garis-kecil',viewBox:`0 0 ${l} ${t}`,width:l,height:t,'aria-hidden':'true'},
    svg('path',{d:titik.map((v,i)=>(i?'L':'M')+(i*langkah).toFixed(1)+' '+(t-2-(maks?v/maks:0)*(t-4)).toFixed(1)).join('')}))
}

// Omzet yang terus bertambah sepanjang tahun, dibandingkan dengan batas Rp500 juta.
export function grafikBatas(wadah,{harian,tahun,sampai,lewat}){
  const awal=Date.UTC(tahun,0,1), panjangTahun=(Date.UTC(tahun+1,0,1)-awal)
  const atas=harian.at(-1)?.upper??0
  const maks=Math.max(600e6,Math.ceil(atas/1e8)*1e8+(atas%1e8>8e7?1e8:0)), langkahY=maks>1e9?maks/5:1e8
  const tooltip=document.createElement('div')
  tooltip.className='tooltip'
  tooltip.hidden=true
  let L=0
  function gambar(){
    const lebar=Math.floor(wadah.clientWidth)
    if(!lebar||lebar===L) return
    L=lebar
    const sempit=lebar<520, tinggi=sempit?240:320, kiri=sempit?34:44, kanan=12, puncak=26, bawah=28
    const x=d=>kiri+(Date.parse(d)-awal)/panjangTahun*(lebar-kiri-kanan), y=v=>puncak+(1-v/maks)*(tinggi-puncak-bawah)
    const g=svg('svg',{viewBox:`0 0 ${lebar} ${tinggi}`,width:lebar,height:tinggi,role:'img','aria-label':
      `Grafik omzet terkumpul ${tahun}. Per ${panjang(sampai)} tercatat ${rupiah(harian.at(-1)?.lower??0)}${lewat?', lewat batas pada '+panjang(lewat):''}. Rinciannya ada di tabel bulanan.`})
    for(let v=0;v<=maks;v+=langkahY) if(v!==BATAS) g.append(svg('line',{class:v?'kisi':'dasar',x1:kiri,x2:lebar-kanan,y1:y(v),y2:y(v)}),
      svg('text',{class:'sumbu',x:kiri-8,y:y(v)+4,'text-anchor':'end'},juta(v)))
    for(let b=0;b<12;b+=sempit?2:1) g.append(svg('text',{class:'sumbu',x:x(new Date(Date.UTC(tahun,b,1)).toISOString().slice(0,10)),y:tinggi-8},namaBulan(tahun,b,'short')))
    const tangga=k=>{let d=`M${x(tahun+'-01-01')} ${y(0)}`;for(const h of harian)d+=`H${x(h.date).toFixed(1)}V${y(h[k]).toFixed(1)}`;return d+`H${x(sampai).toFixed(1)}`}
    const balik=()=>{let d='',v=harian.at(-1).lower;for(const h of [...harian].reverse()){d+=`V${y(h.lower).toFixed(1)}H${x(h.date).toFixed(1)}`}return d+`V${y(0)}z`}
    g.append(svg('path',{class:'luas',d:tangga('lower')+`V${y(0)}z`}))
    if(harian.some(h=>h.upper!==h.lower)) g.append(svg('path',{class:'ragu',d:tangga('upper')+balik()}))
    g.append(svg('path',{class:'garis-omzet',d:tangga('lower')}))
    g.append(svg('line',{class:'garis-batas',x1:kiri,x2:lebar-kanan,y1:y(BATAS),y2:y(BATAS)}),
      svg('text',{class:'teks-batas',x:kiri+4,y:y(BATAS)-8},'Batas Rp500 juta'),
      svg('text',{class:'sumbu',x:kiri-8,y:y(BATAS)+4,'text-anchor':'end'},'500'))
    if(lewat){
      const h=harian.find(h=>h.date===lewat)
      g.append(svg('line',{class:'jatuh',x1:x(lewat),x2:x(lewat),y1:y(h.lower),y2:y(0)}),
        svg('circle',{class:'titik-lewat',cx:x(lewat),cy:y(h.lower),r:5}),
        svg('text',{class:'teks-lewat',x:x(lewat)-10,y:y(0)-10,'text-anchor':'end'},'Lewat '+pendek(lewat)))
    }
    const garisTunjuk=svg('line',{class:'tunjuk',y1:puncak,y2:y(0),visibility:'hidden'})
    g.append(garisTunjuk)
    const tunjuk=e=>{
      const kotak=g.getBoundingClientRect(), px=(e.clientX-kotak.left)*lebar/kotak.width
      const hari=new Date(Math.max(awal,Math.min(Date.parse(sampai),awal+(px-kiri)/(lebar-kiri-kanan)*panjangTahun))).toISOString().slice(0,10)
      const h=harian.findLast(h=>h.date<=hari)??{lower:0,upper:0}
      garisTunjuk.setAttribute('x1',x(hari));garisTunjuk.setAttribute('x2',x(hari));garisTunjuk.setAttribute('visibility','visible')
      const angka=document.createElement('b')
      angka.textContent=h.lower===h.upper?rupiah(h.lower):rupiah(h.lower)+' sampai '+rupiah(h.upper)
      tooltip.replaceChildren(panjang(hari),angka)
      tooltip.hidden=false
      tooltip.style.left=Math.max(0,Math.min(lebar-tooltip.offsetWidth,x(hari)-tooltip.offsetWidth/2))+'px'
    }
    g.addEventListener('pointermove',tunjuk)
    g.addEventListener('pointerdown',tunjuk)
    g.addEventListener('pointerleave',()=>{tooltip.hidden=true;garisTunjuk.setAttribute('visibility','hidden')})
    wadah.replaceChildren(g,tooltip)
  }
  new ResizeObserver(gambar).observe(wadah)
}
