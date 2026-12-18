'use strict';
const modern=()=>document.documentElement.dataset.theme!=='classic';
const $ui=(s,root=document)=>root.querySelector(s);
const svgUI=path=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';
const glyphs={person:'M16 21H3v-2a6.5 6.5 0 0 1 13 0v2 M13 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0 M17 10l2 2 4-5',clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 6v6l4 2',close:'M6 6l12 12M6 18L18 6',meal:'M3 10a9 6 0 0 1 18 0H3ZM3 14h18M4 17h16q0 4-4 4H8q-4 0-4-4Z',back:'M20 12H4l7-7M4 12l7 7'};
const legacyNav=navigation,legacyShow=show,legacyDetail=detail;
const mgmt=['Resumo','Produtos','Equipe'];
const allSections={'Buscar convite':'Buscar','Vender convites':'Vender','Pedidos':'Pedidos','Caixa':'Caixa'};
let boardTab='active';
function mealAllowed(){return ['admin','alimentos','entrada','caixa'].includes(role)}
navigation=function(){
 legacyNav();
 const identity=escapeHtml($ui('#identity').textContent);
 const out='<button class="sign-out" type="button">Sair</button>';
 $ui('header').insertAdjacentHTML('beforeend','<button class="rev sign-out mobile-out" type="button">Sair</button>');
 const available=[...document.querySelectorAll('[data-page]')].map(b=>b.dataset.page);
 const link=(name,mini)=>'<button data-go="'+name+'">'+svgUI(navPaths[name])+'<span>'+(mini||name)+'</span></button>';
 const ops=Object.keys(allSections).filter(x=>available.includes(x));
 const manage=mgmt.map(n=>link(n)).join('');
 const frame=document.createElement('div');frame.className='rev shell';
 frame.innerHTML='<nav class="rail" aria-label="Navegação">'+ops.map(n=>link(n)).join('')+(role==='admin'?'<small>Gestão do evento</small>'+manage:'')+'<div class="rail-id"><div>'+identity+'<small>'+profiles[role]+'</small></div>'+out+'</div></nav>'+
 '<nav class="dock" aria-label="Navegação móvel">'+ops.map(n=>link(n,allSections[n])).join('')+(role==='admin'?link('Resumo','Gestão'):'')+'</nav>';
 document.body.append(frame);
 $ui('#desk').insertAdjacentHTML('beforebegin','<div class="rev subnav">'+manage+'</div><div class="rev page-head"></div>');
 if(uiBound)return;uiBound=true;
 document.addEventListener('click',e=>{
  if(e.target.closest('.sign-out'))return $ui('#logout').click();
  const b=e.target.closest('[data-go]');
  if(!b)return;
  if(operationBusy)return;show(b.dataset.go);window.scrollTo(0,0);
 });
 const theme=$ui('#theme');
 theme.addEventListener('change',()=>{
  if(!role)return; if(screen.dataset.view==='Pedidos')renderBoard();
  if(screen.dataset.view==='Vender convites')$ui('#groupSale')?.switchLayout();
  if(!modern())$ui('#mealDialog')?.close();
 });
};
function heading(name,sub='',extras='',page=screen.dataset.view){
 const admin=mgmt.includes(page);
 $ui('.subnav').hidden=!admin;
 document.querySelectorAll('[data-go]').forEach(b=>{
  const current=b.dataset.go===(page==='Comanda'?'Buscar convite':admin&&b.closest('.dock')?'Resumo':page);
  if(current)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
 });
 $ui('.page-head').innerHTML='<div><h1>'+escapeHtml(name)+'</h1>'+(sub?'<div class="subtitle">'+sub+'</div>':'')+'</div><div class="head-tools">'+extras+'</div>';
 document.body.dataset.area=page;
}
const mealButton=()=>mealAllowed()?'<button class="open-meal">'+svgUI(glyphs.meal)+'Lanche da equipe</button>':'';
show=async function(page){
 if(screen.dataset.view==='Pedidos'&&page!=='Pedidos'&&role!=='cozinha'&&
    (role==='admin'||!mgmt.includes(page))){
  // Mantém a origem até a consulta terminar, sem expor saldos do cache da cozinha.
  heading(page,'','',page);
  document.querySelectorAll('[data-page]').forEach(b=>{
   b.classList.toggle('active',b.dataset.page===page);
   if(b.dataset.page===page)b.setAttribute('aria-current','page');
   else b.removeAttribute('aria-current');
  });
  screen.innerHTML=(modern()?'':'<h2>'+escapeHtml(page)+'</h2>')+'<p role="status">Atualizando dados…</p>';
 }
 await legacyShow(page);
 const area=screen.dataset.view;
 if(area==='Pedidos'&&role!=='cozinha'&&role!=='cartelas'){
  // Mostra o quadro em cache, mas só libera as ações após conferir os pedidos.
  screen.querySelector('.order-board')?.setAttribute('aria-busy','true');
  setTimeout(()=>refreshBoard(true),0);
 }
 if(!area||area==='Pedidos')return;
 const subs={'Buscar convite':'Busque por código, nome ou telefone.','Vender convites':'Escolha o convite e a forma de pagamento.','Equipe':'Acessos e permissões dos operadores.','Produtos':'Cardápio, preços e preparo.','Resumo':'Convites, consumo e recebimentos.','Caixa':'Consulte o saldo e abra a comanda para receber.'};
 heading(area==='Resumo'?'Resumo do evento':area,subs[area],['Buscar convite','Equipe'].includes(area)?mealButton():'');
 if(area==='Vender convites')saleLayout();
 if(area==='Produtos')mealOptions().catch(err=>message(err.message,'error'));
 if(area==='Buscar convite'){
  $ui('.desk-empty')?.insertAdjacentHTML('beforeend','<div class="rev quick-view"><h3>Visão do atendimento</h3><div></div></div>');
  const quick=$ui('.quick-view div');
  if(quick)quick.innerHTML=[['Vendidos',data.tickets.filter(t=>!t.available).length],['Entradas',data.entries.length],['Disponíveis',data.tickets.filter(t=>t.available).length]].map(([a,b])=>'<span>'+a+'<b>'+b+'</b></span>').join('');
 }
};
detail=function(id){
 legacyDetail(id);
 const t=data.tickets.find(t=>t.id===id);
 if(!t)return;
 screen.dataset.view='Comanda';
 heading('Convite '+t.code,'','<button class="secondary" data-go="Buscar convite">'+svgUI(glyphs.back)+'Voltar à busca</button>');
 const blocks=screen.querySelectorAll('.ticket-section');
 if(!blocks.length)return;
 blocks[0].classList.add('guest-card');
 blocks[0].querySelector('h2').insertAdjacentHTML('afterend','<strong class="rev who">'+escapeHtml(t.participant_name||'Sem nome')+(t.phone?' · '+escapeHtml(t.phone):'')+'</strong>');
 if(modern()&&document.activeElement?.id!=='purchased-items')window.scrollTo(0,0);
};
function kitchenCard(i){
 const t=data.tickets.find(t=>t.id===i.ticket_id);
 const [target,label]={'recebido':['em preparo','Iniciar preparo'],'em preparo':['pronto','Marcar pronto'],'pronto':['entregue','Confirmar entrega']}[i.status]||[];
 const tag=i.volunteer?'Equipe':i.courtesy?'Cortesia':'';
 const button=(s,l,content)=>'<button data-item="'+escapeHtml(i.id)+'" data-status="'+s+'" aria-label="'+escapeHtml(l+' · '+i.name)+'">'+content+'</button>';
 const dest=i.volunteer?'<strong>Para '+escapeHtml(i.recipient)+'</strong>':'#'+escapeHtml(t?.code)+' · '+escapeHtml(t?.participant_name||'Sem nome')+(i.table_number?' · Mesa '+escapeHtml(i.table_number):'');
 return '<article class="row kitchen" data-board-item="'+escapeHtml(i.id)+'"><div class="k-title"><strong>'+i.quantity+'× '+escapeHtml(i.name)+'</strong>'+(tag?'<small>'+tag+'</small>':'<span>'+money(i.quantity*i.price)+'</span>')+'</div>'+
 '<div class="k-by"><span><small>Lançado por</small><b>'+escapeHtml(i.operator_name||'Equipe')+'</b></span></div>'+
 '<div class="k-ref">'+dest+'</div><div class="k-time">'+svgUI(glyphs.clock)+date(i.created_at).split(' ').pop().slice(0,5)+(target?'<span class="order-wait"></span>':'<span>'+escapeHtml(i.status==='entregue'?'Entregue':'Cancelado')+'</span>')+'</div>'+
 (target?'<div class="k-actions">'+button(target,label,label)+(canCancelBoardItem(i,t)?button('cancelado','Cancelar',svgUI(glyphs.close)):'')+'</div>':'')+'</article>';
}
function prepareBoard(items){
 const active=items.filter(i=>!['entregue','cancelado'].includes(i.status));
 const late=active.filter(i=>orderAge(i)?.level==='late').length;
 const delivered=items.filter(i=>i.status==='entregue').length;
 heading('Pedidos','<span class="pulse"></span>Atualização a cada 10 s','<span class="late-pill">'+late+' em atraso</span><span class="count-pill">'+active.length+' em aberto</span>'+mealButton());
 const grid=$ui('.order-board');grid.dataset.tab=boardTab;
 grid.insertAdjacentHTML('beforebegin','<div class="board-switch segmented"><button data-tab="active">Ativos · '+active.length+'</button><button data-tab="history">Entregues · '+delivered+'</button></div>');
 for(const btn of screen.querySelectorAll('[data-tab]:is(button)')){
  btn.setAttribute('aria-pressed',String(btn.dataset.tab===boardTab));
  btn.onclick=()=>{boardTab=grid.dataset.tab=btn.dataset.tab;
   for(const tab of screen.querySelectorAll('.board-switch button'))tab.setAttribute('aria-pressed',String(tab===btn));};
 }
 if(!active.length)grid.insertAdjacentHTML('afterbegin','<p class="board-empty">Nenhum pedido em aberto.</p>');
 const received=grid.querySelector('h3');received.firstChild.textContent='Recebidos ';

}

async function openMeal(){
 if(!mealAllowed())return;
 const db=await meals('list');
 if(!mealAllowed()||$ui('#mealDialog'))return;
 const dialog=document.createElement('dialog');dialog.id='mealDialog';
 dialog.setAttribute('aria-labelledby','mealTitle');
 dialog.innerHTML='<div class="meal-title"><div><small>VOLUNTÁRIOS</small><h2 id="mealTitle">Lanche da equipe</h2></div><button class="secondary" aria-label="Fechar">'+svgUI(glyphs.close)+'</button></div><p>Um lanche por pessoa, sem cobrança ou convite.</p><form><label>Voluntário<select required name="person"><option value="">Selecione uma pessoa</option></select></label><div class="meal-state" role="status"></div><fieldset><legend>Escolha o lanche</legend></fieldset><button class="meal-send">Enviar para a cozinha</button></form>';
 document.body.append(dialog);dialog.onclose=()=>dialog.remove();
 dialog.querySelector('button').onclick=()=>dialog.close();
 const f=dialog.querySelector('form'),person=f.elements.person;
 if(role==='admin'){
  const add=document.createElement('form');add.id='volunteerAdd';
  add.innerHTML='<input type="text" aria-label="Novo voluntário" placeholder="Nome do voluntário" required minlength="2" maxlength="100"><button>Cadastrar</button>';
  dialog.append(add);
  add.onsubmit=async e=>{e.preventDefault();const name=add.querySelector('input').value.trim();
   try{await meals('add',{name});const latest=await meals('list');person.replaceChildren(new Option('Selecione uma pessoa',''));
    for(const v of latest.volunteers)person.add(new Option(v.name,v.id,false,v.name===name));add.reset();person.dispatchEvent(new Event('change',{bubbles:true}));}
   catch(err){f.querySelector('.meal-state').textContent=err.message;}
  };
 }
 if(!db.volunteers.length)person.options[0].text='Nenhum voluntário cadastrado';
 for(const v of db.volunteers)person.add(new Option(v.name,v.id));
 for(const p of db.products.filter(x=>x.active&&x.meal_eligible)){
  f.querySelector('fieldset').insertAdjacentHTML('beforeend','<label><input type="radio" name="food" required value="'+escapeHtml(p.id)+'">'+escapeHtml(p.name)+'</label>');
 }
 function check(){

  const prior=db.items.find(i=>i.volunteer===person.value&&i.status!=='cancelado');
  f.querySelector('fieldset').hidden=!!prior||!f.elements.food;
  f.querySelector('.meal-state').textContent=prior?prior.name+' · '+(prior.status==='entregue'?'Já entregue':'Já solicitado · '+prior.status):f.elements.food?'':'Nenhum lanche disponível. Confira as opções em Produtos.';
  f.querySelector('button').disabled=!!prior||!person.value||!f.elements.food?.value;
 }
 person.onchange=()=>{for(const r of f.querySelectorAll('input'))r.checked=false;};f.onchange=check;check();
 f.onsubmit=async e=>{
  e.preventDefault();
  try{
   f.querySelector('button').disabled=true;await meals('order',{person:person.value,food:f.elements.food.value});
   dialog.close();message('Lanche enviado para a cozinha.','success');
   if(screen.dataset.view==='Pedidos'){boardTab='active';await show('Pedidos');}
  }catch(err){check();f.querySelector('.meal-state').textContent=err.message;}
 };
 dialog.showModal();
}
document.addEventListener('click',e=>{if(e.target.closest('.open-meal'))openMeal().catch(e=>message(e.message,'error'));});

async function mealOptions(){
 const form=$ui('#product');
 if(!form||$ui('#mealOptions'))return;
 const panel=document.createElement('details');panel.className='rev';panel.id='mealOptions';
 const db=await meals('list');if(!form.isConnected)return;const foods=db.products;
 const label=()=>foods.filter(x=>x.active&&x.meal_eligible).map(x=>x.name).join(' · ')||'Nenhum lanche disponível';
 panel.innerHTML='<summary>Lanche da equipe <small>'+escapeHtml(label())+'</small></summary><p>Escolha quais lanches oferecer aos voluntários. Produtos indisponíveis ficam fora do cardápio.</p><form><div>'+foods.map(x=>'<label><input type="checkbox" value="'+escapeHtml(x.id)+'" '+(x.meal_eligible?'checked':'')+'>'+escapeHtml(x.name)+'</label>').join('')+'</div><button>Salvar opções</button></form>';
 form.before(panel);
 panel.querySelector('form').onsubmit=async e=>{
  e.preventDefault();
  const ids=[...panel.querySelectorAll(':checked')].map(x=>x.value);
  try{await meals('options',{ids});}catch(err){message(err.message,'error');return;}
  for(const x of foods)x.meal_eligible=ids.includes(x.id);
  panel.querySelector('small').textContent=label();
  panel.open=false;message('Opções de lanche salvas.','success');
 };
}

function saleLayout(){
 const legacy=$ui('#sale');
 if(!legacy)return;
 const f=legacy.elements;
 if(!data.events.length)return;
 const group=document.createElement('form');
 group.id='groupSale';group.className='rev';
 legacy.after(group);
 group.innerHTML='<div class="sale-stack"><div class="people"></div><button type="button" class="add-person">＋ Adicionar convite</button></div><aside><h3>Resumo da venda</h3><div class="sale-lines"></div><fieldset><legend>Pagamento único</legend><div class="methods"></div></fieldset><div class="sale-sum" aria-live="polite"></div><button class="finish">Registrar venda</button></aside>';
 const q=s=>group.querySelector(s), people=q('.people'),add=q('.add-person');
 const event=data.events.find(x=>x.id===f.event.value);
 const tickets=data.tickets.filter(t=>(!t.event_id||t.event_id===event?.id)&&t.available).sort((a,b)=>a.code.localeCompare(b.code));
 const cards=()=>Array.from(people.children);
 const cost=type=>Number(type==='porta'?event.door_price:event.ticket_price);
 let method=f.method.value,busy=false;
 function choices(box,options,value){
  for(const [key,label] of options){
   const btn=document.createElement('button');btn.type='button';btn.textContent=label;
   btn.dataset.key=key;btn.setAttribute('aria-pressed',String(key===value));
   btn.onclick=()=>{
    for(const peer of box.children)peer.setAttribute('aria-pressed',String(peer===btn));
    if(box===q('.methods'))method=key;
    sync();
   };
   box.append(btn);
  }
 }
 choices(q('.methods'),Array.from(f.method.options,o=>[o.value,o.text]),method);
 function lines(){
  return cards().map(c=>({id:c.querySelector('select').value,name:c.querySelector('[name=guest]').value.trim(),phone:c.querySelector('[name=tel]').value.trim(),type:c.querySelector('[aria-pressed=true]').dataset.key}));
 }
 function sync(){
  const list=lines(),used=new Set(list.map(l=>l.id));
  cards().forEach((c,i)=>{
   const sel=c.querySelector('select');
   for(const opt of sel.options)opt.disabled=used.has(opt.value)&&opt.value!==sel.value;
   c.querySelector('h3').textContent='Convite '+(i+1);
   c.querySelector('.remove-person').hidden=list.length===1;
  });
  add.disabled=list.length>=tickets.length;
  q('.finish').disabled=busy||!list.length;
  q('.sale-lines').innerHTML=list.map(l=>'<p><span>'+escapeHtml(tickets.find(t=>t.id===l.id)?.code)+' · '+escapeHtml(l.name||(l.type==='porta'?'Na porta':'Antecipado'))+'</span><b>'+money(cost(l.type))+'</b></p>').join('')||'Nenhum convite disponível.';
  const total=list.reduce((n,l)=>n+cost(l.type),0);
  q('.sale-sum').innerHTML='<span>'+list.length+(list.length===1?' convite':' convites')+'</span><strong>'+money(total)+'</strong>';
  q('.finish').textContent='Registrar venda · '+method;
  return {lines:list,total,method,event:event.id};
 }
 function append(initial){
  const used=new Set(lines().map(x=>x.id));
  const next=tickets.find(t=>!used.has(t.id));
  if(!next)return sync();
  const c=document.createElement('section');c.className='sale-person';
  c.innerHTML='<div><h3></h3><button type="button" class="remove-person">Remover</button></div><label>Evento<input readonly></label><label>Número do convite<select required></select></label><label>Nome do participante<input name="guest" maxlength="150"></label><label>Telefone<input name="tel" type="tel" maxlength="30"></label><fieldset><legend>Tipo de convite</legend><div></div></fieldset>';
  c.querySelector('[readonly]').value=event.name;
  const sel=c.querySelector('select');
  for(const t of tickets)sel.add(new Option(t.code,t.id));
  sel.value=initial?.id||next.id;
  c.querySelector('[name=guest]').value=initial?.name||'';
  c.querySelector('[name=tel]').value=initial?.phone||'';
  choices(c.querySelector('fieldset div'),[['antecipado','Antecipado · '+money(cost('antecipado'))],['porta','Na porta · '+money(cost('porta'))]],initial?.type||'antecipado');
  c.querySelector('.remove-person').onclick=()=>{c.remove();sync();add.focus({preventScroll:true})};
  people.append(c);sync();
  if(!initial)c.querySelector('[name=guest]').focus();
 }
 group.switchLayout=()=>{
  if(!modern()){
   const first=lines()[0];
   if(first){f.ticket.value=first.id;f.name.value=first.name;f.phone.value=first.phone;f.saleType.value=first.type;f.method.value=method;f.oninput();}
   return;
  }
  if(cards().length<=1){
   people.replaceChildren();method=f.method.value;
   for(const b of q('.methods').children)b.setAttribute('aria-pressed',String(b.dataset.key===method));
   append({id:f.ticket.value,name:f.name.value,phone:f.phone.value,type:f.saleType.value});
  }
 };
 add.onclick=()=>append();
 group.oninput=sync;group.onchange=sync;group.switchLayout();
 group.onsubmit=async e=>{
  e.preventDefault();if(busy)return;
  const sale=sync();if(!sale.lines.length)return;
  busy=true;sync();
  try{
   if(sale.lines.length>1&&!await ask('Confirmar venda conjunta?',sale.lines.length+' convites em um único pagamento.', 'Confirmar venda',{amount:money(sale.total),method}))return;
   const fingerprint=JSON.stringify(sale);
   if(pendingSale&&pendingSale.fingerprint!==fingerprint)throw Error('Confira a venda anterior antes de prosseguir.');
   pendingSale??={id:crypto.randomUUID(),fingerprint};
   const line=sale.lines[0];
   const sold=sale.lines.length===1?await rpc('sell_numbered',{p_request:pendingSale.id,p_ticket:line.id,p_phone:line.phone,p_name:line.name,p_type:line.type,p_method:sale.method}):await rpc('sell_group',{p_request:pendingSale.id,p_lines:sale.lines,p_total:sale.total,p_event:sale.event,p_method:sale.method});
   pendingSale=null;
   await load();
   if(!group.isConnected)return;
   screen.innerHTML='<section class="sale-result"><h2>Venda registrada</h2><p>'+sale.method+' · '+money(sale.total)+'</p>'+sold.map(t=>'<p>'+escapeHtml(t.code)+' · '+escapeHtml(t.participant_name||'Sem nome')+' · '+money(t.price)+'</p>').join('')+'<button data-go="Vender convites">Nova venda</button></section>';
   window.scrollTo(0,0);
  }catch(err){message(err.message,'error');}
  finally{busy=false;sync();}
 };
}

let uiBound=false;
$ui('#logout').addEventListener('click',()=>{
 document.querySelectorAll('.shell,.subnav,.page-head,.mobile-out,#mealDialog').forEach(x=>x.remove());
 $ui('#lookup').replaceChildren();boardTab='active';
});
function meals(p_action,p_data={}){return rpc('team_meals',{p_action,p_data})}
async function kitchenBoard(){
 const [board,food]=await Promise.all([rpc('board_list'),meals('board')]);
 return {...board,items:board.items.concat(food)};
}
