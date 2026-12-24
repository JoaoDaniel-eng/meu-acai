async function loadReports() {
  const days = $('#report-days').value,
    [d, periods] = await Promise.all([
      api('/reports?days=' + days),
      api('/reports/periods')
    ]);
  const s = d.summary;
  const max = Math.max(1, ...d.daily.map((x) => Number(x.revenue)));
  $('#reports-content').innerHTML =
    `<h3>Resumo por período</h3><div class="report-stats">${periods.map((p) => `<article class="stat-card"><span>${esc(p.label)}</span><strong>${brl(p.revenue)}</strong><small>${p.orders} pedido(s) · ticket ${brl(p.average_ticket)}</small></article>`).join('')}</div><div class="report-stats"><article class="stat-card"><span>Faturamento no período</span><strong>${brl(s.revenue)}</strong></article><article class="stat-card"><span>Pedidos concluídos / ativos</span><strong>${s.orders}</strong></article><article class="stat-card"><span>Ticket médio</span><strong>${brl(s.average_ticket)}</strong></article></div>${monthlyHtml(d.monthly || [])}<h3>Faturamento por dia</h3><div class="report-bars">${d.daily.length ? d.daily.map((x) => `<div class="report-bar-row"><span>${esc(x.day)}</span><div class="report-bar-track"><i style="width:${Math.max(2, (Number(x.revenue) / max) * 100)}%"></i></div><strong>${brl(x.revenue)}</strong><small>${x.orders} pedido(s)</small></div>`).join('') : '<p class="muted">Sem vendas no período selecionado.</p>'}</div><h3>Mais vendidos por tamanho</h3>${d.top.length ? `<ol class="top-items">${d.top.map((x) => `<li><span>${esc(x.item || 'Item')}</span><strong>${x.quantity} unidade(s)</strong></li>`).join('')}</ol>` : '<p class="muted">Ainda não há itens vendidos no período.</p>'}<h3>Complementos mais pedidos</h3>${(d.topOptions || []).length ? `<ol class="top-items">${d.topOptions.map((x) => `<li><span>${esc(x.name || 'Opção')} <small class="muted">${esc(optionCategoryLabel[x.category] || '')}</small></span><strong>${x.quantity} vez(es)</strong></li>`).join('')}</ol>` : '<p class="muted">Sem dados no período.</p>'}${peakHoursHtml(d.hours || [])}${weekdaysHtml(d.weekdays || [])}`;
}
const optionCategoryLabel = {
  topping: 'acompanhamento',
  syrup: 'calda',
  extra: 'adicional',
  mousse: 'mousse'
};
const weekdayNames = [
  'Domingo',
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado'
];
function peakHoursHtml(hours) {
  if (!hours.length)
    return '<h3>Horários de pico</h3><p class="muted">Sem pedidos no período.</p>';
  const max = Math.max(1, ...hours.map((h) => h.orders)),
    peak = hours.reduce((a, h) => (h.orders > a.orders ? h : a), hours[0]);
  return `<h3>Horários de pico</h3><p class="muted">Pedidos por hora do dia (horário de Brasília). Maior movimento: <strong>${peak.hour}h às ${(peak.hour + 1) % 24}h</strong>, com ${peak.orders} pedido(s) — bom momento para reforçar a equipe e o estoque.</p><div class="report-bars">${hours.map((h) => `<div class="report-bar-row"><span>${String(h.hour).padStart(2, '0')}h</span><div class="report-bar-track"><i style="width:${Math.max(3, (h.orders / max) * 100)}%"></i></div><strong>${h.orders} pedido(s)</strong><small>${brl(h.revenue)}${h === peak ? '<span class="peak-badge">pico</span>' : ''}</small></div>`).join('')}</div>`;
}
function weekdaysHtml(days) {
  if (!days.length) return '';
  const max = Math.max(1, ...days.map((x) => x.orders)),
    peak = days.reduce((a, x) => (x.orders > a.orders ? x : a), days[0]);
  return `<h3>Dias da semana</h3><p class="muted">Dia mais movimentado: <strong>${weekdayNames[peak.dow]}</strong> (${peak.orders} pedido(s)).</p><div class="report-bars">${days.map((x) => `<div class="report-bar-row"><span>${weekdayNames[x.dow].slice(0, 3)}</span><div class="report-bar-track"><i style="width:${Math.max(3, (x.orders / max) * 100)}%"></i></div><strong>${x.orders} pedido(s)</strong><small>${brl(x.revenue)}${x === peak ? '<span class="peak-badge">mais movimentado</span>' : ''}</small></div>`).join('')}</div>`;
}
$('#report-days').addEventListener('change', () =>
  loadReports().catch((e) => say(e.message))
);

const monthNames = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro'
];
function monthlyHtml(monthly) {
  if (!monthly.length)
    return '<h3>Faturamento por mês</h3><p class="muted">Sem vendas nos últimos 12 meses.</p>';
  const max = Math.max(1, ...monthly.map((m) => Number(m.revenue)));
  const label = (month) => {
    const [year, mm] = String(month).split('-');
    const name = monthNames[Number(mm) - 1] || month;
    return name.charAt(0).toUpperCase() + name.slice(1) + '/' + year;
  };
  return `<h3>Faturamento por mês</h3><div class="report-bars">${monthly.map((m) => `<div class="report-bar-row"><span>${esc(label(m.month))}</span><div class="report-bar-track"><i style="width:${Math.max(2, (Number(m.revenue) / max) * 100)}%"></i></div><strong>${brl(m.revenue)}</strong><small>${m.orders} pedido(s) · ticket ${brl(m.average_ticket)}</small></div>`).join('')}</div>`;
}
