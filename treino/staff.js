'use strict';
const profiles={admin:'Administração',entrada:'Portaria',caixa:'Caixa',cozinha:'Cozinha',alimentos:'Alimentos',cartelas:'Cartelas'};
async function mountStaff(){
  screen.innerHTML='<section id="staff"><h2>Equipe</h2><p>Portaria também recebe pagamentos. Administração pode mudar acessos.</p><label>Buscar por e-mail<input type="search"></label><button class="secondary">Atualizar</button><p role="status">Carregando contas…</p><div></div></section>';
  const panel=screen.firstElementChild, search=panel.querySelector('input'), list=panel.lastElementChild, status=panel.querySelector('p[role]');
  panel.querySelector('button').onclick=mountStaff;
  let users;
  try{users=await rpc('staff_directory');}
  catch(e){status.textContent='Não foi possível consultar a equipe. '+e.message;return;}
  if(!panel.isConnected)return;
  function filter(){
    let count=0;
    for(const row of list.children){
      row.hidden=!row.dataset.email.includes(search.value.trim().toLowerCase());
      if(!row.hidden)count++;
    }
    status.textContent=count+' conta(s)';
  }
  for(const u of users){
    const row=document.createElement('fieldset');
    row.dataset.email=u.email.toLowerCase();
    const current=profiles[u.role]||'Sem acesso';
    row.innerHTML='<legend>'+escapeHtml(u.email)+'</legend><strong>'+current+'</strong>';
    list.append(row);
    if(u.self){row.append(' · Você');continue;}
    const select=document.createElement('select');
    select.setAttribute('aria-label','Perfil de '+u.email);
    select.add(new Option('Escolher perfil',''));
    for(const [key,name] of Object.entries(profiles))select.add(new Option(name,key));
    select.value=u.role||'';
    row.append(select);
    const action=(label,value)=>{
      const b=document.createElement('button');
      b.textContent=label;
      b.className='secondary';
      b.onclick=async()=>{
        const next=value();
        if(next===''||next===u.role){status.textContent='Escolha um perfil diferente.';return;}
        if(!await ask(next?'Alterar perfil?':'Revogar acesso?',u.email+'\n'+current+' → '+(profiles[next]||'Sem acesso')+'\n'+(next==='admin'?'Controle total da equipe e do financeiro. ':''),next?'Salvar perfil':'Revogar acesso'))return;
        row.disabled=true;
        try{
          await rpc('staff_change',{p_user:u.id,p_before:u.role,p_role:next});
          if(panel.isConnected){message('Acesso atualizado. Peça à pessoa para entrar novamente.');mountStaff();}
        }catch(e){row.disabled=false;message(e.message+' Atualize a lista antes de repetir.','error');}
      };
      row.append(b);
    };
    action('Salvar',()=>select.value);
    if(u.role)action('Revogar acesso',()=>null);
  }
  search.oninput=filter;
  filter();
}
