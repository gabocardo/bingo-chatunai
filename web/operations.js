'use strict';
const baseShow=show;
const DELIVERY_PAGE_SIZE=10;
let deliveryLimit=DELIVERY_PAGE_SIZE;
show=function(page){
 if(role!=='admin'&&['Resumo','Produtos'].includes(page))return;
 if(role==='cozinha')page='Pedidos';
 if(screen.dataset.view==='Pedidos'&&page!=='Pedidos'){
  return work(async()=>{
   const session=sessionVersion;
   try{await load();}
   catch(error){
    if(session===sessionVersion&&screen.dataset.view==='Pedidos'){baseShow('Pedidos');renderBoard();}
    throw error;
   }
   if(session!==sessionVersion||screen.dataset.view!=='Pedidos')return;
   baseShow(page);
   if(page==='Produtos')mountPreparation();
  });
 }
 if(screen.dataset.view!=='Pedidos')deliveryLimit=DELIVERY_PAGE_SIZE;
 baseShow(page);if(page==='Pedidos')renderBoard();if(page==='Produtos')mountPreparation();
};
function renderBoard(){
  const focus=document.activeElement?.closest('[data-item]');
  const focused=focus?{id:focus.dataset.item,status:focus.dataset.status}:null;
  const items=data.items.filter(i=>i.sector==='cozinha'&&(['admin','alimentos','cozinha'].includes(role))).sort((a,b)=>String(b.status_changed_at||b.created_at).localeCompare(String(a.status_changed_at||a.created_at))||b.id.localeCompare(a.id));
  const cancelled=items.filter(i=>i.status==='cancelado');
  const wasOpen=screen.querySelector('.cancelled-orders')?.open;
  const delivered=items.filter(i=>i.status==='entregue');
  screen.innerHTML='<h2>Pedidos</h2><p id="board-sync" role="status">Atualização automática '+BOARD_POLL_LABEL+'</p><div class="order-board">'+[
    ['recebido','Lista de pedidos'],['em preparo','Em preparo'],['pronto','Prontos'],['entregue','Entregues']
  ].map(([status,title])=>{
    const history=status==='entregue';
    const group=history?delivered:items.filter(i=>i.status===status);
    if(status==='recebido')group.sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at)||a.id.localeCompare(b.id));
    const visible=history?group.slice(0,deliveryLimit):group;
    return '<section class="board-column" data-status="'+status+'"><h3>'+title+' <span>'+group.length+'</span></h3>'+
      visible.map(boardItemCard).join('')+(group.length?'':'<p class="muted">Nenhum pedido</p>')+
      (visible.length<group.length?'<button type="button" class="k-more">Mostrar mais</button>':'')+'</section>';
  }).join('')+'</div><details class="cancelled-orders"><summary>Pedidos cancelados ('+cancelled.length+')</summary></details>';
  const more=screen.querySelector('.k-more');
  if(more)more.onclick=()=>{
    const next=delivered.slice(deliveryLimit,deliveryLimit+DELIVERY_PAGE_SIZE);
    more.insertAdjacentHTML('beforebegin',next.map(boardItemCard).join(''));
    deliveryLimit+=DELIVERY_PAGE_SIZE;
    if(deliveryLimit>=delivered.length)more.remove();
  };
  const details=screen.querySelector('.cancelled-orders');
  if(details){
    details.ontoggle=()=>{
      if(!details.open)return;
      details.insertAdjacentHTML('beforeend',cancelled.map(boardItemCard).join(''));
      details.ontoggle=null;
    };
    if(wasOpen)details.open=true;
  }
  if(modern())prepareBoard(items);
  bindItems();
  updateOrderAges();
  if(focused)Array.from(screen.querySelectorAll('[data-item]')).find(b=>b.dataset.item===focused.id&&b.dataset.status===focused.status)?.focus({preventScroll:true});
}
const originalItemMarkup=itemMarkup;
itemMarkup=function(i,controls=false){
 let html=originalItemMarkup(i,controls);
 if(i.requires_preparation===false)html=html.replace(/<button[^>]*data-status="em preparo"[^>]*>Preparar<\/button>/g,'');
 if(i.status==='cancelado')html=html.replace(' · cancelado ·',' · Pedido cancelado ·');
 if(Number(i.paid_amount||0)>0||data.tickets.find(t=>t.id===i.ticket_id)?.closed)html=html.replace(/<button[^>]*data-status="cancelado"[^>]*>Cancelar<\/button>/g,'');
 return html;
};
let operationBusy=false,boardRefreshing=false,boardQueued=false;
const originalWork=work;
work=async function(fn){operationBusy=true;try{return await originalWork(fn);}finally{operationBusy=false;screen.querySelectorAll('[data-unavailable]').forEach(b=>b.disabled=true);}};

const BOARD_POLL_MS=10000,BOARD_POLL_LABEL='a cada 10 segundos';
const TICKET_POLL_MS=5000;
let ticketRefreshing=false;
async function refreshTickets(){
 if(!token||!data||document.hidden||!['Buscar convite','Comanda'].includes(screen.dataset.view)||operationBusy||ticketRefreshing)return;
 const previous=data,session=token,view=screen.dataset.view;
 ticketRefreshing=true;
 try{
  const [fresh,phones]=await Promise.all([rpc('reception_list'),rpc('ticket_phones')]);
  if(data!==previous||token!==session||screen.dataset.view!==view||operationBusy)return;
  data={...data,...fresh,tickets:fresh.tickets.map(t=>({...t,phone:phones[t.id]||'',created_at:t.sold_at||t.created_at}))};
  // Refresh only the lookup list: never replace an open form or its selections.
  document.querySelector('#order')?.syncDrink?.();
  document.querySelector('#lookup')?.onoperacao?.();
  const status=document.querySelector('#ticket-sync');
  if(status)status.textContent='Convites atualizados às '+new Date().toLocaleTimeString('pt-BR')+' · a cada 5 segundos';
 }catch{
  const status=document.querySelector('#ticket-sync');
  if(status)status.textContent='Sem atualização dos convites. Tentando reconectar…';
 }finally{ticketRefreshing=false;}
}
setInterval(refreshTickets,TICKET_POLL_MS);

async function refreshBoard(opening=false){
 if(!document.hidden&&screen.dataset.view==='Pedidos')updateOrderAges();
 if(!token||!data||document.hidden||screen.dataset.view!=='Pedidos'||operationBusy)return;
 if(boardRefreshing){
  if(opening)boardQueued=true;
  return;
 }
 boardRefreshing=true;
 const requestedData=data,requestedToken=token;
 try{
  // Consulta leve: só itens da cozinha e os convites citados neles (antes: todas as tabelas).
  const fresh=await kitchenBoard();
  if(screen.dataset.view==='Pedidos'&&!operationBusy&&data===requestedData&&token===requestedToken){
   const current=new Map(data.items.filter(i=>i.sector==='cozinha').map(i=>[i.id,i]));
   const changed=current.size!==fresh.items.length||fresh.items.some(i=>{
    const old=current.get(i.id);
    return !old||Object.keys(old).length!==Object.keys(i).length||Object.keys(i).some(key=>old[key]!==i[key]);
   });
   let ticketChanged=false;
   const ticketsById=new Map(data.tickets.map(t=>[t.id,t]));
   for(const t of fresh.tickets){
    const known=ticketsById.get(t.id);
    if(!known){data.tickets.push({...t,phone:'',created_at:null});ticketChanged=true;}
    else if(known.participant_name!==t.participant_name||known.closed!==t.closed){known.participant_name=t.participant_name;known.closed=t.closed;ticketChanged=true;}
   }
   data.items=[...data.items.filter(i=>i.sector!=='cozinha'),...fresh.items];
   if(changed||ticketChanged)renderBoard();screen.querySelector('.board-problem')?.remove();
   screen.querySelector('.order-board')?.removeAttribute('aria-busy');
   const status=screen.querySelector('#board-sync');
   if(status)status.textContent='Atualizado às '+new Date().toLocaleTimeString('pt-BR')+' · '+BOARD_POLL_LABEL;
  }
 }
 catch{if(modern()&&screen.dataset.view==='Pedidos'&&!screen.querySelector('.board-problem'))screen.insertAdjacentHTML('afterbegin','<p class="board-problem" role="alert">Sem atualização. Tentando reconectar…</p>');const status=screen.querySelector('#board-sync');if(status)status.textContent='Sem atualização. Tentando reconectar…';}
 finally{
  boardRefreshing=false;
  if(boardQueued){boardQueued=false;void refreshBoard(true);}
 }
}
setInterval(refreshBoard,BOARD_POLL_MS);
function mountPreparation(){
 for(const row of screen.querySelectorAll('[data-product]')){
  const p=data.products.find(p=>p.id===row.dataset.product);
  const button=document.createElement('button');button.type='button';button.className='preparation-setting';
  button.textContent=p.requires_preparation===false?'Sem preparo · alterar':'Requer preparo · alterar';
  button.setAttribute('aria-label','Alterar preparo de '+p.name);
  button.onclick=()=>work(async()=>{await rpc('set_product_preparation',{p_product:p.id,p_required:p.requires_preparation===false});await load();show('Produtos');});
  row.after(button);
 }
}
const baseDetail=detail;
detail=function(id){
 baseDetail(id);
 for(const button of screen.querySelectorAll('[data-cancel-line]')){
  button.onclick=async()=>{
   if(operationBusy)return;
   const item=data.items.find(i=>i.id===button.dataset.cancelLine&&i.ticket_id===id);
   if(!item)return;
   const ticket=data.tickets.find(t=>t.id===id);
   const reason=await ask('Cancelar item?', 'Comanda '+ticket.code+' · '+item.status+'\n'+item.quantity+' × '+item.name+' · '+money(item.quantity*item.price)+'\nA linha inteira sairá da cobrança e as seleções serão limpas.','Cancelar item',{reason:true});
   if(!reason)return;
   work(async()=>{
    await rpc('cancel_tab_item',{p_ticket:id,p_item:item.id,p_reason:reason});
    await load();
    detail(id);
    message('Item cancelado. Saldo atualizado.','success');
    focusPurchases();
   });
  };
 }
 const payment=screen.querySelector('#payment');if(payment)mountItemPayment(payment,id);
 const shortcuts=screen.querySelector('.ticket-shortcuts');
 if(!shortcuts)return;
 const refresh=document.createElement('button');
 refresh.type='button';refresh.textContent='Atualizar comanda';
 refresh.setAttribute('aria-label','Atualizar pedidos, pagamentos e saldo da comanda');
 refresh.onclick=async()=>{
  if(operationBusy)return;
  const hasDraft=!!screen.querySelector('[data-drink][aria-pressed=true]')||Array.from(screen.querySelectorAll('#order output')).some(el=>Number(el.textContent)>0)||!!screen.querySelector('#payment input:checked');
  if(hasDraft&&!await ask('Descartar seleções?', 'Atualizar a comanda? As seleções ainda não confirmadas serão limpas. Pedidos e pagamentos já registrados serão mantidos.','Atualizar'))return;
  return work(async()=>{
   refresh.textContent='Atualizando…';
   try{
    await load();detail(id);
    message('Comanda atualizada. Pedidos, pagamentos e saldo conferidos.');
    screen.querySelector('[data-refresh-ticket]')?.focus({preventScroll:true});
   }finally{refresh.textContent='Atualizar comanda';}
  });
 };
 refresh.dataset.refreshTicket='';shortcuts.append(refresh);
};
const boardItemMarkup=itemMarkup;
itemMarkup=function(i,controls=false){
 const total=Math.round(Number(i.price)*i.quantity*100)/100,paid=Number(i.paid_amount||0);
 if(i.courtesy)return boardItemMarkup(i,false);
 const label=i.status==='cancelado'?'Não cobrado':paid>=total?'Pago':'Pendente';
 let html=boardItemMarkup(i,controls).replace('</strong>','</strong> <span class="item-payment '+(label==='Pago'?'paid':'')+'">'+label+'</span>');
 html=html.replace(/<button[^>]*data-status="cancelado"[^>]*>Cancelar<\/button>/g,'');
 if(['caixa','admin'].includes(role)&&paid===0&&i.status!=='cancelado'&&data.tickets.some(t=>t.id===i.ticket_id&&!t.closed&&!t.available)){
  html=html.replace(/<\/div>$/,()=>'<button type="button" data-cancel-line="'+escapeHtml(i.id)+'" aria-label="Cancelar item '+escapeHtml(i.name)+'">Cancelar item</button></div>');
 }
 return html;
};
function mountItemPayment(payment,id){
 const items=data.items.filter(i=>i.ticket_id===id&&i.status!=='cancelado'&&Number(i.paid_amount||0)<Number(i.price)*i.quantity);
 const remaining=i=>Math.round((Number(i.price)*i.quantity-Number(i.paid_amount||0))*100)/100;
 const full=Math.round(items.reduce((sum,i)=>sum+remaining(i),0)*100)/100;
 const key='chatunai-recebimento-'+document.querySelector('#identity').textContent+'-'+id;
 let pending=JSON.parse(sessionStorage.getItem(key)||'null'),busy=false;
 payment.innerHTML='<fieldset><legend>Selecione os itens para receber</legend><button type="button" data-select-all>Selecionar tudo</button>'+items.map(i=>'<label class="payment-item"><input type="checkbox" name="item" value="'+escapeHtml(i.id)+'"><span>'+escapeHtml(i.quantity+' × '+i.name)+'</span><strong>'+money(remaining(i))+'</strong></label>').join('')+(items.length?'':'<p>Nenhum item pendente.</p>')+'</fieldset><p class="charge"><span>Selecionado</span><strong data-selected-total>'+money(0)+'</strong></p><label>Forma<select name="method"><option>Pix</option><option>Dinheiro</option><option>Cartão</option></select></label><div class="payment-actions"><button type="submit" data-receive>Receber itens selecionados</button><button type="button" data-close>Encerrar comanda · '+money(full)+'</button></div><p data-retry role="status" hidden>Recebimento sem confirmação. Confira o envio anterior antes de registrar outro.</p>';
 const selectedItems=()=>Array.from(payment.querySelectorAll('input:checked')).map(el=>el.value);
 const total=()=>Math.round(items.filter(i=>selectedItems().includes(i.id)).reduce((sum,i)=>sum+remaining(i),0)*100)/100;
 function render(){
  const all=payment.querySelector('[data-select-all]');
  all.textContent=items.length&&selectedItems().length===items.length?'Desmarcar tudo':'Selecionar tudo';
  all.disabled=busy||!!pending||!items.length;
  payment.querySelector('[data-selected-total]').textContent=money(total());
  payment.querySelector('[data-retry]').hidden=!pending;
  payment.querySelector('[data-receive]').textContent=pending?'Conferir recebimento anterior':'Receber itens selecionados';
  payment.querySelector('[data-receive]').disabled=busy||(!pending&&!selectedItems().length);
  payment.querySelector('[data-close]').disabled=busy||!!pending;
  payment.querySelectorAll('input,select').forEach(el=>el.disabled=busy||!!pending);
 }
 payment.querySelector('[data-select-all]').onclick=()=>{if(busy||pending||!items.length)return;const checked=selectedItems().length!==items.length;payment.querySelectorAll('input[name="item"]').forEach(el=>el.checked=checked);render();};
 payment.onchange=render;
 async function settle(close){
  if(busy)return;
  if(!pending){
   busy=true;render();
   try{
    await load();
    if(selected!==id||!payment.isConnected)return;
    const latest=data.items.filter(i=>i.ticket_id===id&&i.status!=='cancelado'&&Number(i.paid_amount||0)<Number(i.price)*i.quantity);
    if(paymentSnapshot(items)!==paymentSnapshot(latest)||data.tickets.find(t=>t.id===id)?.closed){
     detail(id);focusPurchases();
     message('A comanda mudou em outro aparelho. Confira os itens atualizados e selecione novamente. Nenhum pagamento foi registrado.');
     return;
    }
   }catch(e){message('Não foi possível conferir a comanda. Nenhum pagamento foi enviado. '+e.message);return;}
   finally{busy=false;if(payment.isConnected)render();}
  }
  if(!pending){if(!close&&!selectedItems().length)return;const amount=close?full:total();const method=payment.elements.method.value;const ticket=data.tickets.find(t=>t.id===id);
   const accepted=await ask('Confirmar pagamento?', 'Comanda '+ticket.code+' · '+(ticket.participant_name||'Sem nome')+(close?'\nA comanda será encerrada.':'\nA comanda continuará aberta.'),'Confirmar pagamento',{amount:money(amount),method});
   if(!accepted||!payment.isConnected||selected!==id)return;
   pending={p_request:crypto.randomUUID(),p_ticket:id,p_items:close?[]:selectedItems(),p_method:payment.elements.method.value,p_close:close,p_expected:close?full:total()};sessionStorage.setItem(key,JSON.stringify(pending));}
  busy=true;render();
  try{const response=await rpc('settle_items',pending);sessionStorage.removeItem(key);pending=null;await load();if(selected===id){detail(id);focusPurchases();}message(response.message,'success');}
  catch(e){if(e.definitive){pending=null;sessionStorage.removeItem(key);}message(e.message);}
  finally{busy=false;if(payment.isConnected)render();}
 }
 payment.onsubmit=e=>{e.preventDefault();settle(false);};
 payment.querySelector('[data-close]').onclick=()=>settle(true);
 render();
}

function paymentSnapshot(items){
 return JSON.stringify(items.map(i=>[i.id,Number(i.quantity),Number(i.price),Number(i.paid_amount||0)]).sort((a,b)=>a[0].localeCompare(b[0])));
}

function canCancelBoardItem(item,ticket){
 return (['recebido','em preparo'].includes(item.status)||(item.status==='pronto'&&item.requires_preparation===false))&&!ticket?.closed&&!Number(item.paid_amount||0);
}
function boardItemCard(item){
 if(modern())return kitchenCard(item);
 const active=['recebido','em preparo','pronto'].includes(item.status);
 const ticket=data.tickets.find(t=>t.id===item.ticket_id);
 const actions=[
  ['em preparo','Preparar',item.status==='recebido'&&item.requires_preparation!==false],
  ['pronto','Pronto',['recebido','em preparo'].includes(item.status)],
  ['entregue','Entregue',active],
  ['cancelado','Cancelar',canCancelBoardItem(item,ticket)]
 ];
 const buttons='<div class="order-actions">'+actions.map(([status,label,enabled])=>'<button type="button" '+(enabled?'data-item="'+escapeHtml(item.id)+'" data-status="'+status+'"':'disabled data-unavailable')+' aria-label="'+label+' — '+escapeHtml(item.name)+'">'+label+'</button>').join('')+'</div>';
 return boardItemMarkup(item,false).replace('<div class="row">','<div class="row" data-board-item="'+escapeHtml(item.id)+'">').replace(/<\/div>$/,(active?'<span class="order-warning" role="img" aria-label="Atenção: pedido aguardando há pelo menos 10 minutos" hidden>⚠️</span><p class="order-wait" hidden></p>':'')+buttons+'</div>');
}

function orderAge(item,now=Date.now()){
 if(!['recebido','em preparo','pronto'].includes(item.status))return null;
 const elapsed=Math.max(0,now-Date.parse(item.created_at));
 if(!Number.isFinite(elapsed)||elapsed<5*60000)return null;
 return {level:elapsed>=10*60000?'late':'waiting',minutes:Math.floor(elapsed/60000)};
}
function updateOrderAges(){
 if(!data)return;
 const now=Date.now();
 const late=document.querySelector('.late-pill');if(modern()&&late)late.textContent=data.items.filter(i=>i.sector==='cozinha'&&orderAge(i,now)?.level==='late').length+' em atraso';
 const itemsById=new Map(data.items.map(i=>[i.id,i]));
 for(const card of screen.querySelectorAll('.board-column:not([data-status=entregue]) [data-board-item]')){
  const item=itemsById.get(card.dataset.boardItem);
  const age=item?orderAge(item,now):null;
  card.classList.toggle('order-waiting',age?.level==='waiting');
  card.classList.toggle('order-late',age?.level==='late');
  const warning=card.querySelector('.order-warning');
  if(warning)warning.hidden=age?.level!=='late';
  const label=card.querySelector('.order-wait');
  if(label&&modern()){label.hidden=false;label.textContent=(age?.level==='late'?'Atrasado · ':age?'Espera · ':'')+Math.max(0,Math.floor((now-Date.parse(item.created_at))/60000))+' min';continue;}
  if(label){label.hidden=!age;label.textContent=age?'Aguardando entrega há '+age.minutes+' min':'';}
 }
}

const roleNavigation=navigation;
navigation=function(){roleNavigation();if(role==='cozinha')document.querySelectorAll('[data-page]').forEach(b=>{if(b.dataset.page!=='Pedidos')b.remove();});};
