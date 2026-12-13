'use strict';
function dashboardTotals(d){
 const tickets=d.tickets.filter(t=>!t.available), paid=tickets.filter(t=>t.paid);
 const items=d.items.filter(i=>i.status!=='cancelado');
 const cents=n=>Math.round(Number(n)*100);
 const amount=i=>cents(i.price)*i.quantity;
 const sum=(rows,value)=>rows.reduce((s,r)=>s+value(r),0);
 const balances=new Map(d.tickets.map(t=>[t.id,{ticket:t,sales:0,received:0}]));
 const methods=new Map();
 function add(method,value){
  const key=method||'Sem identificação';
  methods.set(key,(methods.get(key)||0)+value);
 }
 for(const t of paid)add(t.payment_method,cents(t.price));
 for(const i of items)balances.get(i.ticket_id).sales+=amount(i);
 for(const p of d.payments){
  balances.get(p.ticket_id).received+=cents(p.amount);
  add(p.method,cents(p.amount));
 }
 const due=[...balances.values()].filter(b=>b.sales!==b.received).sort((a,b)=>(b.sales-b.received)-(a.sales-a.received));
 return {tickets,paid,items,methods,due,amount,admissions:sum(paid,t=>cents(t.price)),
  received:sum(d.payments,p=>cents(p.amount)),sales:sum(items,amount),
  pending:sum(due,b=>Math.max(0,b.sales-b.received))};
}

function mountDashboard(host,d){
 const {tickets,paid,items,methods,due,amount,admissions,received,sales,pending}=dashboardTotals(d);
 const brl=n=>money(n/100), total=received+admissions;
 const entries=new Set(d.entries.map(e=>e.ticket_id)).size;
 const count=key=>d.benefits.filter(b=>b.benefit===key).length;
 const ring=(label,n,max,note,color)=>{
  const pct=max?Math.round(n*100/max):0;
  return `<article class="db-ring"><b style="--arc:${pct}%;--tone:${color}"><span>${max?pct+'%':'—'}</span></b><div>${label}<strong>${n} de ${max}</strong><small>${note}</small></div></article>`;
 };
 const bars=(rows,max,unit)=>rows.map(([label,v])=>`<div class="db-bar"><span>${escapeHtml(label)}</span><b>${unit(v)}</b><i><i style="width:${max?100*v/max:0}%"></i></i></div>`).join('')||'<small>Sem registros.</small>';
 host.innerHTML=`<div class="db-head"><h2>Resumo do evento</h2><button id="refresh">↻ Atualizar</button></div>
 <div class="db">
 <article class="db-main">Total recebido<strong>${brl(total)}</strong><small>Convites pagos e recebimentos de comandas</small></article>
 <article>Convites pagos<strong>${brl(admissions)}</strong><small>${paid.length} pagos de ${tickets.length} vendidos</small></article>
 <article>Consumo recebido<strong>${brl(received)}</strong><small>De ${brl(sales)} em vendas</small></article>
 <article class="db-alert">Consumo a receber<strong>${brl(pending)}</strong><small>${due.filter(b=>b.sales>b.received).length} comanda(s) com saldo positivo</small></article>
 ${ring('Convites vendidos',tickets.length,d.tickets.length,(d.tickets.length-tickets.length)+' disponíveis','var(--wine)')}
 ${ring('Entradas registradas',entries,tickets.length,count('welcome_kit')+' kits e '+count('drink')+' bebidas de cortesia','#087663')}
 <article class="db-wide"><h3>Recebimentos por forma de pagamento</h3><small>Convites e consumo</small>
 ${bars([...methods].sort((a,b)=>b[1]-a[1]),total,brl)}</article>
 <article class="db-wide"><h3>Pedidos válidos</h3><strong>${new Set(items.map(i=>i.order_id||i.id)).size}</strong>
 <small>${items.reduce((s,i)=>s+i.quantity,0)} unidades vendidas · ${items.filter(i=>i.sector==='cartelas').reduce((s,i)=>s+i.quantity,0)} cartelas adicionais</small>
 <label>Comparar vendas por<select id="db-unit"><option value="value">Valor vendido</option><option value="qty">Unidades vendidas</option></select></label></article>
 <article class="db-wide"><h3>Produtos mais vendidos</h3><div id="db-products"></div></article>
 <article class="db-wide"><h3>Vendas por atendente</h3><small>Quem lançou os itens na comanda</small><div id="db-team"></div></article>
 </div>
 <details class="db-check"><summary>Conferir saldos de consumo (${due.length})</summary>
 ${due.map(({ticket:t,sales:s,received:r})=>`<div><b>${escapeHtml(t.code)} · ${escapeHtml(t.participant_name||'Sem nome')}</b><br>Consumo ${brl(s)} · Recebido ${brl(r)} · <b>${s<r?'Crédito':'Saldo'} ${brl(Math.abs(s-r))}</b></div>`).join('')||'Todos os saldos estão zerados.'}</details>`;
 const unit=host.querySelector('#db-unit');
 function rank(key,id){
  const groups=new Map();
  for(const i of items){
   const name=i[key]||'Sem identificação';
   groups.set(name,(groups.get(name)||0)+(unit.value==='qty'?i.quantity:amount(i)));
  }
  const rows=[...groups].sort((a,b)=>b[1]-a[1]);
  host.querySelector(id).innerHTML=bars(rows,rows[0]?.[1],unit.value==='qty'?String:brl);
 }
 unit.onchange=()=>{rank('name','#db-products');rank('operator_name','#db-team');};
 unit.onchange();
 host.querySelector('#refresh').onclick=()=>work(async()=>{
  await load();show('Resumo');message('Resumo atualizado às '+new Date().toLocaleTimeString('pt-BR'));
 });
 mountReport(host,d);
}
