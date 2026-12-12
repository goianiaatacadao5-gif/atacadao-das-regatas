'use strict';
document.documentElement.classList.add('js');
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>'R$ '+Number(n).toFixed(2).replace('.',',').replace(/\B(?=(\d{3})+(?!\d))/g,'.');
const WA_PATH='M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z';
const WA_SVG=`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${WA_PATH}"/></svg>`;
const thumb=u=>u.replace(/\.webp$/,'-t.webp');

let CFG={unitPrice:10,shipping:30,minPieces:10,whatsapp:'5562991475492',whatsappDisplay:'(62) 99147-5492',sizes:['P','M','G','GG','G1']};
let PRODUCTS=[];const PMAP={};
async function loadData(){
  const [c,p]=await Promise.all([fetch('/api/config').then(r=>r.json()),fetch('/api/products').then(r=>r.json())]);
  CFG=c;PRODUCTS=p;p.forEach(x=>PMAP[x.id]=x);
}

/* carrinho (só guarda id, tamanho e quantidade; valores são recalculados e validados no servidor) */
const Cart={
  key:'adr_cart_v1',items:[],subs:[],
  init(){try{this.items=JSON.parse(localStorage.getItem(this.key)||'[]').filter(i=>i&&i.id&&i.size&&Number.isInteger(i.qty)&&i.qty>0)}catch(e){this.items=[]}},
  prune(){this.items=this.items.filter(i=>PMAP[i.id]&&PMAP[i.id].sizes.includes(i.size));this.persist()},
  persist(){try{localStorage.setItem(this.key,JSON.stringify(this.items))}catch(e){}this.subs.forEach(f=>f())},
  add(id,size,q){const l=this.items.find(i=>i.id===id&&i.size===size);if(l)l.qty=Math.min(1000,l.qty+q);else this.items.push({id,size,qty:Math.min(1000,q)});this.persist()},
  set(id,size,q){const l=this.items.find(i=>i.id===id&&i.size===size);if(!l)return;l.qty=Math.max(1,Math.min(1000,q));this.persist()},
  remove(id,size){this.items=this.items.filter(i=>!(i.id===id&&i.size===size));this.persist()},
  clear(){this.items=[];this.persist()},
  pieces(){return this.items.reduce((a,i)=>a+i.qty,0)},
  subtotal(){return this.pieces()*CFG.unitPrice},
  total(){return this.subtotal()+CFG.shipping},
  missing(){return Math.max(0,CFG.minPieces-this.pieces())}
};
function lineHTML(i,editable){
  const p=PMAP[i.id];if(!p)return'';
  return`<div class="ln"><img src="${esc(thumb(p.images[0]))}" alt="${esc(p.name)}" loading="lazy" width="64" height="86"><div>
  <h4>${esc(p.model)}</h4><div class="meta">Cor: ${esc(p.color)} · Tamanho: ${esc(i.size)}${editable?'':` · ${i.qty} un.`}</div>
  ${editable?`<div class="lr"><div class="qty" role="group" aria-label="Quantidade"><button data-act="dec" data-id="${esc(i.id)}" data-size="${esc(i.size)}" aria-label="Diminuir">−</button><output>${i.qty}</output><button data-act="inc" data-id="${esc(i.id)}" data-size="${esc(i.size)}" aria-label="Aumentar">+</button></div><span class="sub">${fmt(i.qty*CFG.unitPrice)}</span></div>
  <button class="rm" data-act="rm" data-id="${esc(i.id)}" data-size="${esc(i.size)}">Remover</button>`:`<div class="lr"><span>${fmt(CFG.unitPrice)} × ${i.qty}</span><span class="sub">${fmt(i.qty*CFG.unitPrice)}</span></div>`}</div></div>`;
}
function lineActions(root){
  root.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;const{id,size,act}=b.dataset;const l=Cart.items.find(i=>i.id===id&&i.size===size);if(!l)return;
    if(act==='inc')Cart.set(id,size,l.qty+1);else if(act==='dec'){l.qty>1?Cart.set(id,size,l.qty-1):Cart.remove(id,size)}else if(act==='rm')Cart.remove(id,size)});
}
function toast(msg){let t=$('.toast');if(!t){t=document.createElement('div');t.className='toast';t.setAttribute('role','status');document.body.append(t)}t.textContent=msg;t.classList.add('on');clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('on'),2600)}
Cart.init();
