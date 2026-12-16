'use strict';
const feedback=document.createElement('div');
feedback.innerHTML=`<div id="network" role="alert" hidden>Sem conexão · Aguardando a internet voltar</div>
<div id="toasts" aria-live="polite"></div>
<dialog id="decision" aria-labelledby="decisionTitle" aria-describedby="context">
<form method="dialog"><h2 id="decisionTitle"></h2><p id="context"></p>
<div class="facts"><div>Valor<strong></strong></div><div>Pagamento<strong></strong></div></div>
<label>Motivo<textarea maxlength="300" rows="2"></textarea></label>
<footer><button value="back" formnovalidate class="secondary">Voltar</button><button value="yes" autofocus></button></footer></form></dialog>`;
document.body.append(feedback);
const decision=feedback.querySelector('dialog');
function ask(title,context,action,{reason=false,amount,method}={}){
  if(decision.open)return Promise.resolve(null);
  const q=s=>decision.querySelector(s);
  q('h2').textContent=title;
  q('p').textContent=context;
  q('.facts').hidden=amount==null;
  q('.facts div:first-child strong').textContent=amount??'';
  q('.facts div:last-child strong').textContent=method??'';
  q('[autofocus]').textContent=action;
  q('label').hidden=!reason;
  const field=q('textarea');
  field.required=reason;field.value='';field.setCustomValidity('');
  field.oninput=()=>field.setCustomValidity(field.value.trim()?'':'Informe o motivo.');
  decision.returnValue='';
  decision.showModal();
  return new Promise(resolve=>decision.onclose=()=>resolve(decision.returnValue==='yes'?(reason?field.value.trim():true):null));
}
function notify(text,kind='info'){
  if(!text)return;
  const stack=feedback.querySelector('#toasts');
  const item=document.createElement('div');
  item.className='toast '+kind;
  item.innerHTML='<b aria-hidden="true"></b><span></span>';
  item.firstChild.textContent={success:'✓',info:'i',warn:'!',error:'×'}[kind];
  item.lastChild.textContent=text;
  stack.append(item);
  setTimeout(()=>item.remove(),3900);
  if(kind!=='success')return;
  feedback.querySelector('.done')?.remove();
  const done=document.createElement('div');
  done.className='done';done.setAttribute('aria-hidden','true');
  done.innerHTML='<svg viewBox="0 0 48 48"><path d="M10 25l9 9 19-21" pathLength="1"/></svg>';
  feedback.append(done);setTimeout(()=>done.remove(),1300);
}
function connectivity(){feedback.querySelector('#network').hidden=navigator.onLine;}
window.addEventListener('offline',connectivity);
window.addEventListener('online',connectivity);
connectivity();
