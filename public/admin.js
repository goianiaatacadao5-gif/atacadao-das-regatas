'use strict';
const $=(s,r=document)=>r.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const SIZES=['P','M','G','GG','G1'];let list=[],edit=null;
async function api(url,opt={}){
  const o={...opt,headers:{'X-Requested-With':'admin',...(opt.body&&!(opt.body instanceof FormData)?{'Content-Type':'application/json'}:{}),...(opt.headers||{})}};
  if(o.body&&!(o.body instanceof FormData))o.body=JSON.stringify(o.body);
  const r=await fetch(url,o);const j=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(j.error||'Erro'),{status:r.status});return j;
}
async function boot(){
  const s=await fetch('/api/admin/session').then(r=>r.json());
  if(!s.enabled)return $('#app').innerHTML='<div class="login"><h1>Painel desativado</h1><p>Defina a variável de ambiente <b>ADMIN_PASSWORD</b> no servidor e reinicie. Veja o README.</p></div>';
  s.logged?load():loginView();
}
function loginView(msg){
  $('#app').innerHTML=`<form class="login" id="lf"><h1>Painel da loja</h1><div class="f"><label for="pw">Senha</label><input id="pw" type="password" autocomplete="current-password" required></div><p class="er" style="margin:8px 0">${esc(msg||'')}</p><button class="btn dark" style="width:100%">Entrar</button></form>`;
  $('#lf').onsubmit=async e=>{e.preventDefault();try{await api('/api/admin/login',{method:'POST',body:{password:$('#pw').value}});load()}catch(err){loginView(err.message)}};
}
async function load(){try{list=await api('/api/admin/products');view()}catch(e){loginView()}}
function view(){
  $('#app').innerHTML=`<div class="bar2"><h2>Produtos (${list.length})</h2><button class="btn s2" id="new">+ Novo produto</button><a class="btn ghost s2" href="/" target="_blank">Ver loja</a><button class="btn dark s2" id="out">Sair</button></div>
  <p class="note" style="margin-bottom:14px">Preço fixo R$ 10,00 e frete fixo R$ 30,00 (definidos no servidor). Produtos desativados somem da loja, sem serem apagados.</p>
  ${list.map(p=>`<div class="row${p.active?'':' off'}"><img src="${esc(p.images[0])}" alt=""><div><b>${esc(p.name)}</b><small>${esc(p.model)} · ${esc(p.color)} · ${p.sizes.join(', ')} · ${p.images.length} foto(s)${p.active?'':' · DESATIVADO'}</small></div><button class="btn s2 dark" data-e="${esc(p.id)}">Editar</button></div>`).join('')}`;
  $('#new').onclick=()=>open({name:'',model:'Regata Canelada',color:'',colorHex:'#cccccc',description:'',sizes:[...SIZES],images:[],active:true});
  $('#out').onclick=async()=>{await api('/api/admin/logout',{method:'POST'});loginView()};
  document.querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>open(list.find(p=>p.id===b.dataset.e)));
}
function open(p){
  edit=JSON.parse(JSON.stringify(p));const models=[...new Set(list.map(x=>x.model))];
  $('#box').innerHTML=`<h2 style="font-size:1.6rem;margin-bottom:12px">${edit.id?'Editar produto':'Novo produto'}</h2><div class="alert" id="al"></div>
  <div class="fg"><div class="f"><label>Nome do produto</label><input id="n" value="${esc(edit.name)}"></div>
  <div class="f h"><label>Modelo <small>(agrupa no catálogo)</small></label><input id="m" list="ml" value="${esc(edit.model)}"><datalist id="ml">${models.map(m=>`<option value="${esc(m)}">`).join('')}</datalist></div>
  <div class="f h"><label>Cor</label><input id="c" value="${esc(edit.color)}"></div>
  <div class="f h"><label>Cor da bolinha</label><input id="h" type="color" value="${esc(edit.colorHex)}" style="padding:4px"></div>
  <div class="f"><label>Descrição</label><textarea id="d">${esc(edit.description)}</textarea></div>
  <div class="f"><label>Tamanhos disponíveis</label><div class="chk">${SIZES.map(s=>`<label><input type="checkbox" data-s="${s}" ${edit.sizes.includes(s)?'checked':''}>${s}</label>`).join('')}</div></div>
  <div class="f"><label>Fotos <small>(a primeira é a principal)</small></label><div class="ims" id="ims"></div><input type="file" id="up" accept="image/jpeg,image/png,image/webp"><span class="note">Imagens são redimensionadas e otimizadas automaticamente.</span></div>
  <div class="f"><div class="chk"><label><input type="checkbox" id="a" ${edit.active?'checked':''}>Visível na loja</label></div></div></div>
  <div class="bar2" style="margin:18px 0 0"><button class="btn s2" id="sv">Salvar</button><button class="btn ghost s2" id="cx">Cancelar</button>${edit.id?'<button class="btn s2" id="dl" style="margin-left:auto;background:#b42318">Excluir</button>':''}</div>`;
  $('#ed').classList.add('on');ims();
  $('#cx').onclick=()=>$('#ed').classList.remove('on');
  $('#up').onchange=async e=>{const f=e.target.files[0];if(!f)return;const fd=new FormData();fd.append('foto',f);try{const r=await api('/api/admin/upload',{method:'POST',body:fd});edit.images.push(r.url);ims()}catch(err){msg(err.message)}e.target.value=''};
  $('#sv').onclick=async()=>{
    const body={name:$('#n').value,model:$('#m').value,color:$('#c').value,colorHex:$('#h').value,description:$('#d').value,active:$('#a').checked,images:edit.images,sizes:[...document.querySelectorAll('[data-s]')].filter(x=>x.checked).map(x=>x.dataset.s)};
    try{await api(edit.id?'/api/admin/products/'+edit.id:'/api/admin/products',{method:edit.id?'PUT':'POST',body});$('#ed').classList.remove('on');load()}catch(err){err.status===401?loginView():msg(err.message)}};
  if($('#dl'))$('#dl').onclick=async()=>{if(!confirm('Excluir este produto definitivamente? (Para só esconder, desmarque "Visível na loja".)'))return;try{await api('/api/admin/products/'+edit.id,{method:'DELETE'});$('#ed').classList.remove('on');load()}catch(err){msg(err.message)}};
}
function msg(t){const a=$('#al');a.textContent=t;a.classList.add('on')}
function ims(){const w=$('#ims');w.innerHTML=edit.images.map((u,i)=>`<div><img src="${esc(u)}" alt=""><button type="button" data-i="${i}" aria-label="Remover foto">×</button></div>`).join('');
  w.querySelectorAll('button').forEach(b=>b.onclick=()=>{edit.images.splice(+b.dataset.i,1);ims()})}
boot();
