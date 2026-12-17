'use strict';
function dashboardTotals(d){
 const tickets=d.tickets.filter(t=>!t.available), paid=tickets.filter(t=>t.paid);
 const items=d.items.filter(i=>!i.volunteer&&i.status!=='cancelado');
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
 const present=new Set(d.entries.map(e=>e.ticket_id).filter(id=>id!=null));
 const entries=present.size;
 function benefitGauge(key,label,color){
  const claims=new Set(d.benefits.filter(b=>b.benefit===key&&b.ticket_id!=null).map(b=>b.ticket_id));
  const delivered=[...claims].filter(id=>present.has(id)).length;
  const outside=claims.size-delivered;
  const pct=entries?100*delivered/entries:0;
  return `<div class="benefit-meter"><b>${label}</b>
   <div class="benefit-arc"><svg viewBox="0 0 224 115" aria-hidden="true" fill="none" stroke-width="29">
    <path stroke="#e4eaf2" d="M16 112 A96 96 0 0 1 208 112"/>
    <path stroke="${color}" pathLength="100" stroke-dasharray="${pct} 101" d="M16 112 A96 96 0 0 1 208 112"/>
   </svg><strong>${delivered}</strong></div>
   <span>${entries?'de '+entries+' · '+pct.toLocaleString('pt-BR',{maximumFractionDigits:1})+'%':'Sem entradas'}</span>
   ${entries?`<small>${entries-delivered} sem entrega</small>`:''}
   ${outside?`<small>${outside} fora do gráfico por falta de entrada registrada</small>`:''}</div>`;
 }
 const sold=tickets.length, capacity=d.tickets.length;
 const door=tickets.filter(t=>t.sale_type==='porta').length;
 const early=tickets.filter(t=>t.sale_type==='antecipado').length;
 const groups=[['Antecipados',early,'var(--chart,#e86629)'],['Na porta',door,'var(--second,#132846)'],['Disponíveis',capacity-sold,'var(--third,#9aa9bc)']];
 if(sold>early+door)groups.push(['Sem tipo',sold-early-door,'var(--fourth,#780e2e)']);
 let offset=0;
 const arcs=groups.map(([label,n,color])=>{
  const size=capacity?n*100/capacity:0;
  const arc=`<path d="M16 112 A96 96 0 0 1 208 112" pathLength="100" stroke="${color}" stroke-dasharray="${Math.max(size-.55,size*.85)} 101" stroke-dashoffset="-${offset}"/>`;
  offset+=size;
  return n?arc:'';
 }).join('');
 const bars=(rows,max,unit)=>rows.map(([label,v])=>`<div class="db-bar"><span>${escapeHtml(label)}</span><b>${unit(v)}</b><i><i style="width:${max?100*v/max:0}%"></i></i></div>`).join('')||'<small>Sem registros.</small>';
 host.innerHTML=`<div class="db-head"><h2>Resumo do evento</h2><button id="refresh">↻ Atualizar</button></div>
 <div class="db">
 <article class="db-main">Total recebido<strong>${brl(total)}</strong><small>Convites pagos e recebimentos de comandas</small></article>
 <article>Convites pagos<strong>${brl(admissions)}</strong><small>${paid.length} pagos de ${tickets.length} vendidos</small></article>
 <article>Consumo recebido<strong>${brl(received)}</strong><small>De ${brl(sales)} em vendas</small></article>
 <article class="db-alert">Consumo a receber<strong>${brl(pending)}</strong><small>${due.filter(b=>b.sales>b.received).length} comanda(s) com saldo positivo</small></article>
 <article class="db-gauge"><h3>Convites vendidos</h3>
 <div class="gauge-body"><div class="gauge-face"><svg viewBox="0 0 224 115" aria-hidden="true" fill="none" stroke-width="29"><path stroke="#edf1f6" d="M16 112 A96 96 0 0 1 208 112"/>${arcs}</svg>
 <div><strong>${sold}</strong>de ${capacity}</div></div>
 <div class="gauge-key">${groups.map(([label,n,color])=>`<div style="--tone:${color}">${label}<b>${n}</b></div>`).join('')}</div></div>
 <div class="db-presence"><b>Entradas registradas</b><b>${entries} de ${sold}</b></div>
 <progress aria-label="Entradas registradas" max="${sold||1}" value="${entries}"></progress>
 <div class="benefit-pair">${benefitGauge('welcome_kit','Kits entregues','var(--chart,#e86629)')}${benefitGauge('drink','Bebidas de cortesia','var(--second,#132846)')}</div></article>
 <article class="db-flow"></article>
 <article class="db-wide"><h3>Recebimentos por forma de pagamento</h3><small>Convites e consumo</small>
 ${bars([...methods].sort((a,b)=>b[1]-a[1]),total,brl)}</article>
 <article class="db-wide"><h3>Pedidos válidos</h3><strong>${new Set(items.map(i=>i.order_id||i.id)).size}</strong>
 <small>${items.filter(i=>!i.courtesy).reduce((s,i)=>s+i.quantity,0)} unidades vendidas · ${items.filter(i=>i.sector==='cartelas').reduce((s,i)=>s+i.quantity,0)} cartelas adicionais</small>
 <label>Comparar vendas por<select id="db-unit"><option value="value">Valor vendido</option><option value="qty">Unidades vendidas</option></select></label></article>
 <article class="db-wide"><h3>Produtos mais vendidos</h3><div id="db-products"></div></article>
 <article class="db-wide"><h3>Vendas por atendente</h3><small>Quem lançou os itens na comanda</small><div id="db-team"></div></article>
 </div>
 <details class="db-check"><summary>Conferir saldos de consumo (${due.length})</summary>
 ${due.map(({ticket:t,sales:s,received:r})=>`<div><b>${escapeHtml(t.code)} · ${escapeHtml(t.participant_name||'Sem nome')}</b><br>Consumo ${brl(s)} · Recebido ${brl(r)} · <b>${s<r?'Crédito':'Saldo'} ${brl(Math.abs(s-r))}</b></div>`).join('')||'Todos os saldos estão zerados.'}</details>`;
 mountFlow(host.querySelector('.db-flow'),d,items,tickets,amount,brl);
 const unit=host.querySelector('#db-unit');
 function rank(key,id){
  const groups=new Map();
  for(const i of items){
   if(i.courtesy)continue;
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
const flowClock=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function flowSeries(rows,field,weight,step){
 const days=new Map();
 for(const row of rows){
  if(!row[field]||!Number.isFinite(Date.parse(row[field])))continue;
  const stamp=flowClock.format(new Date(row[field]));
  const day=stamp.slice(0,10);
  const minute=Number(stamp.slice(11,13))*60+Number(stamp.slice(14,16));
  if(!days.has(day))days.set(day,Array(1440/step).fill(0));
  days.get(day)[Math.floor(minute/step)]+=weight(row);
 }
 return days;
}
function mountFlow(panel,d,items,tickets,amount,brl){
 const unique=(rows,key)=>[...new Map(rows.map(r=>[r[key]||r.id,r])).values()];
 const metrics=[
  ['Pedidos',unique(items,'order_id'),'created_at'],
  ['Entradas',unique(d.entries,'ticket_id'),'entered_at'],
  ['Unidades vendidas',items.filter(i=>!i.courtesy),'created_at',i=>i.quantity],
  ['Valor dos pedidos',items,'created_at',amount,brl],
  ['Recebimentos de consumo',d.payments,'created_at',p=>Math.round(p.amount*100),brl],
  ['Convites na porta',tickets.filter(t=>t.sale_type==='porta'),'sold_at'],
  ['Kits entregues',d.benefits.filter(b=>b.benefit==='welcome_kit'),'claimed_at'],
  ['Bebidas de cortesia',d.benefits.filter(b=>b.benefit==='drink'),'claimed_at']
 ];
 panel.innerHTML=`<div class="flow-tools"><h3>Movimento por horário</h3>
 <select aria-label="Indicador do gráfico">${metrics.map(([name],i)=>`<option value="${i}">${name}</option>`).join('')}</select>
 <select aria-label="Dia do movimento"></select>
 </div>
 <div class="flow-tabs" role="group" aria-label="Intervalo">${[15,30,60].map(n=>`<button type="button" data-step="${n}">${n===60?'1 hora':n+' min'}</button>`).join('')}</div>
 <div class="flow-result" aria-live="polite"></div><small>Horário de São Paulo · Filtros exclusivos deste gráfico</small>`;
 const [metric,date]=panel.querySelectorAll('select');
 let step=30;
 const tabs=panel.querySelectorAll('[data-step]');
 for(const tab of tabs)tab.onclick=()=>{step=Number(tab.dataset.step);draw();};
 const result=panel.querySelector('.flow-result');
 function draw(){
  const [name,rows,field,weight=()=>1,format=String]=metrics[metric.value];
  for(const tab of tabs)tab.setAttribute('aria-pressed',String(Number(tab.dataset.step)===step));
  const days=flowSeries(rows,field,weight,step);
  const previous=date.value;
  const sum=a=>a.reduce((x,y)=>x+y,0);
  const dates=[...days.keys()].sort((a,b)=>sum(days.get(b))-sum(days.get(a)));
  date.innerHTML=dates.map(k=>`<option value="${k}">${k.split('-').reverse().join('/')}</option>`).join('');
  date.disabled=!dates.length;
  if(days.has(previous))date.value=previous;
  if(!dates.length){result.textContent='Sem registros com horário para este indicador.';return;}
  const values=days.get(date.value),peak=Math.max(...values);
  const time=m=>String(Math.floor(m/60)).padStart(2,'0')+'h'+(m%60?String(m%60).padStart(2,'0'):'');
  const start=Math.max(0,values.findIndex(v=>v>0));
  const end=Math.max(start,values.findLastIndex(v=>v>0));
  const peaks=values.flatMap((v,i)=>v===peak&&peak?[time(i*step)]:[]);
  const slice=values.slice(start,end+1);
  const x=i=>end===start?50:i*100/(end-start);
  const y=v=>95-v*85/(peak||1);
  const points=slice.length===1?'0,'+y(slice[0])+' 100,'+y(slice[0]):slice.map((v,i)=>x(i)+','+y(v)).join(' ');
  const ticks=slice.map((_,i)=>i).filter(i=>i%Math.ceil(slice.length/5)===0);
  result.innerHTML=`<div class="flow-note"><div><strong>${format(sum(values))}</strong>${name} no dia</div>
   <div><small>Pico por intervalo</small><b>${format(peak)} · ${peaks.join(', ')||'Sem movimento'}</b></div></div>
   <div class="trend"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
   <defs><linearGradient id="trend-fill" x2="0" y2="1"><stop stop-color="#f27539" stop-opacity=".28"/><stop offset="1" stop-color="#f27539" stop-opacity="0"/></linearGradient></defs>
   <polygon points="0,95 ${points} 100,95" fill="url(#trend-fill)"/>
   <polyline points="${points}" fill="none" stroke="#d65317" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>
   <div class="trend-marker"></div><output></output>
   <input type="range" aria-label="Consultar horário" min="0" max="${slice.length-1}" value="${Math.max(0,slice.indexOf(peak))}">
   </div><div class="trend-axis">${ticks.map(i=>`<span style="left:${x(i)}%">${time((start+i)*step)}</span>`).join('')}</div>`;
  const slider=result.querySelector('input'),marker=result.querySelector('.trend-marker'),tip=result.querySelector('output');
  function highlight(){
   const i=Number(slider.value),m=(start+i)*step;
   marker.style.left=x(i)+'%';marker.style.top=y(slice[i])+'%';
   tip.style.left='clamp(74px,'+x(i)+'%,100% - 74px)';
   tip.style.top=y(slice[i])+'%';
   tip.classList.toggle('below',y(slice[i])<40);
   tip.textContent=time(m)+' – '+time(m+step)+' · '+format(slice[i]);
   slider.setAttribute('aria-valuetext',tip.textContent);
  }
  slider.oninput=highlight;
  slider.onpointermove=e=>{
   if(e.pointerType!=='mouse'||e.buttons)return;
   const rect=slider.getBoundingClientRect();
   slider.value=Math.round((e.clientX-rect.left)/rect.width*(slice.length-1));
   highlight();
  };
  highlight();
 }
 metric.onchange=date.onchange=draw;
 draw();
}
