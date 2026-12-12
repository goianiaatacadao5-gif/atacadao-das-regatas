'use strict';
const UFS=['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];
const FIELDS=['nome','whatsapp','cep','estado','cidade','bairro','rua','numero','complemento','referencia'];
const KEY='adr_cust_v1';
const form=$('#form');
function setErr(name,msg){const f=form.elements[name].closest('.f');f.classList.toggle('bad',!!msg);f.querySelector('.er').textContent=msg||''}
function render(){
  const n=Cart.pieces(),ok=n>=CFG.minPieces;
  $('#empty').hidden=n>0;$('#sum').hidden=!n;$('#send').hidden=!n;
  $('#lines').innerHTML=Cart.items.map(i=>lineHTML(i,true)).join('');
  $('#sp').textContent=n+' peças';$('#su').textContent=fmt(CFG.unitPrice);$('#ss').textContent=fmt(Cart.subtotal());$('#sf').textContent=fmt(CFG.shipping);$('#st').textContent=fmt(Cart.total());
  const m=$('#min');m.classList.toggle('on',n>0&&!ok);m.textContent=`ESCOLHA MAIS REGATAS PARA LIBERAR SUA COMPRA! Faltam ${CFG.minPieces-n} peças (mínimo ${CFG.minPieces}).`;
  $('#send').disabled=!ok;$('#send').classList.toggle('off',!ok);
}
const maskPhone=v=>{v=v.replace(/\D/g,'').slice(0,11);return v.length>6?`(${v.slice(0,2)}) ${v.slice(2,v.length>10?7:6)}-${v.slice(v.length>10?7:6)}`:v.length>2?`(${v.slice(0,2)}) ${v.slice(2)}`:v}
const maskCep=v=>{v=v.replace(/\D/g,'').slice(0,8);return v.length>5?v.slice(0,5)+'-'+v.slice(5):v}
async function viaCep(){
  const c=form.cep.value.replace(/\D/g,'');if(c.length!==8)return;
  try{const r=await fetch(`https://viacep.com.br/ws/${c}/json/`);const d=await r.json();if(d.erro)return setErr('cep','CEP não encontrado. Preencha o endereço manualmente.');
    setErr('cep','');if(d.uf)form.estado.value=d.uf;if(d.localidade)form.cidade.value=d.localidade;if(d.bairro)form.bairro.value=d.bairro;if(d.logradouro)form.rua.value=d.logradouro;
    (form.rua.value?form.numero:form.rua).focus()}catch(e){/* sem internet para o ViaCEP: preenche manualmente */}
}
function showDone(url,message){
  const d=$('#done');d.classList.add('on');
  d.innerHTML=`<h3>Quase lá! Falta enviar no WhatsApp</h3><p>Abrimos o WhatsApp da loja com o pedido pronto. <b>Seu pedido só chega até nós depois que você tocar em enviar.</b></p>
  <a class="btn wa" href="${esc(url)}" target="_blank" rel="noopener">Abrir WhatsApp de novo</a>
  <button type="button" class="btn ghost sm" id="copy">Copiar mensagem</button>
  <p style="margin-top:12px"><button type="button" class="rm" id="newOrder">Já enviei — limpar carrinho</button></p>`;
  $('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(message);toast('Mensagem copiada')}catch(e){toast('Não foi possível copiar')}};
  $('#newOrder').onclick=()=>{Cart.clear();location.href='/'};
  d.scrollIntoView({behavior:'smooth',block:'center'});
}
form.addEventListener('submit',async e=>{
  e.preventDefault();const al=$('#alert');al.classList.remove('on');FIELDS.forEach(f=>setErr(f,''));
  if(Cart.pieces()<CFG.minPieces){al.textContent=`Faltam ${CFG.minPieces-Cart.pieces()} peças para liberar o pedido.`;al.classList.add('on');return}
  const customer=Object.fromEntries(FIELDS.map(f=>[f,form.elements[f].value]));
  const btn=$('#send'),old=btn.textContent;btn.disabled=true;btn.textContent='Gerando pedido…';
  try{
    const r=await fetch('/api/checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({customer,items:Cart.items})});
    const j=await r.json();
    if(!r.ok){al.textContent=j.error||'Não foi possível gerar o pedido.';al.classList.add('on');
      if(j.fields){let first;for(const[k,v]of Object.entries(j.fields)){setErr(k,v);first=first||k}if(first)form.elements[first].focus()}else al.scrollIntoView({block:'center'});
      return}
    try{localStorage.setItem(KEY,JSON.stringify(customer))}catch(e){}
    showDone(j.url,j.message);location.href=j.url;
  }catch(err){al.textContent='Sem conexão com a loja. Verifique a internet e tente de novo.';al.classList.add('on')}
  finally{btn.disabled=Cart.pieces()<CFG.minPieces;btn.textContent=old}
});
(async function(){
  $('#estado').insertAdjacentHTML('beforeend',UFS.map(u=>`<option>${u}</option>`).join(''));
  try{await loadData()}catch(e){}
  Cart.prune();Cart.subs.push(render);lineActions($('#lines'));render();
  try{const s=JSON.parse(localStorage.getItem(KEY)||'{}');FIELDS.forEach(f=>{if(s[f])form.elements[f].value=s[f]})}catch(e){}
  form.whatsapp.addEventListener('input',e=>e.target.value=maskPhone(e.target.value));
  form.cep.addEventListener('input',e=>{e.target.value=maskCep(e.target.value);if(e.target.value.length===9)viaCep()});
  FIELDS.forEach(f=>form.elements[f].addEventListener('input',()=>setErr(f,'')));
})();
