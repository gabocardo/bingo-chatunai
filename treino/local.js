'use strict';
const keyLab='bingo.chatunai.treino.1';
const nowLab=()=>new Date().toISOString();
function seedLab(){
 const names=['Ana Exemplo','Bruno Teste','Clara Demo','Daniel Exemplo','Eva Teste'];
 const tickets=Array.from({length:180},(_,i)=>({
  id:'t'+i,event_id:'lab',code:String(i+1).padStart(4,'0'),available:i>=5,paid:i<5,
  closed:i===4,participant_name:names[i]||'',sale_type:'antecipado',price:30,
  payment_method:'Pix',created_at:nowLab(),sold_at:i<5?nowLab():null
 }));
 const products=['Água','Coca-Cola','Coca-Cola Zero','Guaraná','Guaraná Zero','Suco de uva','Cerveja','Picolé','Hot dog','Pernil','Cartela extra'].map((name,i)=>({
  id:'p'+i,name,price:[4,7,7,7,7,8,8,4,15,15,10][i],active:true,sector:i===10?'cartelas':'cozinha',snack:i===8||i===9,meal_eligible:i===8||i===9,requires_preparation:i===8||i===9,courtesy_eligible:i<6
 }));
 const volunteers=['Aline Souza','André Martins','Camila Rocha','Daniel Pereira','Joana Carvalho','Lucas Alves','Marina Costa','Paulo Freitas'].map((name,i)=>({id:'v'+i,name}));
 const sample=[[8,0,'recebido',14,'Marina Costa',12],[9,1,'recebido',4,'Lucas Alves',3],[8,2,'em preparo',7,'Aline Souza',8],[2,3,'pronto',3,'Marina Costa',5],[4,1,'pronto',1,'Joana Carvalho',3],[6,2,'entregue',28,'Lucas Alves',8],[8,4,'entregue',41,'Aline Souza',7]];
 const past=m=>new Date(Date.now()-m*60000).toISOString();
 const namesLab=['Ana Ribeiro','Bruno Lima','Clara Martins','Daniel Alves','Eva Neves','Felipe Bastos','Isabela Luz','Leonardo Saraiva','Raquel Melo','Thiago Mendes','Alice Silva','Caio Torres'];
 namesLab.forEach((participant_name,i)=>Object.assign(tickets[i],{participant_name,available:false,paid:true,payment_method:['Pix','Dinheiro','Cartão'][i%3],price:i>8?35:30,sale_type:i>8?'porta':'antecipado',sold_at:past(145-i*9),created_at:past(145-i*9)}));
 const examples=sample.map(([j,k,status,m,operator_name,table_number],i)=>({...products[j],id:'i'+i,ticket_id:'t'+k,product_id:'p'+j,order_id:'demo'+i,operator_name,quantity:i===1?2:1,price:i===3?0:products[j].price,courtesy:i===3,paid_amount:k===4?15:0,table_number,created_at:past(m),status_changed_at:past(Math.max(0,m-1)),status}));
 return {volunteers,tickets,products,events:[{id:'lab',name:'Bingo · Ensaio',ticket_price:30,door_price:35,starts_at:nowLab()}],
 entries:tickets.slice(0,8).map((t,i)=>({ticket_id:t.id,entered_at:past(80-i*6)})),benefits:tickets.slice(0,6).map(t=>({ticket_id:t.id,benefit:'welcome_kit',claimed_at:past(28)})),payments:[{ticket_id:'t4',amount:15,method:'Pix',created_at:past(25)}],phones:{},requests:{},
 items:examples,
 users:Object.keys(profiles).map((role,i)=>({id:role,email:role+'@example.invalid',role,self:i===0}))};
}
function labState(){
 if(!localStorage.getItem(keyLab))localStorage.setItem(keyLab,JSON.stringify(seedLab()));
 const db=JSON.parse(localStorage.getItem(keyLab));
 // Mantém o treino já salvo, acrescentando apenas os campos novos.
 if(!db.volunteers){
   db.volunteers=seedLab().volunteers;
   for(const product of db.products){
     product.snack=product.sector==='cozinha'&&['p8','p9'].includes(product.id);
     product.meal_eligible=product.snack;
   }
   localStorage.setItem(keyLab,JSON.stringify(db));
 }
 return db;
}
async function startLab(){
 const profile=document.querySelector('#profile');
 for(const [id,label] of Object.entries(profiles))profile.add(new Option(label,id));
 profile.value=sessionStorage.labProfile||'admin';
 profile.onchange=()=>{sessionStorage.labProfile=profile.value;location.reload()};
 document.querySelector('#resetLab').onclick=async()=>{
  if(!await ask('Reiniciar testes?','As operações simuladas serão substituídas pelos exemplos iniciais.','Reiniciar'))return;
  localStorage.removeItem(keyLab);
  for(const k of Object.keys(sessionStorage))if(k.startsWith('lab-chatunai-'))sessionStorage.removeItem(k);
  location.reload();
 };
 role=profile.value;
 await load();
 document.querySelector('#identity').textContent='Simulação · '+profiles[role];
 document.querySelector('#account').hidden=false;
 document.body.classList.add('signed-in');
 navigation();show(role==='cozinha'?'Pedidos':'Buscar convite');
}
async function labRequest(route,p={}){
 if(navigator.locks)return navigator.locks.request(keyLab,()=>labTransaction(route,p));
 return labTransaction(route,p);
}
function labTransaction(route,p){
 const db=labState(),{items,tickets,products,payments,events,entries,benefits,phones,users}=db;
 switch(route){
 case 'reception_list':return {tickets,events,entries,benefits};
 case 'service_list':return {items,products,payments};
 case 'board_list':return {items:items.filter(i=>i.sector==='cozinha'),tickets};
 case 'ticket_phones':return phones;
 case 'staff_directory':return users;
 }
 const fail=m=>{throw Object.assign(new Error(m),{definitive:true})};
 if(p.p_request&&db.requests[p.p_request])return db.requests[p.p_request];
 const d=p.p_data||{},a=p.p_action,id=p.p_ticket||d.ticket_id,t=tickets.find(x=>x.id===id),stamp=nowLab();
 let result={message:'Alteração registrada.'};
 const claim=benefit=>benefits.push({ticket_id:id,benefit,claimed_at:stamp});
 const has=b=>benefits.some(x=>x.ticket_id===id&&x.benefit===b);
 const lines=items.filter(i=>i.ticket_id===id&&i.status!=='cancelado');
 const change=(item,status,reason)=>{
  if(!item||item.status==='cancelado')fail('Item indisponível.');
  if(item.volunteer&&item.status==='entregue')fail('Lanche já entregue.');
  if(status==='cancelado'&&(item.paid_amount||t?.closed||(item.courtesy&&item.status==='entregue')))fail('Cancelamento indisponível.');
  if(status==='entregue'&&item.courtesy&&!has('drink'))claim('drink');
  Object.assign(item,{status,reason,status_changed_at:stamp});
  result.message='Pedido atualizado.';
 };
 switch(route){
 case 'sell_group':{
  const event=events.find(x=>x.id===p.event);
  if(!['admin','entrada','caixa'].includes(role)||!event||!p.lines?.length||!['Pix','Dinheiro','Cartão'].includes(p.method))fail('Confira a venda e o pagamento.');
  const seen=new Set();
  let total=0;
  result=p.lines.map(line=>{
   const ticket=tickets.find(x=>x.id===line.id&&x.event_id===event.id);
   if(!ticket?.available||seen.has(line.id))fail('Convite repetido ou já vendido. Nenhuma venda registrada.');
   if(!['porta','antecipado'].includes(line.type))fail('Tipo de convite inválido.');
   seen.add(line.id);
   const price=Number(line.type==='porta'?event.door_price:event.ticket_price);
   total+=price;
   phones[line.id]=line.phone;
   return Object.assign(ticket,{paid:true,available:false,participant_name:line.name,sale_type:line.type,price,sold_at:stamp,payment_method:p.method,sale_id:p.p_request,created_at:stamp});
  });
  if(total!==p.total)fail('Os preços mudaram. Confira o total.');
  db.ticketSales??=[];
  db.ticketSales.push({id:p.p_request,tickets:[...seen],method:p.method,total,created_at:stamp});
  break;
 }
 case 'sell_numbered':
  if(!t?.available)fail('Convite já vendido.');
  Object.assign(t,{paid:true,available:false,participant_name:p.p_name,sale_type:p.p_type,price:p.p_type==='porta'?35:30,sold_at:stamp,payment_method:p.p_method});
  phones[id]=p.p_phone;result=[t];break;
 case 'ticket_phone':phones[id]=p.p_phone;break;
 case 'claim_welcome_kit':
  if(has('welcome_kit'))fail('Kit já entregue.');
  ['initial_card','final_card','welcome_kit'].forEach(claim);result.message='Kit entregue.';break;
 case 'reception_action':
  if(a==='entry'){
   if(entries.some(e=>e.ticket_id===id))fail('Entrada já registrada.');
   entries.push({ticket_id:id,entered_at:stamp});result.message='Entrada confirmada.';
  }else if(a==='name')t.participant_name=p.p_value;
  else if(a==='payment')Object.assign(t,{paid:true,payment_method:p.p_value});
  else fail('Ação indisponível.');
  break;
 case 'submit_cart':case 'submit_with_drink':
  if(!t||t.closed||t.available)fail('Comanda indisponível.');
  result={total:0};
  for(const l of p.p_lines){
   const prod=products.find(x=>x.id===l.product_id&&x.active);
   if(!prod)fail('Produto indisponível.');
   if(l.courtesy&&(!prod.courtesy_eligible||!t.paid||l.quantity!==1||has('drink')||items.some(i=>i.ticket_id===id&&i.courtesy&&i.status!=='cancelado')))fail('Cortesia indisponível ou já lançada.');
   const price=l.courtesy?0:prod.price;
   if(price!==l.price)fail('Confira os preços.');
   items.unshift({...prod,...l,id:crypto.randomUUID(),ticket_id:id,order_id:p.p_request,price,paid_amount:0,operator_name:'Marina Costa',status:prod.requires_preparation?'recebido':'pronto',status_changed_at:stamp,created_at:stamp});
   result.total+=price*l.quantity;
  }break;
 case 'service_action':
  if(a==='status')change(lines.find(i=>i.id===d.item_id),d.status,d.reason);
  else if(a==='reopen')t.closed=false;
  else if(a==='product'){
   const prod=products.find(v=>v.id===d.id);
   const eligible=products.some(v=>v.courtesy_eligible&&v.name===d.name)&&d.sector==='cozinha';
   if(prod)Object.assign(prod,d,{courtesy_eligible:eligible});
   else products.push({...d,id:crypto.randomUUID(),requires_preparation:d.sector==='cozinha',snack:d.sector==='cozinha'&&!eligible,courtesy_eligible:eligible});
  }else fail('Ação indisponível.');
  break;
 case 'set_product_preparation':products.find(x=>x.id===p.p_product).requires_preparation=p.p_required;break;
 case 'cancel_tab_item':change(lines.find(i=>i.id===p.p_item),'cancelado',p.p_reason);break;
 case 'settle_items':{
  const chosen=lines.filter(i=>i.price*i.quantity>i.paid_amount&&(p.p_close||p.p_items.includes(i.id)));
  const amount=Number(chosen.reduce((s,i)=>s+i.price*i.quantity-i.paid_amount,0).toFixed(2));
  if(t.closed||amount!==p.p_expected)fail('Saldo alterado. Atualize a comanda.');
  if(amount)payments.push({id:crypto.randomUUID(),ticket_id:id,amount,method:p.p_method,created_at:stamp});
  chosen.forEach(i=>i.paid_amount=i.price*i.quantity);
  t.closed=p.p_close;result.message=t.closed?'Comanda encerrada.':'Pagamento registrado.';break;
 }
 case 'meal_options':{
   if(role!=='admin')fail('Perfil sem acesso.');
   for(const x of products)x.meal_eligible=x.snack&&x.sector==='cozinha'&&p.ids.includes(x.id);
   break;
 }
 case 'meal':{
   if(!['admin','alimentos','caixa','entrada'].includes(role))fail('Perfil sem acesso.');
   const v=db.volunteers.find(v=>v.id===p.person);
   const food=products.find(x=>x.active&&x.sector==='cozinha'&&x.id===p.food&&x.snack&&x.meal_eligible);
   if(!food||!v||items.some(x=>x.volunteer===v.id&&x.status!=='cancelado'))fail('Lanche indisponível ou já solicitado.');
   items.unshift({...food,id:crypto.randomUUID(),product_id:food.id,ticket_id:v.id,volunteer:v.id,recipient:v.name,price:0,paid_amount:0,quantity:1,operator_name:'Marina Costa',status:food.requires_preparation?'recebido':'pronto',created_at:stamp,status_changed_at:stamp});
   break;
  }
 case 'staff_change':users.find(u=>u.id===p.p_user&&!u.self).role=p.p_role;result.message='Perfil simulado atualizado.';break;
 default:fail('Operação sem simulação local.');
 }
 if(p.p_request)db.requests[p.p_request]=result;
 localStorage.setItem(keyLab,JSON.stringify(db));return result;
}
