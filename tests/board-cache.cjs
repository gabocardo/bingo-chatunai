const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../web/operations.js'),'utf8');
test('ready items without preparation can be cancelled only while unpaid and open',()=>{
 const {context}=setup();const item={status:'pronto',requires_preparation:false,paid_amount:0};
 assert.equal(context.canCancelBoardItem(item,{closed:false}),true);
 assert.equal(context.canCancelBoardItem({...item,requires_preparation:true},{}),false);
 assert.equal(context.canCancelBoardItem({...item,requires_preparation:undefined},{}),false);
 assert.equal(context.canCancelBoardItem({...item,paid_amount:1},{}),false);
 assert.equal(context.canCancelBoardItem(item,{closed:true}),false);
 for(const status of ['entregue','cancelado'])assert.equal(context.canCancelBoardItem({...item,status},{}),false);
 for(const status of ['recebido','em preparo'])assert.equal(context.canCancelBoardItem({...item,status,requires_preparation:true},{}),true);
});
test('payment comparison detects additions and payments from another operator',()=>{
 const s=setup();const snapshot=items=>s.context.paymentSnapshot(items);
 const a={id:'a',quantity:1,price:12,paid_amount:0,actor:'first'};
 const b={id:'b',quantity:2,price:4,paid_amount:0,actor:'second'};
 assert.notEqual(snapshot([a]),snapshot([a,b]));
 assert.notEqual(snapshot([a]),snapshot([{...a,paid_amount:12}]));
 assert.equal(snapshot([a,b]),snapshot([b,a]));
});
function setup(){
 const log=[];let poll;
 const context=vm.createContext({screen:{dataset:{view:'Pedidos'},querySelectorAll:()=>[],querySelector:()=>null},document:{hidden:false,querySelector:()=>null},modern:()=>false,kitchenBoard:()=>context.rpc('board_list'),data:{items:[],tickets:[]},navigation:()=>{},role:'admin',token:'a',sessionVersion:1,show:p=>log.push(p),work:fn=>fn(),load:async()=>log.push('load'),itemMarkup:()=>'',bindItems:()=>{},detail:()=>{},setInterval:fn=>{poll=fn},rpc:async()=>({items:[],tickets:[]})});
 vm.runInContext(source,context);
 return {context,log,poll};
}
test('leaving board reloads complete data before displaying cash',async()=>{const s=setup();await vm.runInContext("show('Caixa')",s.context);assert.deepEqual(s.log,['load','Caixa']);});
test('failed reload does not display stale cash',async()=>{const s=setup();s.context.load=async()=>{throw Error('offline')};await assert.rejects(vm.runInContext("show('Caixa')",s.context));assert.deepEqual(s.log,['Pedidos']);});
test('late poll cannot overwrite a newer load',async()=>{const s=setup();let resolve;s.context.rpc=()=>new Promise(r=>resolve=r);const pending=s.poll();const latest={items:[],tickets:[]};s.context.data=latest;resolve({items:[{id:'old',sector:'cozinha'}],tickets:[]});await pending;assert.equal(s.context.data,latest);assert.deepEqual(latest.items,[]);});
test('ticket polling refreshes lookup only, retaining order data',async()=>{
 const s=setup();s.context.screen.dataset.view='Comanda';let renders=0;
 s.context.document.querySelector=selector=>selector==='#lookup'?{onoperacao:()=>renders++}:null;
 const items=s.context.data.items;
 s.context.rpc=async name=>name==='ticket_phones'?{a:'11999999999'}:{tickets:[{id:'a',code:'0001',participant_name:'Updated'}],entries:[],benefits:[]};
 await s.context.refreshTickets();
 assert.equal(renders,1);assert.equal(s.context.data.tickets[0].phone,'11999999999');assert.equal(s.context.data.items,items);assert.deepEqual(s.log,[]);
});
test('ticket polling discards late results after navigation',async()=>{
 const other=setup();other.context.screen.dataset.view='Buscar convite';let done;
 const response=new Promise(r=>done=r);other.context.rpc=()=>response;
 const original=other.context.data;const run=other.context.refreshTickets();other.context.screen.dataset.view='Pedidos';done({tickets:[]});await run;assert.equal(other.context.data,original);
});
