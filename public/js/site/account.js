// Conta do cliente: login, cadastro, perfil e senha.
// Conta do cliente: celular + senha. Pedidos anteriores não são associados automaticamente.
function setAccountView(signedIn) {
  $('#account-signed-out').classList.toggle('hidden', signedIn);
  $('#account-signed-in').classList.toggle('hidden', !signedIn);
}
function customerMessage(id, text, error = false) {
  const el = $(id);
  if (el) {
    el.textContent = text;
    el.classList.toggle('error-message', error);
    el.classList.toggle('is-success', !!text && !error);
  }
}
var mustChangeShown = false;
async function loadCustomerAccount({ throwOnError = false } = {}) {
  try {
    const data = await api('/customers/me');
    setAccountView(true);
    applyAuthUI(data.customer, data.loyaltyBalance);
    const greeting = $('#customer-greeting'),
      phoneDisplay = $('#customer-phone-display');
    if (greeting) greeting.textContent = `Olá, ${data.customer.name}!`;
    if (phoneDisplay) phoneDisplay.textContent = data.customer.phone;
    const profileForm = $('#customer-profile-form');
    const profileName = profileForm?.querySelector('[name=name]'),
      profilePhone = profileForm?.querySelector('[name=phone]');
    if (profileName) profileName.value = data.customer.name;
    if (profilePhone) profilePhone.value = data.customer.phone;
    if (profileForm) profileForm.dataset.phone = data.customer.phone;
    const checkoutPhone = $('#checkout-form [name=phone]'),
      checkoutName = $('#checkout-form [name=customerName]');
    if (checkoutPhone) checkoutPhone.value = data.customer.phone;
    if (checkoutName) checkoutName.value = data.customer.name;
    if (data.mustChangePassword && !mustChangeShown) {
      mustChangeShown = true;
      promptPasswordChange();
    }
  } catch (err) {
    localStorage.removeItem('acaiCustomerToken');
    setAccountView(false);
    applyAuthUI(null);
    if (throwOnError) throw err;
    return;
  }
  loadCustomerOrders();
  loadCustomerCoupons();
  loadFavorites();
}
async function loadCustomerOrders() {
  const list = $('#customer-orders-list');
  try {
    const result = await api('/customers/me/orders');
    list.innerHTML = result.orders.length
      ? result.orders
          .map(
            (o) =>
              `<article class="customer-order-card"><div class="tracking-top"><div><small>${new Date(o.created_at).toLocaleString('pt-BR')}</small><h4>${esc(o.order_code)}</h4></div><span class="status status-${esc(o.status)}">${esc(statusLabelFor(o))}</span></div><p>${(o.items || []).map((i) => `${i.quantity}× ${esc(i.product || 'Açaí tradicional')} (${esc(i.size)})${i.halfIceCream ? ' — 🍦 ' + esc(halfLabel(i.halfIceCream)) : ''}${i.options?.length ? ' — ' + i.options.map((x) => esc(x.name) + (Number(x.layers) > 1 ? ` (${Number(x.layers)} camadas)` : '')).join(', ') : ''}`).join('<br>')}</p>${Number(o.spoon_quantity) > 0 ? `<p class="muted">🥄 ${o.spoon_quantity} ${Number(o.spoon_quantity) === 1 ? 'colher' : 'colheres'}</p>` : ''}<strong>${brl(o.total_cents)}</strong><button type="button" class="button button-outline customer-track-order" data-order-code="${esc(o.order_code)}" data-order-phone="${esc(o.customer_phone)}">Acompanhar pedido</button></article>`
          )
          .join('')
      : '<p class="muted">Você ainda não tem pedidos associados à sua conta. Faça um pedido enquanto estiver conectado e ele aparecerá aqui.</p>';
    customerMessage('#customer-orders-message', '');
  } catch (err) {
    if (!list.querySelector('.customer-order-card'))
      list.innerHTML =
        '<p class="muted">Não foi possível carregar seus pedidos agora.</p>';
  }
}
function promptPasswordChange() {
  openSettings();
  const f = $('#customer-password-form');
  const d = f.closest('details');
  if (d) d.open = true;
  customerMessage(
    '#customer-password-message',
    'Você entrou com uma senha temporária. Crie uma nova senha para proteger sua conta.',
    true
  );
}
$('#customer-login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const submitButton = form.querySelector('[type="submit"]');
  if (submitButton.disabled) return;
  const originalButtonText = submitButton.textContent;
  submitButton.disabled = true;
  submitButton.textContent = 'Entrando…';
  const fd = new FormData(form);
  customerMessage('#customer-login-message', 'Verificando seus dados…');
  try {
    const data = await api('/customers/login', {
      method: 'POST',
      body: JSON.stringify({
        phone: fd.get('phone'),
        password: fd.get('password')
      })
    });
    if (typeof data.token !== 'string' || !data.token.trim())
      throw new Error('Não foi possível iniciar sua sessão. Tente novamente.');
    localStorage.setItem('acaiCustomerToken', data.token);
    await loadCustomerAccount({ throwOnError: true });
    if (localStorage.getItem('acaiCustomerToken') !== data.token)
      throw new Error('Sua sessão não foi confirmada. Entre novamente.');
    form.reset();
    window.location.assign('/#cardapio');
  } catch (err) {
    localStorage.removeItem('acaiCustomerToken');
    const message =
      err?.name === 'ApiNetworkError'
        ? 'Não foi possível conectar ao site. Confira sua internet e tente novamente.'
        : err instanceof TypeError
          ? 'Não foi possível concluir sua entrada. Atualize a página e tente novamente.'
          : err.message ||
            'Não foi possível entrar. Confira seus dados e tente novamente.';
    customerMessage('#customer-login-message', message, true);
    submitButton.disabled = false;
    submitButton.textContent = originalButtonText;
  }
});
$('#customer-register-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const fd = new FormData(form);
  customerMessage('#customer-register-message', 'Criando sua conta…');
  try {
    const data = await api('/customers/register', {
      method: 'POST',
      body: JSON.stringify({
        name: fd.get('name'),
        phone: fd.get('phone'),
        password: fd.get('password')
      })
    });
    localStorage.setItem('acaiCustomerToken', data.token);
    form.reset();
    customerMessage('#customer-register-message', '');
    await loadCustomerAccount();
    showWelcomeCoupon(data.welcomeCoupon);
    scrollRespectingMotion($('#minha-conta'), { behavior: 'smooth' });
  } catch (err) {
    customerMessage('#customer-register-message', err.message, true);
  }
});
function doLogout() {
  hideWelcomeCoupon();
  resetCustomerCoupons();
  localStorage.removeItem('acaiCustomerToken');
  localStorage.removeItem('acaiOrderStatuses');
  setAccountView(false);
  applyAuthUI(null);
  customerMessage('#customer-login-message', 'Você saiu da sua conta.');
}
$('#customer-logout').addEventListener('click', doLogout);
$('#customer-profile-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.currentTarget),
    form = e.currentTarget;
  customerMessage('#customer-profile-message', 'Salvando…');
  try {
    const body = { name: fd.get('name'), phone: fd.get('phone') };
    const changedPhone =
      String(fd.get('phone') || '').replace(/\D/g, '') !==
      String(form.dataset.phone || '').replace(/\D/g, '');
    if (changedPhone) body.currentPassword = fd.get('currentPassword') || '';
    await api('/customers/me', { method: 'PATCH', body: JSON.stringify(body) });
    form.querySelector('[name=currentPassword]').value = '';
    $('#profile-password-label').classList.add('hidden');
    customerMessage('#customer-profile-message', 'Dados atualizados.');
    await loadCustomerAccount();
  } catch (err) {
    customerMessage('#customer-profile-message', err.message, true);
  }
});
$('#customer-password-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget,
    fd = new FormData(form);
  try {
    const data = await api('/customers/me/password', {
      method: 'POST',
      body: JSON.stringify({
        currentPassword: fd.get('currentPassword'),
        newPassword: fd.get('newPassword')
      })
    });
    customerMessage('#customer-password-message', data.message);
    form.reset();
  } catch (err) {
    customerMessage('#customer-password-message', err.message, true);
  }
});
document.addEventListener('click', (e) => {
  const b = e.target.closest('.customer-track-order');
  if (!b) return;
  $('#tracking-form [name=code]').value = b.dataset.orderCode;
  $('#tracking-form [name=phone]').value = b.dataset.orderPhone;
  $('#tracking-form').requestSubmit();
  scrollRespectingMotion($('#acompanhar'), { behavior: 'smooth' });
});

// Cupom de boas-vindas: aviso mostrado logo após o cadastro (o cupom em si fica em "Meus cupons").
var welcomeCouponCode = '';
function showWelcomeCoupon(coupon) {
  if (!coupon || !coupon.code) return;
  welcomeCouponCode = String(coupon.code);
  $('#welcome-coupon-text').textContent =
    `Sua conta foi criada e você ganhou ${Number(coupon.percent) || 5}% de desconto na primeira compra. O cupom é só seu e vale uma vez.`;
  $('#welcome-coupon-code').textContent = welcomeCouponCode;
  customerMessage('#welcome-coupon-message', '');
  $('#welcome-coupon-banner').classList.remove('hidden');
}
function hideWelcomeCoupon() {
  welcomeCouponCode = '';
  $('#welcome-coupon-banner').classList.add('hidden');
  customerMessage('#welcome-coupon-message', '');
}
// Coloca o código no campo de cupom do pedido e, se já há itens no carrinho, aplica na hora.
function useCouponInOrder(code, messageSelector) {
  const field = $('#coupon-code');
  field.value = String(code || '').toUpperCase();
  field.dispatchEvent(new Event('input'));
  if (cart.length) {
    $('#apply-coupon').click();
    customerMessage(messageSelector, 'Cupom colocado no seu pedido.');
  } else {
    customerMessage(
      messageSelector,
      'Cupom guardado no campo do pedido. Escolha seu açaí e toque em "Aplicar cupom".'
    );
  }
  scrollRespectingMotion($('#cardapio'), { behavior: 'smooth' });
}
async function copyCouponCode(code, messageSelector) {
  try {
    await navigator.clipboard.writeText(code);
    customerMessage(messageSelector, 'Código copiado.');
  } catch {
    customerMessage(
      messageSelector,
      `Não consegui copiar sozinho. Seu código é ${code}.`,
      true
    );
  }
}
$('#welcome-coupon-close').addEventListener('click', hideWelcomeCoupon);
$('#welcome-coupon-copy').addEventListener('click', () =>
  copyCouponCode(welcomeCouponCode, '#welcome-coupon-message')
);
$('#welcome-coupon-use').addEventListener('click', () =>
  useCouponInOrder(welcomeCouponCode, '#welcome-coupon-message')
);

// ===== Meus cupons =====
var couponsSnapshot = '';
const couponStatusInfo = {
  available: { label: 'Disponível', cls: 'coupon-available' },
  used: { label: 'Já usado', cls: 'coupon-used' },
  inactive: { label: 'Indisponível', cls: 'coupon-inactive' }
};
function resetCustomerCoupons() {
  couponsSnapshot = '';
  const list = $('#coupons-list');
  if (list) list.innerHTML = '<p class="muted">Carregando cupons…</p>';
  customerMessage('#coupons-message', '');
}
function renderCustomerCoupons(coupons) {
  const list = $('#coupons-list');
  if (!coupons.length) {
    list.innerHTML =
      '<p class="muted">Você não tem cupons no momento. O cupom de boas-vindas (5% na primeira compra) é entregue a quem cria a conta antes de fazer o primeiro pedido.</p>';
    return;
  }
  list.innerHTML = coupons
    .map((c) => {
      const info = couponStatusInfo[c.status] || couponStatusInfo.inactive;
      const percent = Number(c.percent) || 0;
      const usedOn =
        c.status === 'used' && c.usedAt
          ? ` em ${new Date(c.usedAt).toLocaleDateString('pt-BR')}`
          : '';
      const note =
        c.status === 'available'
          ? `${percent}% de desconto na sua primeira compra (uso único, não vale sobre a entrega).`
          : c.status === 'used'
            ? `Cupom usado${usedOn}. Se o pedido for cancelado, o cupom volta para você automaticamente.`
            : 'Este cupom não está disponível no momento. Fale com a loja se tiver dúvidas.';
      const actions =
        c.status === 'available'
          ? `<div class="coupon-actions"><button type="button" class="button button-outline button-small" data-coupon-copy="${esc(c.code)}">Copiar código</button><button type="button" class="button button-green button-small" data-coupon-use="${esc(c.code)}">Usar no pedido</button></div>`
          : '';
      return `<article class="coupon-card ${info.cls}"><div class="coupon-card-top"><code>${esc(c.code)}</code><span class="coupon-badge">${info.label}</span></div><p class="muted">${note}</p>${actions}</article>`;
    })
    .join('');
}
async function loadCustomerCoupons() {
  const list = $('#coupons-list');
  if (!list) return;
  try {
    const r = await api('/customers/me/coupons');
    const coupons = r.coupons || [];
    const snap = JSON.stringify(coupons);
    if (snap === couponsSnapshot) return;
    couponsSnapshot = snap;
    renderCustomerCoupons(coupons);
  } catch {
    if (!couponsSnapshot)
      list.innerHTML =
        '<p class="muted">Não foi possível carregar seus cupons agora.</p>';
  }
}
document.addEventListener('click', (e) => {
  const copy = e.target.closest('[data-coupon-copy]'),
    use = e.target.closest('[data-coupon-use]');
  if (copy) copyCouponCode(copy.dataset.couponCopy, '#coupons-message');
  else if (use) useCouponInOrder(use.dataset.couponUse, '#coupons-message');
});
