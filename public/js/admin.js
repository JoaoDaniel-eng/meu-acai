const $ = (s) => document.querySelector(s);
const brl = (c) =>
  (Number(c || 0) / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  });
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ]
  );
let token = localStorage.getItem('acaiAdminToken') || '',
  currentTab = 'orders',
  pollHandle = null,
  storePaused = false;
let lastOrderId = null,
  audioCtx = null,
  flashTimer = null,
  soundOn = localStorage.getItem('acaiAdminSound') !== '0';
const api = async (path, opts = {}) => {
  const r = await fetch('/api/admin' + path, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(opts.headers || {})
    }
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401) logout();
    throw new Error(d.error || 'Falha na solicitação.');
  }
  return d;
};
const moneyInput = (c) => (Number(c || 0) / 100).toFixed(2);
function say(message) {
  $('#admin-message').textContent = message;
  setTimeout(() => {
    if ($('#admin-message').textContent === message)
      $('#admin-message').textContent = '';
  }, 5000);
}
function logout() {
  lastOrderId = null;
  token = '';
  localStorage.removeItem('acaiAdminToken');
  if (pollHandle) clearInterval(pollHandle);
  $('#dashboard').classList.add('hidden');
  $('#login-view').classList.remove('hidden');
}
$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('#login-message').textContent = '';
  const fd = new FormData(e.currentTarget);
  try {
    const d = await api('/login', {
      method: 'POST',
      body: JSON.stringify({
        email: fd.get('email'),
        password: fd.get('password')
      })
    });
    token = d.token;
    localStorage.setItem('acaiAdminToken', token);
    showDashboard();
  } catch (err) {
    $('#login-message').textContent = err.message;
  }
});
$('#logout').addEventListener('click', logout);
function switchTab(tab) {
  currentTab = tab;
  document
    .querySelectorAll('.tab')
    .forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  document
    .querySelectorAll('.admin-panel')
    .forEach((p) => p.classList.toggle('hidden', p.id !== `panel-${tab}`));
  loadTab(tab);
}
document
  .querySelectorAll('.tab')
  .forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));
async function showDashboard() {
  try {
    await loadStats();
    $('#login-view').classList.add('hidden');
    $('#dashboard').classList.remove('hidden');
    await loadPauseState();
    switchTab(currentTab);
    if (pollHandle) clearInterval(pollHandle);
    pollHandle = setInterval(async () => {
      if (!token) return;
      try {
        await loadStats();
        if (!document.hidden && currentTab === 'orders') await loadOrders(true);
      } catch (e) {
        console.warn('Atualização automática:', e.message);
      }
    }, 12000);
  } catch (e) {
    say(e.message);
  }
}
async function loadStats() {
  const s = await api('/stats');
  $('#stats').innerHTML =
    `<article class="stat-card"><span>Faturamento total*</span><strong>${brl(s.all.revenue)}</strong><small>${s.all.count} pedidos não cancelados</small></article><article class="stat-card"><span>Hoje*</span><strong>${brl(s.today.revenue)}</strong><small>${s.today.count} pedidos hoje</small></article><article class="stat-card"><span>Pedidos em andamento</span><strong>${s.openOrders}</strong><small>Novos, preparando ou em entrega</small></article><article class="stat-card"><span>Avaliações pendentes</span><strong>${s.pendingReviews}</strong><small>Aguardando moderação</small></article>`;
  detectNewOrder(s);
  return s;
}
async function loadPauseState() {
  const s = await api('/settings');
  storePaused = s.manual_closed === 'true';
  const b = $('#pause-orders');
  b.textContent = storePaused
    ? '▶ Reabrir pedidos imediatos'
    : 'Ⅱ Pausar pedidos imediatos';
  b.classList.toggle('button-danger', !storePaused);
  b.classList.toggle('button-primary', storePaused);
  b.setAttribute('aria-pressed', String(storePaused));
}
$('#pause-orders').addEventListener('click', async () => {
  const next = !storePaused;
  try {
    await api('/settings', {
      method: 'PATCH',
      body: JSON.stringify({ manual_closed: String(next) })
    });
    storePaused = next;
    await loadPauseState();
    say(
      next
        ? 'Pedidos imediatos pausados. Pedidos agendados continuam disponíveis.'
        : 'Loja reaberta para pedidos imediatos.'
    );
  } catch (e) {
    say(e.message);
  }
});
async function loadTab(tab) {
  try {
    if (tab === 'orders') await loadOrders();
    if (tab === 'menu') await loadMenu();
    if (tab === 'zones') await loadZones();
    if (tab === 'reviews') await loadReviews();
    if (tab === 'settings') await loadSettings();
    if (tab === 'reports') await loadReports();
    if (tab === 'coupons') await loadCoupons();
    if (tab === 'customers') await loadCustomers();
    if (tab === 'audit') await loadAudit();
    if (tab === 'backup')
      $('#backup-message').textContent =
        'Os backups contêm dados pessoais. Mantenha-os protegidos.';
  } catch (e) {
    say(e.message);
  }
}
const statusLabel = {
  new: 'Novo',
  preparing: 'Preparando',
  out_for_delivery: 'Saiu para entrega',
  delivered: 'Entregue',
  cancelled: 'Cancelado'
};
async function loadOrders(silent = false) {
  const rows = await api(
    '/orders?status=' + encodeURIComponent($('#order-filter').value)
  );
  const host = $('#orders-table');
  host.innerHTML = rows.length
    ? `<table><thead><tr><th>Pedido</th><th>Cliente / entrega</th><th>Itens</th><th>Pagamento</th><th>Total</th><th>Status</th><th>Ação</th></tr></thead><tbody>${rows
        .map(
          (o) =>
            `<tr><td><strong>${esc(o.order_code)}</strong><small>${new Date(o.created_at).toLocaleString('pt-BR')}</small>${o.scheduled_for ? `<small>Agendado: ${new Date(o.scheduled_for).toLocaleString('pt-BR')}</small>` : ''}</td><td>${esc(o.customer_name)}<small>${esc(o.customer_phone)}</small><small>${esc(o.address)} — ${esc(o.neighborhood)}</small>${o.notes ? `<small>Obs.: ${esc(o.notes)}</small>` : ''}</td><td>${(o.items || []).map((i) => `<small>${i.quantity}× ${esc(i.size)} — ${(i.options || []).map((x) => esc(x.name)).join(', ') || 'sem adicionais'}</small>`).join('')}</td><td>${esc(o.payment_method || 'A combinar')}${o.change_for ? `<small>Troco para R$ ${esc(o.change_for)}</small>` : ''}${o.coupon_code ? `<small>Cupom ${esc(o.coupon_code)} · -${brl(o.discount_cents)}</small>` : ''}</td><td><strong>${brl(o.total_cents)}</strong><small>Itens ${brl(o.subtotal_cents)}${Number(o.combo_discount_cents) > 0 ? ` − combo ${brl(o.combo_discount_cents)}` : ''}${Number(o.discount_cents) > 0 ? ` − cupom ${brl(o.discount_cents)}` : ''} + entrega ${brl(o.delivery_fee_cents)}</small></td><td><span class="status status-${o.status}">${statusLabel[o.status]}</span></td><td><select data-status-id="${o.id}" aria-label="Alterar status de ${esc(o.order_code)}">${Object.entries(
              statusLabel
            )
              .map(
                ([v, l]) =>
                  `<option value="${v}" ${v === o.status ? 'selected' : ''}>${l}</option>`
              )
              .join(
                ''
              )}</select><button class="button button-small button-danger" type="button" data-delete-order="${o.id}">Excluir</button></td></tr>`
        )
        .join('')}</tbody></table>`
    : '<p class="muted">Nenhum pedido encontrado.</p>';
  host.querySelectorAll('[data-status-id]').forEach((el) =>
    el.addEventListener('change', async () => {
      try {
        await api(`/orders/${el.dataset.statusId}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: el.value })
        });
        say('Status atualizado.');
        await loadStats();
        await loadOrders();
      } catch (e) {
        say(e.message);
      }
    })
  );
  host.querySelectorAll('[data-delete-order]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (
        !confirm(
          'Excluir permanentemente este pedido? Essa ação não pode ser desfeita. Faça um backup antes, se necessário.'
        )
      )
        return;
      try {
        await api('/orders/' + b.dataset.deleteOrder, { method: 'DELETE' });
        say('Pedido excluído.');
        await loadOrders();
        await loadStats();
      } catch (e) {
        say(e.message);
      }
    })
  );
  if (!silent) host.scrollTop = 0;
}
$('#order-filter').addEventListener('change', () => loadOrders());
async function loadMenu() {
  const d = await api('/menu');
  $('#menu-admin').innerHTML =
    `<h3>Produtos</h3><div class="admin-option-list">${d.products.map((p) => `<form class="product-active-row" data-id="${p.id}"><strong>${esc(p.name)}</strong><label class="mini-check"><input type="checkbox" name="active" ${p.active ? 'checked' : ''}> Disponível</label><button class="button button-small button-primary">Salvar</button><button type="button" class="button button-small button-danger" data-delete-product="${p.id}">Excluir</button></form>`).join('')}</div><h3>Tamanhos</h3><p class="muted">Desative um tamanho para ocultá-lo temporariamente do cardápio, sem apagar seu preço.</p><div class="admin-option-list">${d.sizes.map((s) => `<form class="price-row" data-kind="size" data-id="${s.id}"><span><strong>${esc(s.product_name)} — ${esc(s.name)}</strong></span><label>Preço (R$)<input type="number" min="0" step="0.01" value="${moneyInput(s.price_cents)}" name="price"></label><label class="mini-check"><input type="checkbox" name="active" ${s.active ? 'checked' : ''}> Disponível</label><button class="button button-small button-primary">Salvar</button></form>`).join('')}</div><h3>Acompanhamentos, caldas e adicionais</h3><p class="muted">Desmarque “Disponível” para retirar uma opção do site até que volte ao estoque.</p><div class="admin-option-list">${d.options.map((o) => `<form class="price-row" data-kind="option" data-id="${o.id}"><span><strong>${esc(o.name)}</strong><small>${esc(o.category)}</small></span><label>Preço (R$)<input type="number" min="0" step="0.01" value="${moneyInput(o.price_cents)}" name="price"></label><label class="mini-check"><input type="checkbox" name="active" ${o.active ? 'checked' : ''}> Disponível</label><button class="button button-small button-primary">Salvar</button></form>`).join('')}</div>`;
  document.querySelectorAll('.product-active-row').forEach((form) =>
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api('/menu/products/' + form.dataset.id, {
          method: 'PATCH',
          body: JSON.stringify({ active: form.elements.active.checked })
        });
        say('Disponibilidade do produto atualizada.');
        await loadMenu();
      } catch (err) {
        say(err.message);
      }
    })
  );
  document.querySelectorAll('[data-delete-product]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (
        !confirm(
          'Excluir permanentemente este produto e seus tamanhos? Pedidos antigos manterão seus registros.'
        )
      )
        return;
      try {
        await api('/menu/products/' + b.dataset.deleteProduct, {
          method: 'DELETE'
        });
        say('Produto excluído.');
        await loadMenu();
      } catch (e) {
        say(e.message);
      }
    })
  );
  document.querySelectorAll('.price-row').forEach((form) =>
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form),
        price = Math.round(Number(fd.get('price')) * 100);
      try {
        await api(
          `/menu/${form.dataset.kind === 'size' ? 'sizes' : 'options'}/${form.dataset.id}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              priceCents: price,
              active: fd.get('active') === 'on'
            })
          }
        );
        say('Preço e disponibilidade salvos.');
        await loadMenu();
      } catch (err) {
        say(err.message);
      }
    })
  );
}
async function loadZones() {
  const zones = await api('/zones');
  $('#zones-list').innerHTML = zones.length
    ? zones
        .map(
          (z) =>
            `<form class="zone-row" data-id="${z.id}"><label>Bairro<input name="name" value="${esc(z.name)}" required></label><label>Taxa (R$)<input name="fee" type="number" min="0" step="0.01" value="${moneyInput(z.fee)}" required></label><label class="mini-check"><input name="active" type="checkbox" ${z.active ? 'checked' : ''}> Ativo</label><button class="button button-small button-primary">Salvar</button><button type="button" class="button button-small button-danger" data-delete-zone="${z.id}">Excluir</button></form>`
        )
        .join('')
    : '<p class="muted">Nenhum bairro cadastrado.</p>';
  document.querySelectorAll('.zone-row').forEach((form) =>
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      try {
        await api('/zones/' + form.dataset.id, {
          method: 'PATCH',
          body: JSON.stringify({
            name: fd.get('name'),
            feeCents: Math.round(Number(fd.get('fee')) * 100),
            active: fd.get('active') === 'on'
          })
        });
        say('Bairro atualizado.');
        loadZones();
      } catch (err) {
        say(err.message);
      }
    })
  );
  document.querySelectorAll('[data-delete-zone]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      if (!confirm('Excluir este bairro da lista de entrega?')) return;
      try {
        await api('/zones/' + btn.dataset.deleteZone, { method: 'DELETE' });
        say('Bairro excluído.');
        loadZones();
      } catch (e) {
        say(e.message);
      }
    })
  );
}
$('#zone-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.currentTarget);
  try {
    await api('/zones', {
      method: 'POST',
      body: JSON.stringify({
        name: fd.get('name'),
        feeCents: Math.round(Number(fd.get('fee')) * 100)
      })
    });
    e.currentTarget.reset();
    say('Bairro adicionado.');
    loadZones();
  } catch (err) {
    say(err.message);
  }
});
async function loadReviews() {
  const rows = await api('/reviews');
  $('#reviews-admin').innerHTML = rows.length
    ? rows
        .map(
          (r) =>
            `<article class="admin-review"><div><strong>${esc(r.customer_name)}</strong> <span class="stars">${'★'.repeat(r.rating)}</span><p>${esc(r.comment)}</p><small>${new Date(r.created_at).toLocaleString('pt-BR')} · ${r.approved ? 'Publicada' : 'Pendente'}</small></div><div class="review-actions">${r.approved ? '' : `<button class="button button-small button-primary" data-approve="${r.id}">Aprovar</button>`}<button class="button button-small button-danger" data-delete-review="${r.id}">Excluir</button></div></article>`
        )
        .join('')
    : '<p class="muted">Nenhuma avaliação recebida.</p>';
  document.querySelectorAll('[data-approve]').forEach((b) =>
    b.addEventListener('click', async () => {
      try {
        await api('/reviews/' + b.dataset.approve, {
          method: 'PATCH',
          body: JSON.stringify({ approved: true })
        });
        say('Avaliação aprovada.');
        loadReviews();
        loadStats();
      } catch (e) {
        say(e.message);
      }
    })
  );
  document.querySelectorAll('[data-delete-review]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (!confirm('Excluir esta avaliação?')) return;
      try {
        await api('/reviews/' + b.dataset.deleteReview, { method: 'DELETE' });
        loadReviews();
        loadStats();
      } catch (e) {
        say(e.message);
      }
    })
  );
}
async function loadReports() {
  const days = $('#report-days').value,
    [d, periods] = await Promise.all([
      api('/reports?days=' + days),
      api('/reports/periods')
    ]);
  const s = d.summary;
  const max = Math.max(1, ...d.daily.map((x) => Number(x.revenue)));
  $('#reports-content').innerHTML =
    `<h3>Resumo por período</h3><div class="report-stats">${periods.map((p) => `<article class="stat-card"><span>${esc(p.label)}</span><strong>${brl(p.revenue)}</strong><small>${p.orders} pedido(s) · ticket ${brl(p.average_ticket)}</small></article>`).join('')}</div><div class="report-stats"><article class="stat-card"><span>Faturamento no período</span><strong>${brl(s.revenue)}</strong></article><article class="stat-card"><span>Pedidos concluídos / ativos</span><strong>${s.orders}</strong></article><article class="stat-card"><span>Ticket médio</span><strong>${brl(s.average_ticket)}</strong></article></div><h3>Faturamento por dia</h3><div class="report-bars">${d.daily.length ? d.daily.map((x) => `<div class="report-bar-row"><span>${esc(x.day)}</span><div class="report-bar-track"><i style="width:${Math.max(2, (Number(x.revenue) / max) * 100)}%"></i></div><strong>${brl(x.revenue)}</strong><small>${x.orders} pedido(s)</small></div>`).join('') : '<p class="muted">Sem vendas no período selecionado.</p>'}</div><h3>Mais vendidos por tamanho</h3>${d.top.length ? `<ol class="top-items">${d.top.map((x) => `<li><span>${esc(x.item || 'Item')}</span><strong>${x.quantity} unidade(s)</strong></li>`).join('')}</ol>` : '<p class="muted">Ainda não há itens vendidos no período.</p>'}<h3>Complementos mais pedidos</h3>${(d.topOptions || []).length ? `<ol class="top-items">${d.topOptions.map((x) => `<li><span>${esc(x.name || 'Opção')} <small class="muted">${esc(optionCategoryLabel[x.category] || '')}</small></span><strong>${x.quantity} vez(es)</strong></li>`).join('')}</ol>` : '<p class="muted">Sem dados no período.</p>'}${peakHoursHtml(d.hours || [])}${weekdaysHtml(d.weekdays || [])}`;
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
async function loadCoupons() {
  const rows = await api('/coupons');
  $('#coupons-list').innerHTML = rows.length
    ? rows
        .map(
          (c) =>
            `<article class="coupon-row"><div><strong>${esc(c.code)}</strong><small>${c.discount_type === 'percent' ? `${c.discount_value}% de desconto` : `${brl(c.discount_value)} de desconto`} · mínimo ${brl(c.min_subtotal_cents)}</small></div><label class="mini-check"><input type="checkbox" data-coupon-active="${c.id}" ${c.active ? 'checked' : ''}> Ativo</label><button class="button button-small button-danger" data-delete-coupon="${c.id}">Excluir</button></article>`
        )
        .join('')
    : '<p class="muted">Nenhum cupom cadastrado.</p>';
  document.querySelectorAll('[data-coupon-active]').forEach((el) =>
    el.addEventListener('change', async () => {
      try {
        await api('/coupons/' + el.dataset.couponActive, {
          method: 'PATCH',
          body: JSON.stringify({ active: el.checked })
        });
        say('Status do cupom atualizado.');
      } catch (e) {
        say(e.message);
        el.checked = !el.checked;
      }
    })
  );
  document.querySelectorAll('[data-delete-coupon]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (!confirm('Excluir este cupom?')) return;
      try {
        await api('/coupons/' + b.dataset.deleteCoupon, { method: 'DELETE' });
        say('Cupom excluído.');
        loadCoupons();
      } catch (e) {
        say(e.message);
      }
    })
  );
}
$('#coupon-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.currentTarget,
    fd = new FormData(f),
    type = fd.get('discountType'),
    raw = Number(fd.get('discountValue')),
    minimum = Math.round(Number(fd.get('minSubtotal') || 0) * 100);
  try {
    await api('/coupons', {
      method: 'POST',
      body: JSON.stringify({
        code: fd.get('code'),
        discountType: type,
        discountValue:
          type === 'fixed' ? Math.round(raw * 100) : Math.round(raw),
        minSubtotalCents: minimum
      })
    });
    f.reset();
    f.elements.minSubtotal.value = '0';
    say('Cupom criado.');
    loadCoupons();
  } catch (err) {
    say(err.message);
  }
});
async function loadSettings() {
  const s = await api('/settings'),
    f = $('#settings-form');
  for (const key of [
    'store_name',
    'whatsapp_number',
    'opening_time',
    'closing_time',
    'minimum_schedule_minutes',
    'max_free_toppings',
    'combo_min_items',
    'combo_discount_percent',
    'estimated_minutes_min',
    'estimated_minutes_max'
  ])
    f.elements[key].value = s[key] || '';
  f.elements.manual_closed.checked = s.manual_closed === 'true';
  const days = (s.opening_days || '2,3,4,5,6,0').split(',');
  f.querySelectorAll('[type=checkbox][value]').forEach(
    (c) => (c.checked = days.includes(c.value))
  );
  await loadPauseState();
}
$('#settings-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.currentTarget,
    fd = new FormData(f),
    openingDays = [...f.querySelectorAll('[type=checkbox][value]:checked')].map(
      (c) => c.value
    );
  const body = {};
  for (const key of [
    'store_name',
    'whatsapp_number',
    'opening_time',
    'closing_time',
    'minimum_schedule_minutes',
    'max_free_toppings',
    'combo_min_items',
    'combo_discount_percent',
    'estimated_minutes_min',
    'estimated_minutes_max'
  ])
    body[key] = fd.get(key);
  body.manual_closed = f.elements.manual_closed.checked ? 'true' : 'false';
  body.opening_days = openingDays.join(',');
  try {
    await api('/settings', { method: 'PATCH', body: JSON.stringify(body) });
    say('Configurações salvas.');
    await loadStats();
    await loadPauseState();
  } catch (err) {
    say(err.message);
  }
});

async function loadAudit() {
  const rows = await api('/audit-logs?limit=150');
  $('#audit-content').innerHTML = rows.length
    ? `<table><thead><tr><th>Data</th><th>Administrador</th><th>Ação</th><th>Rota</th><th>Resultado</th><th>IP</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${new Date(r.created_at).toLocaleString('pt-BR')}</td><td>${esc(r.admin_email)}</td><td>${esc(r.action)}</td><td>${esc(r.route)}</td><td>${r.status_code}</td><td>${esc(r.ip_address || '—')}</td></tr>`).join('')}</tbody></table>`
    : '<p class="muted">Nenhuma ação registrada ainda.</p>';
}
$('#download-backup').addEventListener('click', async () => {
  try {
    const r = await fetch('/api/admin/backup', {
      headers: { Authorization: 'Bearer ' + token }
    });
    if (!r.ok) {
      const d = await r.json().catch(() => ({}));
      throw new Error(d.error || 'Não foi possível gerar o backup.');
    }
    const blob = await r.blob(),
      url = URL.createObjectURL(blob),
      a = document.createElement('a');
    a.href = url;
    a.download =
      'acai-da-roca-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    URL.revokeObjectURL(url);
    $('#backup-message').textContent =
      'Backup baixado. Guarde o arquivo em local seguro.';
  } catch (e) {
    $('#backup-message').textContent = e.message;
  }
});
$('#backup-file').addEventListener('change', (e) => {
  $('#restore-backup').disabled = !e.target.files?.[0];
  $('#backup-message').textContent = e.target.files?.[0]
    ? 'Arquivo selecionado. Clique em validar e restaurar.'
    : '';
});
$('#restore-backup').addEventListener('click', async () => {
  const file = $('#backup-file').files?.[0];
  if (!file) return;
  try {
    const backup = JSON.parse(await file.text());
    const check = await api('/backup/verify', {
      method: 'POST',
      body: JSON.stringify(backup)
    });
    if (!check.valid) throw new Error('Backup inválido.');
    const summary = Object.entries(check.counts)
      .map(([k, v]) => `${k}: ${v}`)
      .join('\n');
    if (
      !confirm(
        `Backup válido (${new Date(check.createdAt).toLocaleString('pt-BR')}).\n\n${summary}\n\nA restauração substituirá os dados atuais. Deseja continuar?`
      )
    )
      return;
    const restored = await api('/backup/restore', {
      method: 'POST',
      body: JSON.stringify({ ...backup, confirmRestore: true })
    });
    $('#backup-message').textContent = restored.message;
    $('#backup-file').value = '';
    $('#restore-backup').disabled = true;
    logout();
  } catch (e) {
    $('#backup-message').textContent = e.message;
  }
});

if (token) showDashboard();

// ===== Aviso sonoro de novo pedido =====
function paintSound() {
  const b = $('#sound-toggle');
  b.textContent = soundOn ? '🔔 Som: ligado' : '🔕 Som: desligado';
  b.setAttribute('aria-pressed', String(soundOn));
}
function unlockAudio() {
  try {
    audioCtx =
      audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch {}
}
function playAlert() {
  unlockAudio();
  if (!audioCtx || audioCtx.state !== 'running') return false;
  const t0 = audioCtx.currentTime;
  [
    [880, 0],
    [1175, 0.24],
    [880, 0.55],
    [1175, 0.79]
  ].forEach(([freq, delay]) => {
    const o = audioCtx.createOscillator(),
      g = audioCtx.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0 + delay);
    g.gain.exponentialRampToValueAtTime(0.35, t0 + delay + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + delay + 0.2);
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start(t0 + delay);
    o.stop(t0 + delay + 0.22);
  });
  return true;
}
['pointerdown', 'keydown'].forEach((ev) =>
  document.addEventListener(ev, unlockAudio)
);
$('#sound-toggle').addEventListener('click', () => {
  soundOn = !soundOn;
  localStorage.setItem('acaiAdminSound', soundOn ? '1' : '0');
  paintSound();
  if (soundOn) {
    unlockAudio();
    setTimeout(() => {
      playAlert();
      say('Som de novos pedidos ligado.');
    }, 60);
  } else say('Som de novos pedidos desligado.');
});
function flashTitle(text) {
  const base = document.title.replace(/^🔔 Novo pedido! · /, '');
  if (flashTimer) clearInterval(flashTimer);
  let on = true;
  document.title = `${text} · ${base}`;
  flashTimer = setInterval(() => {
    document.title = on ? base : `${text} · ${base}`;
    on = !on;
  }, 1000);
  const stop = () => {
    if (document.hidden) return;
    clearInterval(flashTimer);
    flashTimer = null;
    document.title = base;
    document.removeEventListener('visibilitychange', stop);
    window.removeEventListener('focus', stop);
  };
  document.addEventListener('visibilitychange', stop);
  window.addEventListener('focus', stop);
}
function detectNewOrder(s) {
  if (typeof s.latestOrderId !== 'number') return;
  if (lastOrderId !== null && s.latestOrderId > lastOrderId) {
    const played = soundOn ? playAlert() : true;
    say(
      soundOn && !played
        ? '🔔 Novo pedido recebido! Clique em qualquer lugar da página para liberar o som.'
        : '🔔 Novo pedido recebido!'
    );
    if (document.hidden) flashTitle('🔔 Novo pedido!');
    if (currentTab === 'orders') loadOrders(true).catch(() => {});
  }
  lastOrderId = s.latestOrderId;
}
paintSound();

// ===== Tema do painel (compartilha a escolha com o site) =====
const adminThemeQuery = window.matchMedia('(prefers-color-scheme: dark)'),
  themeOrder = ['auto', 'light', 'dark'],
  themeLabels = {
    auto: '🌓 Tema: automático',
    light: '☀️ Tema: claro',
    dark: '🌙 Tema: escuro'
  };
function adminThemePref() {
  try {
    const t = localStorage.getItem('acaiTheme');
    return themeOrder.includes(t) ? t : 'auto';
  } catch {
    return 'auto';
  }
}
function applyAdminTheme(pref, persist) {
  document.documentElement.dataset.theme =
    pref === 'dark' || (pref === 'auto' && adminThemeQuery.matches)
      ? 'dark'
      : 'light';
  $('#admin-theme').textContent = themeLabels[pref];
  if (persist) {
    try {
      localStorage.setItem('acaiTheme', pref);
    } catch {}
  }
}
$('#admin-theme').addEventListener('click', () =>
  applyAdminTheme(
    themeOrder[(themeOrder.indexOf(adminThemePref()) + 1) % 3],
    true
  )
);
(adminThemeQuery.addEventListener
  ? adminThemeQuery.addEventListener.bind(adminThemeQuery, 'change')
  : adminThemeQuery.addListener.bind(adminThemeQuery))(() => {
  if (adminThemePref() === 'auto') applyAdminTheme('auto', false);
});
applyAdminTheme(adminThemePref(), false);

// ===== Clientes e redefinição de senha =====
async function loadCustomers() {
  const q = $('#customer-search').value.trim();
  const rows = await api(
    '/customers' + (q ? '?q=' + encodeURIComponent(q) : '')
  );
  $('#customers-list').innerHTML = rows.length
    ? rows
        .map(
          (c) =>
            `<div class="customer-admin-row"><div><strong>${esc(c.name)}</strong><small>${esc(c.phone)} · cliente desde ${new Date(c.created_at).toLocaleDateString('pt-BR')}${c.must_change_password ? ' · aguardando nova senha' : ''}</small></div><button class="button button-small button-outline" type="button" data-reset-customer="${c.id}" data-name="${esc(c.name)}" data-phone="${esc(c.phone)}">Redefinir senha</button></div>`
        )
        .join('')
    : '<p class="muted">Nenhum cliente encontrado.</p>';
  document
    .querySelectorAll('[data-reset-customer]')
    .forEach((b) =>
      b.addEventListener('click', () =>
        resetCustomerPassword(
          b.dataset.resetCustomer,
          b.dataset.name,
          b.dataset.phone
        )
      )
    );
}
$('#customer-search-form').addEventListener('submit', (e) => {
  e.preventDefault();
  $('#temp-password-area').innerHTML = '';
  loadCustomers().catch((err) => say(err.message));
});
async function resetCustomerPassword(id, name, phone) {
  if (
    !confirm(
      `Gerar uma senha temporária para ${name}? A senha atual dessa conta deixará de funcionar.`
    )
  )
    return;
  try {
    const r = await api(`/customers/${id}/reset-password`, { method: 'POST' });
    const digits = String(r.phone || phone).replace(/\D/g, '');
    const wa = `https://wa.me/${digits.length <= 11 ? '55' + digits : digits}?text=${encodeURIComponent(`Olá, ${r.name}! Sua senha temporária no site do Açaí da Roça é: ${r.temporaryPassword}\nAo entrar, o site vai pedir para você criar uma nova senha.`)}`;
    $('#temp-password-area').innerHTML =
      `<div class="temp-password-box"><strong>Senha temporária de ${esc(r.name)}</strong><br><code>${esc(r.temporaryPassword)}</code><p class="muted">Anote ou envie agora: esta senha não será mostrada novamente. O cliente criará uma nova senha ao entrar.</p><div class="temp-password-actions"><button class="button button-small button-primary" type="button" id="copy-temp-password">Copiar senha</button><a class="button button-small button-green" target="_blank" rel="noopener noreferrer" href="${wa}">Enviar pelo WhatsApp</a></div></div>`;
    $('#copy-temp-password').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(r.temporaryPassword);
        say('Senha copiada.');
      } catch {
        say(
          'Não foi possível copiar automaticamente. Selecione e copie a senha manualmente.'
        );
      }
    });
    $('#temp-password-area').scrollIntoView({
      behavior: 'smooth',
      block: 'nearest'
    });
    loadCustomers().catch(() => {});
  } catch (err) {
    say(err.message);
  }
}
