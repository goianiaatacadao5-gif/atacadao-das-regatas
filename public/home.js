'use strict';
const HERO=[['regata-01','Regata Canelada Turquesa'],['manga-02','Manguinha Canelada Pink'],['regata-09','Regata Canelada Azul Royal'],['manga-10','Manguinha Canelada Coral'],['regata-02','Regata Canelada Pink'],['manga-14','Manguinha Canelada Lilás']];
let FILTER='Todos',QUERY='',cur=null;

function initHero(){
  const st=$('#stage');
  st.innerHTML=HERO.map(([s,n],i)=>`<div class="slide${i?'':' on'}"><img src="/img/p/${s}.webp" alt="${esc(n)}" width="900" height="1200" ${i?'loading="lazy"':'fetchpriority="high"'}></div>`).join('')+
   `<div class="cap" id="cap"><span>Atacadão das Regatas</span>${esc(HERO[0][1])}</div><div class="dots">${HERO.map((_,i)=>`<button class="${i?'':'on'}" aria-label="Foto ${i+1}"></button>`).join('')}</div>`;
  const sl=$$('.slide',st),dots=$$('.dots button',st);let i=0,t;
  const go=n=>{sl[i].classList.remove('on');dots[i].classList.remove('on');i=(n+sl.length)%sl.length;sl[i].classList.add('on');dots[i].classList.add('on');$('#cap').innerHTML=`<span>Atacadão das Regatas</span>${esc(HERO[i][1])}`};
  const start=()=>{clearInterval(t);if(!matchMedia('(prefers-reduced-motion:reduce)').matches)t=setInterval(()=>go(i+1),4800)};
  dots.forEach((d,n)=>d.onclick=()=>{go(n);start()});
  document.addEventListener('visibilitychange',()=>document.hidden?clearInterval(t):start());start();
}

function models(){const m=[...new Set(PRODUCTS.map(p=>p.model))];return m}
function renderTabs(){
  const all=['Todos',...models()];
  $('#tabs').innerHTML=all.map(m=>`<button class="tab" aria-pressed="${m===FILTER}" data-m="${esc(m)}">${esc(m)}<em>${m==='Todos'?PRODUCTS.length:PRODUCTS.filter(p=>p.model===m).length}</em></button>`).join('');
}
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function renderGrid(){
  const stem=w=>w.length>3?w.replace(/(os|as|o|a|s)$/,''):w; /* "preta" acha "Preto", "listradas" acha "Listrada" */
  const qs=norm(QUERY).split(/\s+/).filter(Boolean).map(stem);
  const list=PRODUCTS.filter(p=>(FILTER==='Todos'||p.model===FILTER)&&qs.every(w=>norm(p.name+' '+p.color+' '+p.model).includes(w)));
  $('#grid').innerHTML=list.map((p,i)=>`<button class="card rv" data-id="${esc(p.id)}" aria-label="${esc(p.name)} — escolher tamanhos">
   <div class="ph"><img src="${esc(thumb(p.images[0]))}" alt="${esc(p.name)}" loading="lazy" width="480" height="640"><span class="tag">${esc(p.model)}</span></div>
   <div class="bd"><h3>${esc(p.name)}</h3><div class="col"><i class="dot" style="background:${esc(p.colorHex)}"></i>${esc(p.color)}</div>
   <div class="price">${fmt(CFG.unitPrice)} <small>/ un.</small></div><span class="btn sm">Comprar</span></div></button>`).join('');
  $('#empty').hidden=list.length>0;reveal();
}
let io;function reveal(){
  if(!('IntersectionObserver' in window)){$$('.rv').forEach(e=>e.classList.add('in'));return}
  io=io||new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{rootMargin:'0px 0px -6% 0px'});
  $$('.rv:not(.in)').forEach(e=>io.observe(e));
}

/* modal do produto */
const sel={};
function openModal(id){
  const p=PMAP[id];if(!p)return;cur=p;if(!sel[id])sel[id]={};
  const same=PRODUCTS.filter(x=>x.model===p.model);
  const m=$('#modal');
  m.innerHTML=`<div class="mbox"><button class="x" data-close aria-label="Fechar">×</button>
  <div class="gal"><div class="main"><img id="mimg" src="${esc(p.images[0])}" alt="${esc(p.name)}" width="900" height="1200"></div>
   ${p.images.length>1?`<div class="thumbs">${p.images.map((u,i)=>`<button class="${i?'':'on'}" data-img="${esc(u)}" aria-label="Foto ${i+1}"><img src="${esc(thumb(u))}" alt=""></button>`).join('')}</div>`:''}</div>
  <div class="mi"><div><h3>${esc(p.name)}</h3><div class="price" style="margin-top:6px">${fmt(CFG.unitPrice)} <small>/ unidade</small></div></div>
   ${p.description?`<p class="d">${esc(p.description)}</p>`:''}
   <div><h5>Cor: <b>${esc(p.color)}</b></h5><div class="sw">${same.map(x=>`<button style="background:${esc(x.colorHex)}" aria-pressed="${x.id===p.id}" data-sw="${esc(x.id)}" aria-label="${esc(x.color)}" title="${esc(x.color)}"></button>`).join('')}</div></div>
   <div><h5>Tamanhos e quantidades</h5><div class="szs">${p.sizes.map(s=>{const q=sel[id][s]||0;return`<div class="sz${q?' has':''}" data-s="${esc(s)}"><span>${esc(s)}</span><div class="qty"><button data-d="-1" aria-label="Diminuir ${esc(s)}">−</button><output>${q}</output><button data-d="1" aria-label="Aumentar ${esc(s)}">+</button></div></div>`}).join('')}</div></div>
   <div class="foot"><div class="tot"><span id="mp"></span><span id="mt"></span></div><button class="btn" id="addBtn">Adicionar ao carrinho</button></div></div></div>`;
  modalTotals();m.classList.add('on');ov(true);$('#addBtn').focus({preventScroll:true});
}
function modalTotals(){const n=Object.values(sel[cur.id]).reduce((a,b)=>a+b,0);$('#mp').textContent=n?`${n} peça${n>1?'s':''} selecionada${n>1?'s':''}`:'Escolha ao menos 1 tamanho';$('#mt').textContent=fmt(n*CFG.unitPrice);$('#addBtn').disabled=!n;$('#addBtn').classList.toggle('off',!n)}
$('#modal').addEventListener('click',e=>{
  if(e.target.id==='modal'||e.target.closest('[data-close]'))return closeAll();
  const sw=e.target.closest('[data-sw]');if(sw)return openModal(sw.dataset.sw);
  const im=e.target.closest('[data-img]');if(im){$('#mimg').src=im.dataset.img;$$('.thumbs button').forEach(b=>b.classList.toggle('on',b===im));return}
  const d=e.target.closest('[data-d]');if(d){const row=d.closest('.sz'),s=row.dataset.s,q=Math.max(0,Math.min(500,(sel[cur.id][s]||0)+Number(d.dataset.d)));sel[cur.id][s]=q;row.querySelector('output').textContent=q;row.classList.toggle('has',q>0);return modalTotals()}
  if(e.target.id==='addBtn'){let n=0;for(const[s,q]of Object.entries(sel[cur.id]))if(q>0){Cart.add(cur.id,s,q);n+=q}
    if(!n)return;sel[cur.id]={};closeAll();toast(`${n} peça${n>1?'s':''} no carrinho`);const b=$('#openCart');b.classList.remove('bump');void b.offsetWidth;b.classList.add('bump')}
});

/* gaveta do carrinho */
function ov(on){$('#ov').classList.toggle('on',on);document.body.style.overflow=on?'hidden':''}
function openCart(){renderCart();$('#drawer').classList.add('on');$('#drawer').setAttribute('aria-hidden','false');ov(true)}
function closeAll(){$('#drawer').classList.remove('on');$('#drawer').setAttribute('aria-hidden','true');$('#modal').classList.remove('on');ov(false)}
function progress(){
  const n=Cart.pieces(),pct=Math.min(100,n/CFG.minPieces*100),ok=n>=CFG.minPieces;
  const msg=ok?`Pedido liberado! ${n} peças no carrinho.`:(n?`${n} de ${CFG.minPieces} peças. Faltam ${CFG.minPieces-n}. ESCOLHA MAIS REGATAS PARA LIBERAR SUA COMPRA!`:'ESCOLHA MAIS REGATAS PARA LIBERAR SUA COMPRA! Mínimo de '+CFG.minPieces+' peças.');
  return{n,pct,ok,msg};
}
function renderCart(){
  const{n,pct,ok,msg}=progress();
  $('#pmsg').textContent=msg;$('#pmsg').className=ok?'ok':'';$('#pbar').classList.toggle('ok',ok);$('#pbar i').style.width=pct+'%';
  $('#dl').innerHTML=Cart.items.length?Cart.items.map(i=>lineHTML(i,true)).join(''):'<p class="mt">Seu carrinho está vazio.<br>Escolha suas regatas no catálogo.</p>';
  $('#sp').textContent=n;$('#su').textContent=fmt(CFG.unitPrice);$('#ss').textContent=fmt(Cart.subtotal());$('#sf').textContent=fmt(CFG.shipping);$('#st').textContent=fmt(n?Cart.total():0);
  const go=$('#goCk');go.classList.toggle('off',!ok);go.setAttribute('aria-disabled',!ok);go.href=ok?'/checkout':'#';go.onclick=e=>{if(!ok){e.preventDefault();toast(`Faltam ${CFG.minPieces-n} peças para liberar o pedido`)}};
  go.textContent=ok?'Finalizar pedido':`Faltam ${CFG.minPieces-n} peças`;
  $('#cnt').textContent=n;
  const cb=$('#cartbar');cb.classList.toggle('show',n>0);$('#cbt').textContent=ok?`${n} peças · ${fmt(Cart.total())}`:`${n}/${CFG.minPieces} peças`;$('#cbb').classList.toggle('ok',ok);$('#cbb i').style.width=pct+'%';
}

(async function(){
  initHero();
  try{await loadData()}catch(e){$('#grid').innerHTML='<p class="empty">Não foi possível carregar o catálogo. Atualize a página.</p>';return}
  Cart.prune();Cart.subs.push(renderCart);renderTabs();renderGrid();renderCart();lineActions($('#dl'));
  $('#tabs').onclick=e=>{const b=e.target.closest('.tab');if(!b)return;FILTER=b.dataset.m;renderTabs();renderGrid()};
  $('#q').oninput=e=>{QUERY=e.target.value;renderGrid();if(QUERY)$('#catalogo').scrollIntoView({behavior:'smooth'})};
  $('#grid').onclick=e=>{const c=e.target.closest('.card');if(c)openModal(c.dataset.id)};
  $('#openCart').onclick=openCart;$('#cartbar').onclick=openCart;$('#ov').onclick=closeAll;
  $$('[data-close]',$('#drawer')).forEach(b=>b.onclick=closeAll);
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeAll()});
})();
