const {chromium}=require('playwright');
const path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'});
 try{
 const p=await b.newPage({viewport:{width:1440,height:900}});
 p.setDefaultTimeout(3000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 let sale,holdCash;
 const products=[{name:'Pernil',id:'p',active:true,sector:'cozinha',meal_eligible:true,price:15}];
 const tickets=[1,2,3].map(i=>({id:'t'+i,code:'000'+i,event_id:'e',available:i>1,paid:i===1,price:30,created_at:new Date().toISOString()}));
 const items=[];
 const history=Array.from({length:29},(_,i)=>({
  id:'d'+i,ticket_id:'t1',sector:'cozinha',status:'entregue',quantity:1,price:4,name:'Teste '+i,
  created_at:new Date(100000-i*1000).toISOString(),status_changed_at:new Date(i*1000).toISOString()
 }));
 let release;
 const pending=new Promise(resolve=>{release=resolve});
 await p.route('https://chatunai.test/**',r=>r.fulfill({path:path.join(__dirname,'../web',new URL(r.request().url()).pathname.slice(1)||'index.html')}));
 await p.route('https://*.supabase.co/**',async r=>{
  const req=r.request(),route=new URL(req.url()).pathname.split('/').pop(),input=req.postDataJSON()||{};
  if(holdCash&&route==='service_list')await holdCash;
  if(route==='board_list')await pending;
  const replies={token:{access_token:'test',refresh_token:'r',expires_in:3600,user:{email:'test@example.org',id:'a'}},team_members:[{role:'admin'}],reception_list:{events:[{id:'e',name:'Evento',ticket_price:30,door_price:35}],tickets,entries:[],benefits:[]},service_list:{products,items:[],payments:[]},board_list:{tickets,items:history},ticket_phones:{},staff_directory:[]};
  if(route==='sell_group'){sale=input;return r.fulfill({json:tickets.slice(1)})}
  if(route==='team_meals'){
   if(input.p_action==='order')items.push({id:'m',volunteer:'v',recipient:'Bia',name:'Pernil',quantity:1,price:0,status:'recebido',sector:'cozinha',created_at:new Date().toISOString()});
   return r.fulfill({json:input.p_action==='board'?items:{products,items,volunteers:[{id:'v',name:'Bia'}]}});
  }
  if(!replies[route])errors.push(route);
  return r.fulfill({json:replies[route]||{}});
 });
 await p.goto('https://chatunai.test/');
 await p.fill('#email','test@example.org');await p.fill('#password','teste');await p.click('#submit');await p.waitForSelector('#search');
 const view=label=>p.click('.rail [data-go="'+label+'"]');
 await view('Vender convites');await p.click('.add-person');await p.locator('[data-key=porta]').last().click();await p.click('.finish');await p.click('#decision [value=yes]');await p.waitForSelector('.sale-result');assert.equal(sale.p_total,65);
 await view('Pedidos');
 await p.waitForSelector('.order-board');
 release();
 const cards=p.locator('.board-column[data-status=entregue] [data-board-item]');
 await p.waitForSelector('.k-more');
 assert.equal(await cards.count(),10);
 assert.equal(await cards.first().getAttribute('data-board-item'),'d28');
 await p.click('.k-more');assert.equal(await cards.count(),20);
 await p.click('.k-more');assert.equal(await cards.count(),29);
 assert.equal(await p.locator('.k-more').count(),0);
 await p.click('.open-meal');await p.selectOption('#mealDialog select','v');await p.check('#mealDialog [value=p]');await p.click('.meal-send');await p.waitForSelector('.k-ref strong');assert.match(await p.innerText('.k-ref strong'),/Bia/);
 await p.click('.open-meal');await p.selectOption('#mealDialog select','v');assert(await p.isDisabled('.meal-send'));await p.keyboard.press('Escape');
 let resume;
 holdCash=new Promise(resolve=>{resume=resolve});
 await view('Caixa');
 await p.waitForSelector('body[data-area=Caixa] #screen [role=status]');
 assert.equal(await p.locator('#cash-count').count(),0);
 resume();
 await p.waitForSelector('#cash-search');
 await p.selectOption('#theme','vinho');
 for(const label of ['Produtos','Equipe','Caixa','Resumo','Buscar convite']){await view(label);await p.waitForFunction(x=>document.body.dataset.area===x,label)}
 await p.click('[data-ticket=t1]');await p.waitForSelector('#order');assert.equal(await p.locator('.basket,.aside-order').count(),1);
 await p.setViewportSize({width:360,height:800});await p.click('.dock [data-go=Pedidos]');await p.waitForSelector('.kitchen');
 await p.click('.board-switch [data-tab=history]');
 await cards.first().waitFor({state:'visible'});
 assert.equal(await cards.count(),10);
 await cards.first().click();
 assert.equal(await p.locator('#screen').evaluate(el=>getComputedStyle(el).outlineStyle),'none');
 await p.keyboard.press('Tab');
 assert(await p.evaluate(()=>document.activeElement.matches(':focus-visible')));
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),360);
 await p.click('.mobile-out');await p.waitForSelector('#login');assert.deepEqual(errors,[]);
 console.log('PASS: temas, venda conjunta, lanche único, comanda e saída');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
