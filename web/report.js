'use strict';

function mountReport(host, data) {
  const panel = document.createElement('details');
  panel.className = 'report';
  panel.innerHTML = `<summary>Relatório financeiro</summary>
    <div class="report-filters">
      <label>Consultar<select name="view"><option value="tickets">Vendas de convites</option><option value="payments">Recebimentos de comandas</option><option value="items">Consumo por setor</option></select></label>
      <label>De<input type="date" name="start"></label><label>Até<input type="date" name="end"></label>
      <label>Pagamento<select name="method"><option value="">Todos</option><option>Pix</option><option>Dinheiro</option><option>Cartão</option><option>Pendente</option></select></label>
      <label>Setor<select name="sector"><option value="">Todos</option><option value="cozinha">Cozinha</option><option value="cartelas">Cartelas</option></select></label>
    </div><p class="muted" data-note></p><p data-total aria-live="polite"></p>
    <button type="button">Exportar CSV</button>
    <button type="button" data-visual>Baixar relatório com gráficos</button>
    <div class="scroll" data-preview></div>`;
  host.append(panel);
  const field = name => panel.querySelector('[name="' + name + '"]');
  const tickets = new Map(data.tickets.map(t => [t.id, t]));
  const day = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'});
  const number = new Intl.NumberFormat('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:false});
  const clock = new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',timeStyle:'medium'});
  const entries = new Set((data.entries||[]).map(e=>e.ticket_id));
  let rows, headers, cents;
  function render() {
    const view = field('view').value;
    const items = view === 'items';
    field('sector').parentElement.hidden = !items;
    field('method').parentElement.hidden = items;
    field('method').querySelector('option:last-child').hidden = view === 'payments';
    if (view === 'payments' && field('method').value === 'Pendente') field('method').value = '';
    const notes = {tickets:'Período pela data da venda. O pagamento mostra a situação atual do convite.',payments:'Período pela data do recebimento no caixa. Inclui pagamentos parciais.',items:'Período pelo lançamento do pedido. O valor representa consumo e exclui itens cancelados.'};
    panel.querySelector('[data-note]').textContent = notes[view];
    headers = ['Data','Hora','Convite','Participante',...(items ?
      ['Setor','Produto','Quantidade','Unitário (R$)','Mesa','Lançado por','Status'] :
      view === 'tickets' ? ['Tipo de convite','Pagamento','Entrada registrada'] : ['Pagamento']),
      'Comanda atual','Valor (R$)'];
    rows = [];
    cents = 0;
    for (const record of data[view]) {
      if(view==='tickets' && record.available)continue;
      const when = new Date(view==='tickets' ? record.sold_at || record.created_at : record.created_at);
      const key = day.format(when);
      if ((field('start').value && key < field('start').value) || (field('end').value && key > field('end').value)) continue;
      const ticket = view === 'tickets' ? record : tickets.get(record.ticket_id);
      const method = view === 'tickets' ? (record.paid ? record.payment_method || 'Não informado' : 'Pendente') : record.method;
      if (items && (record.status === 'cancelado' || (field('sector').value && field('sector').value !== record.sector))) continue;
      if (!items && field('method').value && method !== field('method').value) continue;
      const amount = view === 'payments' ? record.amount : record.price * (items ? record.quantity : 1);
      cents += Math.round(amount * 100);
      const type=record.sale_type==='porta'?'Na porta':record.sale_type==='antecipado'?'Antecipado':'Não registrado';
      const info=items ? [record.sector,record.name,record.quantity,number.format(record.price),record.table_number,record.operator_name,record.status] :
        view==='tickets' ? [type,method,entries.has(record.id)?'Sim':'Não'] : [method];
      rows.push([key,clock.format(when),ticket?.code,ticket?.participant_name,...info,
        ticket ? (ticket.closed?'Fechada':'Aberta') : '',number.format(amount)].map(v=>String(v??'')));
    }
    rows.sort((a,b)=>b[0].localeCompare(a[0])||b[1].localeCompare(a[1]));
    panel.querySelector('[data-total]').textContent = rows.length + ' registro(s) · Total ' + money(cents / 100);
    panel.querySelectorAll('button').forEach(b=>b.disabled=!rows.length);
    panel.querySelector('[data-preview]').innerHTML = rows.length ? '<table><thead><tr>' + headers.map(h=>'<th>'+escapeHtml(h)+'</th>').join('') + '</tr></thead><tbody>' + rows.slice(0,50).map(r=>'<tr>'+r.map(c=>'<td>'+escapeHtml(c)+'</td>').join('')+'</tr>').join('') + '</tbody></table>' + (rows.length>50?'<p>Mostrando 50 registros. Ambos os arquivos incluem todos os resultados.</p>':'') : '<p>Nenhum registro para os filtros selecionados.</p>';
  }
  panel.onchange = render;
  panel.querySelectorAll("button").forEach(b=>b.disabled=true);
  panel.querySelector('button').onclick = () => {
    const cell = value => {
      const s = String(value);
      return '"' + (/^[\s]*[=+@-]/.test(s) ? "'" : '') + s.replaceAll('"','""') + '"';
    };
    const csv = [headers,...rows].map(row=>row.map(cell).join(';')).join('\r\n');
    download(csv,'csv');
  };
  function download(content,ext){
    const url = URL.createObjectURL(new Blob(['\uFEFF',content],{type:'text/'+ext+';charset=utf-8'}));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bingo-chatunai-'+field('view').value+'.'+ext;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  panel.querySelector('[data-visual]').onclick=()=>{
    const view=field('view').value;
    const filters=['start','end',view==='items'?'sector':'method'].map(name=>{
      const el=field(name);
      return el.parentElement.firstChild.textContent+' '+(el.selectedOptions?.[0].text || el.value || '—');
    }).join(' · ');
    download(financialDocument({
      title:field('view').selectedOptions[0].text, filters, headers, rows, cents,
      note:panel.querySelector('[data-note]').textContent,
      groups:view==='items'?['Produto','Lançado por']:view==='tickets'?['Pagamento','Tipo de convite']:['Pagamento','Hora']
    }),'html');
  };
  panel.addEventListener('toggle',()=>{if(panel.open)render();});
}

// Standalone report. No scripts, network requests or access to the app session.
function financialDocument({title,filters,note,headers,rows,cents,groups}){
  function chart(column){
    const index=headers.indexOf(column);
    const totals=new Map();
    for(const row of rows){
      const key=column==='Hora'?row[index].slice(0,2)+'h':row[index]||'Não informado';
      const amount=Math.round(Number(row.at(-1).replace(',','.'))*100);
      totals.set(key,(totals.get(key)||0)+amount);
    }
    const values=[...totals].sort((a,b)=>column==='Hora'?a[0].localeCompare(b[0]):b[1]-a[1]);
    const max=Math.max(1,...totals.values());
    return `<section><h2>${column==='Lançado por'?'Consumo lançado por atendente':column==='Hora'?'Recebimentos por hora':column}</h2>
      ${values.map(([label,value])=>`<div class="bar"><b>${escapeHtml(label)}</b><span>${money(value/100)}</span>
      <i><em style="width:${100*value/max}%"></em></i></div>`).join('')}</section>`;
  }
  const cells=(row,tag)=>'<tr>'+row.map(v=>'<'+tag+'>'+escapeHtml(v)+'</'+tag+'>').join('')+'</tr>';
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Bingo Chatunai · ${escapeHtml(title)}</title>
  <style>
  *{box-sizing:border-box}body{margin:auto;max-width:1280px;padding:3vw;color:#26252c;background:#f6f5f4;font:16px/1.5 system-ui;font-variant-numeric:tabular-nums}
  header,section{padding:22px;border-radius:16px;background:white}header{background:#560e26;color:white}
  h1,h2,p{margin:6px 0}h1,strong{font-size:clamp(22px,4vw,32px)}h2{font-size:19px}
  main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:16px;margin:16px 0}
  .bar{display:grid;grid-template-columns:1fr auto;gap:6px;margin:16px 0;break-inside:avoid;overflow-wrap:anywhere}
  i,em{display:block;height:9px;border-radius:6px}i{grid-column:1/-1;background:#eee9eb}em{background:#a03956}section+section em{background:#247975}
  article{overflow:auto}table{border-collapse:collapse;width:100%;font-size:14px}th,td{text-align:left;padding:8px;border-bottom:1px solid #ddd;white-space:nowrap}tr:nth-child(even){background:#f7f5f5}
  @page{size:A4 landscape;margin:10mm}
  @media print{*{print-color-adjust:exact}body,section{padding:0}article{overflow:visible}table{table-layout:fixed;font-size:9pt}th,td{white-space:normal;overflow-wrap:anywhere;padding:4px}tr{break-inside:avoid}}
  </style><header>Bingo Chatunai · Relatório financeiro<h1>${escapeHtml(title)}</h1>
  <p>${escapeHtml(filters)}</p><strong>${money(cents/100)}</strong> · ${rows.length} registro(s)</header>
  <main>${groups.map(chart).join('')}</main>
  <section><h2>Registros</h2><p>${escapeHtml(note)} Horário de Brasília.</p>
  <article><table><thead>${cells(headers,'th')}</thead><tbody>${rows.map(r=>cells(r,'td')).join('')}</tbody></table></article></section></html>`;
}
