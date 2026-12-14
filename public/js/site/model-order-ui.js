// Pedido em página única, no estilo do modo rápido (/rapido): escolher, adicionar,
// conferir o pedido e preencher dados, bairro e pagamento descendo a página.
// Preço, cupom, Pix e envio reaproveitam as regras que já existiam.
(() => {
  const root = () => document.querySelector('#model-order');
  const DETAILS_KEY = 'acaiCustomerDetails';
  const FAVORITES_KEY = 'acaiModelFavorites';
  const PIX_CONFIRMATION_KEY = 'acaiPendingPixConfirmation';
  const COMBO_DRAFT_KEY = 'acaiComboDraft';
  const MAX_LAYERS = 20;
  const LAYER_DISCOUNT_CENTS = 100;
  let pixCountdownTimer = null;
  let lastOverlayKey = '';
  const state = {
    store: null,
    menu: null,
    products: [],
    zones: [],
    schedule: [],
    scheduleLoaded: false,
    scheduleValue: '',
    cartRevision: 0,
    category: 'Açaí Tradicional',
    active: null,
    cart: [],
    favorites: [],
    draft: null,
    drawer: false,
    checkout: false,
    step: 0,
    customerName: '',
    phone: '',
    address: '',
    notes: '',
    payment: 'Pix',
    needsChange: '',
    changeFor: '',
    pixConfirmation: null,
    spoons: 0,
    coupon: '',
    couponDraft: '',
    couponData: null,
    delivery: 'delivery',
    zoneId: '',
    toast: '',
    submitting: false,
    rememberDetails: true
  };
  const money = (cents) =>
    (Number(cents || 0) / 100).toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL'
    });
  const esc = (value) =>
    String(value ?? '').replace(
      /[&<>"']/g,
      (c) =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;'
        })[c]
    );
  const typeName = (type) =>
    type === 'traditional'
      ? 'Açaí Tradicional'
      : type === 'ice_cream'
        ? 'Sorvetes'
        : 'Açaís Trufados';
  const imageFor = (product) => {
    const source =
      product?.image_url ||
      (product?.type === 'traditional'
        ? '/images/acai-tradicional.webp'
        : '/images/ninho-trufado-chocolate.webp');
    const normalizedName = String(product?.name || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLocaleLowerCase('pt-BR');
    const galleryPhotos = [
      {
        match: 'acai tradicional',
        image: '/images/acai-tradicional-cliente.webp'
      },
      {
        match: 'ninho com brigadeiro e nutella',
        image: '/images/acai-ninho-brigadeiro.webp'
      },
      {
        match: 'brigadeiro e nutella com maracuja',
        image: '/images/acai-ninho-tropical.webp'
      },
      {
        match: 'brigadeiro com nutella e pacoca',
        image: '/images/acai-ninho-dourado.webp'
      },
      { match: 'pistache', image: '/images/sorvete-pistache-copo-card.webp' },
      { match: 'flocos', image: '/images/sorvete-flocos-copo-card.webp' },
      {
        match: 'ninho trufado',
        image: '/images/sorvete-ninho-trufado-copo-card.webp'
      },
      {
        match: 'morango com chocolate',
        image: '/images/acai-morango-proibido.webp'
      },
      { match: 'ninho com morango', image: '/images/acai-doce-tentacao.webp' },
      {
        match: 'ninho com amendoim',
        image: '/images/acai-pecado-de-amendoim.webp'
      },
      { match: 'ninho com pacoca', image: '/images/acai-ninho-dourado.webp' },
      { match: 'maracuja', image: '/images/acai-ninho-tropical.webp' },
      { match: 'pacoca', image: '/images/acai-ninho-dourado.webp' },
      {
        match: 'brigadeiro e nutella',
        image: '/images/acai-ninho-brigadeiro.webp'
      },
      {
        match: 'brigadeiro com nutella',
        image: '/images/acai-ninho-brigadeiro.webp'
      }
    ];
    const galleryPhoto = galleryPhotos.find((item) =>
      normalizedName.includes(item.match)
    );
    if (galleryPhoto) return galleryPhoto.image;
    if (product?.type === 'traditional')
      return '/images/acai-tradicional-cliente.webp';
    try {
      const url = new URL(source, window.location.origin);
      if (
        normalizedName === 'ninho com chocolate' &&
        url.origin === window.location.origin &&
        [
          '/images/ninho-trufado-chocolate.webp',
          '/images/ninho-trufado-chocolate-640.webp'
        ].includes(url.pathname)
      )
        return '/images/acai-ninho-brigadeiro.webp';
      if (
        url.origin === window.location.origin &&
        url.pathname === '/images/ninho-trufado-chocolate.webp'
      ) {
        url.pathname = '/images/ninho-trufado-chocolate-640.webp';
        return `${url.pathname}${url.search}${url.hash}`;
      }
    } catch {}
    return source;
  };
  const optionsBy = (category) =>
    state.menu?.options?.filter((o) => o.category === category) || [];
  const optionById = (id) =>
    state.menu?.options?.find((o) => Number(o.id) === Number(id));
  const productSize = (p, id) =>
    p?.sizes?.find((s) => Number(s.id) === Number(id));
  const selectedProduct = () =>
    state.products.find(
      (p) => String(p.id) === String(state.active?.productId)
    );
  const iceCreamProducts = () =>
    state.products.filter(
      (p) => p.type === 'ice_cream' && p.sizes?.some((size) => !size.soldOut)
    );
  const iceCreamById = (id) =>
    iceCreamProducts().find((p) => Number(p.id) === Number(id));
  const iceFlavorName = (name) =>
    String(name || '').replace(/^Sorvete de\s+/i, '');
  const halfIceCreamName = (id) => {
    const flavor = iceCreamById(id);
    return flavor ? `½ açaí + ½ sorvete de ${iceFlavorName(flavor.name)}` : '';
  };
  const cartCount = () =>
    state.cart.reduce((n, i) => n + Number(i.quantity || 0), 0);
  const itemTotal = (item) =>
    Number(item.unitPriceCents || 0) * Number(item.quantity || 0);
  const isPaidOption = (option) => Number(option?.price) > 0;
  const layerPrice = (priceCents, layers = 1) => {
    const base = Math.max(0, Number(priceCents) || 0);
    const count = Math.max(
      1,
      Math.min(MAX_LAYERS, Math.trunc(Number(layers) || 1))
    );
    return base + (count - 1) * Math.max(0, base - LAYER_DISCOUNT_CENTS);
  };
  const layerCount = (layers, id) =>
    Math.max(1, Math.min(MAX_LAYERS, Math.trunc(Number(layers?.[id]) || 1)));
  const allDraftIds = (draft) => [
    ...new Set([
      ...(draft?.optionIds || []),
      ...(draft?.sauceId ? [Number(draft.sauceId)] : [])
    ])
  ];
  function persistCart() {
    state.cartRevision++;
    state.coupon = '';
    state.couponData = null;
    try {
      if (state.cart.length)
        localStorage.setItem('acaiModelCart', JSON.stringify(state.cart));
      else localStorage.removeItem('acaiModelCart');
    } catch {}
  }
  function persistFavorites() {
    try {
      localStorage.setItem(
        FAVORITES_KEY,
        JSON.stringify(state.favorites.slice(0, 20))
      );
    } catch {
      toast('Não foi possível salvar seus favoritos neste navegador.');
    }
  }
  const subtotal = () => state.cart.reduce((n, i) => n + itemTotal(i), 0);
  const selectedZone = () =>
    state.zones.find((z) => String(z.id) === String(state.zoneId));
  const comboDiscountCents = () => {
    const serverDiscount = Number(state.couponData?.comboDiscountCents);
    if (Number.isInteger(serverDiscount) && serverDiscount >= 0)
      return serverDiscount;
    const minimum = Number(state.store?.comboMinItems ?? 2);
    const configuredPercent = Number(state.store?.comboDiscountPercent ?? 5);
    const percent = Number.isFinite(configuredPercent)
      ? Math.min(50, Math.max(0, configuredPercent))
      : 0;
    const eligible = state.cart.filter((item) => item.type !== 'combo');
    const eligibleCount = eligible.reduce(
      (sum, item) => sum + Number(item.quantity || 0),
      0
    );
    const eligibleSubtotal = eligible.reduce(
      (sum, item) => sum + itemTotal(item),
      0
    );
    if (!Number.isInteger(minimum) || eligibleCount < minimum || percent <= 0)
      return 0;
    return Math.floor((eligibleSubtotal * percent) / 100);
  };
  const productsPaidCents = () =>
    Math.max(
      0,
      subtotal() -
        comboDiscountCents() -
        Number(state.couponData?.discountCents || 0)
    );
  const freeDeliveryApplies = () => {
    const minimum = Number(state.store?.freeDeliveryMinCents || 0);
    return minimum > 0 && productsPaidCents() >= minimum;
  };
  const deliveryFeeForZone = (zone) =>
    freeDeliveryApplies() ? 0 : Number(zone?.fee || 0);
  const deliveryFeeLabelForZone = (zone) => {
    const fee = deliveryFeeForZone(zone);
    const surcharge = Number(zone?.cupSurcharge || 0);
    if (fee) return money(fee);
    return surcharge ? `Grátis + ${money(surcharge)}/copo` : 'Grátis';
  };
  // Copos do pedido: item avulso conta a quantidade; combo conta um por copo do combo.
  const cupCount = () =>
    state.cart.reduce(
      (sum, item) =>
        sum +
        (item.type === 'combo'
          ? (item.slots || []).length
          : Number(item.quantity || 0)),
      0
    );
  const cupSurchargePerCup = () =>
    state.delivery === 'pickup' ? 0 : Number(selectedZone()?.cupSurcharge || 0);
  const cupSurcharge = () => cupCount() * cupSurchargePerCup();
  const deliveryFee = () => {
    if (state.delivery === 'pickup' || !state.cart.length || !selectedZone())
      return 0;
    return deliveryFeeForZone(selectedZone());
  };
  const deliveryLabel = () => {
    if (state.delivery === 'pickup') return '—';
    if (!selectedZone()) return 'Escolha o bairro';
    return deliveryFee()
      ? money(deliveryFee())
      : `${esc(selectedZone().name || 'Entrega')} · Grátis`;
  };
  const total = () =>
    Math.max(
      0,
      productsPaidCents() +
        deliveryFee() +
        cupSurcharge() +
        Number(state.spoons || 0) * Number(state.store?.spoonPriceCents || 10)
    );
  const visibleProducts = () =>
    state.category === 'Todos'
      ? state.products
      : state.products.filter((p) => typeName(p.type) === state.category);
  function optionSummary(ids = [], layers = {}) {
    return ids
      .map((id) => {
        const option = optionById(id);
        const name = option?.name || '';
        const count = layerCount(layers, id);
        return name ? `${name}${count > 1 ? ` (${count} camadas)` : ''}` : '';
      })
      .filter(Boolean)
      .join(', ');
  }

  const CATEGORIES = () => [
    'Açaí Tradicional',
    ...(state.products.some((p) => p.type === 'truffled')
      ? ['Açaís Trufados']
      : []),
    ...(state.products.some((p) => p.type === 'ice_cream') ? ['Sorvetes'] : []),
    ...(state.menu?.combos?.length ? ['Combos'] : []),
    'Favoritos'
  ];
  function shell() {
    const bigFont = document.documentElement.dataset.fontScale === 'xlarge';
    return `<div class="model-order-head"><div><span class="model-eyebrow">PEDIDO FÁCIL</span><h2>Faça seu pedido</h2><p>É só descer a página: escolha, adicione e no fim coloque seu nome, o bairro e a forma de pagamento.</p></div></div><div class="model-help"><p><strong>Não precisa criar conta para pedir.</strong> A conta é só para desconto e histórico.</p><button type="button" class="model-font-toggle" data-model-font-toggle aria-pressed="${bigFont}">${bigFont ? 'A Letra normal' : 'A+ Letra maior'}</button></div><div class="model-tabs" role="tablist" aria-label="Categorias do cardápio"></div><div id="model-page"><p class="model-empty" role="status">Carregando cardápio…</p></div><div class="model-overlay" id="model-overlay"></div><div class="model-sticky hidden" id="model-sticky"></div><div class="model-toast" id="model-toast" role="status" aria-live="polite"></div>`;
  }
  function scrollToId(id) {
    document
      .getElementById(id)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function freshDraft(sizeId = null) {
    return {
      sizeId,
      optionIds: [],
      optionLayers: {},
      quantity: 1,
      note: '',
      sauceId: null,
      favoriteName: '',
      halfIceCreamId: null,
      halfIceCream: false,
      mousseOptionId: null
    };
  }
  // Categoria com um produto só (açaí tradicional) já entra escolhido,
  // igual ao modo rápido: a pessoa só precisa tocar no tamanho.
  function selectCategory(category) {
    state.category = category;
    state.active = null;
    state.draft = null;
    const products = state.products.filter(
      (p) => typeName(p.type) === category
    );
    if (products.length === 1) {
      state.active = { productId: products[0].id };
      state.draft = freshDraft();
    }
  }
  function productCard(product) {
    const size = product.sizes.find((s) => !s.soldOut) || product.sizes[0];
    const available = product.sizes.some((s) => !s.soldOut);
    const imageClass =
      product.type === 'traditional'
        ? 'model-traditional-card'
        : product.type === 'ice_cream'
          ? 'model-ice-cream-card'
          : '';
    return `<article class="model-product-card ${imageClass} ${available ? '' : 'is-unavailable'}" ${available ? `data-model-open="${esc(product.id)}"` : ''}><div class="model-product-photo"><img src="${esc(imageFor(product))}" alt="${esc(product.name)}" loading="lazy" decoding="async"><span>${esc(typeName(product.type))}</span></div><div class="model-product-info"><h3>${esc(product.name)}</h3><p>${esc(product.description || 'Uma combinação cremosa e irresistível.')}</p>${available ? '' : '<p class="model-unavailable-message" role="status">Indisponível no momento</p>'}<div class="model-product-bottom"><strong>${available ? `A partir de<br>${money(size?.price)}` : 'Sem tamanhos disponíveis'}</strong><button type="button" class="model-add" data-model-open="${esc(product.id)}" ${available ? '' : 'disabled aria-disabled="true"'}>${available ? 'Pedir este ›' : 'Indisponível'}</button></div></div></article>`;
  }
  function comboCard(combo) {
    return `<article class="model-product-card" data-model-combo="${esc(combo.id)}"><div class="model-product-photo"><img src="${esc(combo.image_url || '/images/acai-tradicional-cliente.webp')}" alt="${esc(combo.name)}" loading="lazy"><span>Combo</span></div><div class="model-product-info"><h3>${esc(combo.name)}</h3><p>${esc(combo.description || 'Monte cada açaí do seu jeito.')}</p><div class="model-product-bottom"><strong>${money(combo.priceCents)}</strong><button type="button" class="model-add" data-model-combo="${esc(combo.id)}">Pedir este combo ›</button></div></div></article>`;
  }
  function favoriteCard(favorite) {
    const product = state.products.find(
      (p) => String(p.id) === String(favorite.productId)
    );
    const size = productSize(product, favorite.sizeId);
    const missingOption = [
      ...(favorite.optionIds || []),
      ...(favorite.sauceId ? [favorite.sauceId] : [])
    ].some((id) => !optionById(id));
    const halfName = favorite.halfIceCreamId
      ? halfIceCreamName(favorite.halfIceCreamId)
      : '';
    const invalidHalf =
      Boolean(favorite.halfIceCreamId) &&
      (product?.type !== 'traditional' || !halfName);
    const unavailable =
      !product || !size || size.soldOut || missingOption || invalidHalf;
    const summary = [
      product?.name || 'Produto indisponível',
      size?.name || '',
      halfName,
      optionSummary(
        [
          ...(favorite.optionIds || []),
          ...(favorite.sauceId ? [Number(favorite.sauceId)] : [])
        ],
        favorite.optionLayers || {}
      ),
      favorite.note ? `Obs.: ${favorite.note}` : ''
    ]
      .filter(Boolean)
      .join(' · ');
    return `<article class="model-favorite-card"><div class="model-favorite-copy"><span class="model-eyebrow">${esc(product ? typeName(product.type) : 'FAVORITO')}</span><h3>${esc(favorite.name)}</h3><p>${esc(summary || 'Combinação salva')}</p>${unavailable ? '<small class="model-favorite-unavailable">Uma opção não está mais disponível no cardápio.</small>' : ''}</div><div class="model-favorite-actions"><button type="button" class="model-add" data-model-favorite-add="${esc(favorite.id)}" ${unavailable ? 'disabled' : ''}>Adicionar ao pedido</button><button type="button" class="model-favorite-remove" data-model-favorite-remove="${esc(favorite.id)}" aria-label="Remover favorito ${esc(favorite.name)}">Remover</button></div></article>`;
  }
  const photoBackdropCache = new Map();
  function applyPhotoBackdrop(img) {
    const frame = img.closest('.model-product-photo');
    if (!frame || !img.naturalWidth || !img.naturalHeight) return;
    const source = img.currentSrc || img.src;
    const cached = photoBackdropCache.get(source);
    if (cached) {
      frame.style.setProperty('--model-photo-backdrop', cached);
      return;
    }
    try {
      const size = 24;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) return;
      context.drawImage(img, 0, 0, size, size);
      const pixels = context.getImageData(0, 0, size, size).data;
      const channels = [[], [], []];
      for (const y of [5, 8, 11, 14, 17, 20]) {
        for (const x of [0, 1, size - 2, size - 1]) {
          const offset = (y * size + x) * 4;
          if (pixels[offset + 3] < 128) continue;
          channels.forEach((channel, index) =>
            channel.push(pixels[offset + index])
          );
        }
      }
      if (!channels[0].length) return;
      const median = (values) =>
        values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
      const color = `rgb(${channels.map(median).join(' ')})`;
      photoBackdropCache.set(source, color);
      frame.style.setProperty('--model-photo-backdrop', color);
    } catch {
      // Imagens externas ou canvas indisponível mantêm a cor CSS de fallback.
    }
  }
  function bindPhotoBackdrops(container) {
    container.querySelectorAll('.model-product-photo img').forEach((img) => {
      if (img.complete) applyPhotoBackdrop(img);
      else
        img.addEventListener('load', () => applyPhotoBackdrop(img), {
          once: true
        });
    });
  }
  function renderPage() {
    const r = root();
    if (!r) return;
    syncCheckoutFields();
    const couponInput = r.querySelector('#model-coupon');
    if (couponInput) state.couponDraft = couponInput.value;
    const tabs = r.querySelector('.model-tabs');
    if (tabs)
      tabs.innerHTML = CATEGORIES()
        .map(
          (category) =>
            `<button type="button" role="tab" data-model-category="${category}" aria-selected="${category === state.category}" class="${category === state.category ? 'selected' : ''}">${category}</button>`
        )
        .join('');
    const page = r.querySelector('#model-page');
    if (!page) return;
    if (!state.menu) {
      page.innerHTML =
        '<p class="model-empty" role="status">Carregando cardápio…</p>';
      return;
    }
    page.innerHTML = `${builderSection()}${cartCard()}${checkoutCards()}`;
    renderSticky();
  }
  // Nomes antigos mantidos: o resto do arquivo chama renderCatalog/renderOverlay.
  function renderCatalog() {
    renderPage();
  }
  function productChoice(product) {
    const size = product.sizes.find((s) => !s.soldOut) || product.sizes[0];
    const available = product.sizes.some((s) => !s.soldOut);
    const chosen =
      !state.active?.comboId &&
      String(state.active?.productId) === String(product.id);
    return `<button type="button" class="easy-choice easy-flavor ${chosen ? 'chosen' : ''}" data-model-open="${esc(product.id)}" ${available ? '' : 'disabled'} aria-pressed="${chosen}"><img src="${esc(imageFor(product))}" alt="" loading="lazy" decoding="async"><span><strong>${chosen ? '✓ ' : ''}${esc(product.name)}</strong><small>${available ? `a partir de ${money(size?.price)}` : 'Esgotado'}</small></span></button>`;
  }
  function builderSection() {
    if (state.category === 'Favoritos' && !state.active?.comboId)
      return `<section class="easy-card" id="model-builder-card"><h3>Seus favoritos</h3>${
        state.favorites.length
          ? state.favorites.map(favoriteCard).join('')
          : '<p class="easy-muted">Você ainda não salvou favoritos. Escolha um açaí nas categorias acima para pedir.</p>'
      }</section>`;
    if (state.category === 'Combos' && !state.active?.comboId)
      return `<section class="easy-card" id="model-builder-card"><h3>Escolha um combo</h3><div class="model-grid easy-combo-grid">${
        (state.menu?.combos || []).map(comboCard).join('') ||
        '<p class="easy-muted">Nenhum combo disponível.</p>'
      }</div></section>`;
    const products = state.products.filter(
      (p) => typeName(p.type) === state.category
    );
    const flavorCard =
      products.length > 1 && !state.active?.comboId
        ? `<section class="easy-card"><h3>Escolha o sabor</h3><div class="easy-grid">${products.map(productChoice).join('')}</div></section>`
        : '';
    if (!state.active)
      return `${flavorCard}<section class="easy-card" id="model-builder-card"><p class="easy-muted">Toque num sabor acima para continuar. 👆</p></section>`;
    return `${flavorCard}${builder()}`;
  }
  function optionLayerControls(option, count) {
    if (!isPaidOption(option)) return '';
    const price = layerPrice(option.price, count);
    return `<div class="model-layers" aria-label="Camadas de ${esc(option.name)}"><button type="button" data-model-layer="${option.id}:-" aria-label="Diminuir camadas de ${esc(option.name)}" ${count <= 1 ? 'disabled' : ''}>−</button><span>${count} ${count === 1 ? 'camada' : 'camadas'}</span><button type="button" data-model-layer="${option.id}:+" aria-label="Aumentar camadas de ${esc(option.name)}" ${count >= MAX_LAYERS ? 'disabled' : ''}>+</button><small>${money(price)}</small></div>`;
  }
  function builderOption(option, draft, kind) {
    const selected =
      kind === 'sauce'
        ? Number(draft.sauceId) === Number(option.id)
        : draft.optionIds.includes(Number(option.id));
    const count = layerCount(draft.optionLayers, option.id);
    const priceLabel = isPaidOption(option)
      ? `+${money(option.price)} na 1ª`
      : 'grátis';
    const attr =
      kind === 'sauce'
        ? `data-model-sauce="${option.id}"`
        : `data-model-option="${option.id}"`;
    return `<div class="model-option-row"><button type="button" class="${kind === 'extra' ? 'model-extra' : 'model-chip'} ${selected ? 'on' : ''}" ${attr} aria-pressed="${selected}">${kind === 'extra' ? `<span>${selected ? '✓' : '+'}</span>` : ''}<b>${selected ? '✓ ' : ''}${esc(option.name)}</b><small>${priceLabel}</small></button>${selected ? optionLayerControls(option, count) : ''}</div>`;
  }
  function builder() {
    const product = selectedProduct();
    if (!product) return '';
    const combo = state.active?.comboId
      ? state.menu?.combos?.find((entry) => entry.id === state.active.comboId)
      : null;
    const comboSlot = combo?.slots?.[state.active.slotIndex] || null;
    const draft = state.draft || freshDraft();
    const sizes = product.sizes
      .filter(
        (size) => !comboSlot || Number(size.id) === Number(comboSlot.sizeId)
      )
      .map(
        (size) =>
          `<button type="button" class="model-size ${Number(draft.sizeId) === Number(size.id) ? 'chosen' : ''}" data-model-size="${size.id}" ${size.soldOut ? 'disabled' : ''}><span>${Number(draft.sizeId) === Number(size.id) ? '✓ ' : ''}${esc(size.name)}</span><b>${size.soldOut ? 'Esgotado' : comboSlot ? 'incluído no combo' : money(size.price)}</b></button>`
      )
      .join('');
    const toppings = optionsBy('topping')
      .filter(
        (option) =>
          !comboSlot || Number(option.price_cents ?? option.price) === 0
      )
      .map((option) => builderOption(option, draft, 'option'))
      .join('');
    const syrups = optionsBy('syrup')
      .filter(
        (option) =>
          !comboSlot || Number(option.price_cents ?? option.price) === 0
      )
      .map((option) => builderOption(option, draft, 'sauce'))
      .join('');
    const extras = (
      comboSlot ? [] : [...optionsBy('extra'), ...optionsBy('mousse')]
    )
      .map((option) => builderOption(option, draft, 'extra'))
      .join('');
    const includedMousseOptions = (comboSlot?.includedMousses || [])
      .map((mousse) => {
        const label = mousse.name
          .replace(/^Mousse de\s*/i, '')
          .replace(/^./, (letter) => letter.toLocaleUpperCase('pt-BR'));
        return `<button type="button" class="model-chip ${draft.mousseOptionId === mousse.id ? 'on' : ''}" data-model-mousse="${esc(mousse.id)}" aria-pressed="${draft.mousseOptionId === mousse.id}"><b>${draft.mousseOptionId === mousse.id ? '✓ ' : ''}${esc(label)}</b><small>inclusa</small></button>`;
      })
      .join('');
    const size = productSize(product, draft.sizeId);
    const ids = allDraftIds(draft);
    const unitPrice =
      Number(size?.price || 0) +
      ids.reduce((sum, id) => {
        const option = optionById(id);
        return (
          sum +
          (option
            ? layerPrice(option.price, layerCount(draft.optionLayers, id))
            : 0)
        );
      }, 0);
    const traditional = product.type === 'traditional';
    const customizable = traditional || product.type === 'ice_cream';
    const halfFlavors = iceCreamProducts();
    const halfChoice =
      traditional && !comboSlot && size
        ? `<section class="easy-card"><h3>Quer metade açaí e metade sorvete?</h3><label class="model-half-toggle"><input type="checkbox" data-model-half-toggle ${draft.halfIceCream || draft.halfIceCreamId ? 'checked' : ''}><span>Sim, quero metade açaí e metade sorvete</span></label>${
            draft.halfIceCream || draft.halfIceCreamId
              ? `<div class="model-half-flavors"><span>Qual sorvete?</span>${
                  halfFlavors.length
                    ? halfFlavors
                        .map(
                          (flavor) =>
                            `<label class="model-half-flavor"><input type="radio" name="model-half-flavor" data-model-half-flavor="${esc(flavor.id)}" ${Number(draft.halfIceCreamId) === Number(flavor.id) ? 'checked' : ''}><span>${esc(iceFlavorName(flavor.name))}</span></label>`
                        )
                        .join('')
                    : '<p class="model-muted">Nenhum sabor de sorvete disponível no momento.</p>'
                }</div>`
              : ''
          }</section>`
        : '';
    const doneCount = state.active?.completedSlots?.filter(Boolean).length || 0;
    const comboSlotNav = combo
      ? `<div class="model-combo-slots" aria-label="Progresso do combo"><p>${doneCount} de ${combo.slots.length} montados</p>${combo.slots
          .map((slot, index) => {
            const completed = state.active.completedSlots[index];
            const optionNames = (completed?.optionIds || [])
              .map((id) => optionById(id)?.name)
              .filter(Boolean);
            if (completed?.includedMousse?.name)
              optionNames.push(completed.includedMousse.name);
            const summary = completed
              ? optionNames.join(', ') || 'Sem adicionais'
              : 'Pendente';
            return `<button type="button" class="model-combo-slot ${completed ? 'complete' : 'pending'}" data-model-edit-slot="${index}" aria-current="${index === state.active.slotIndex ? 'step' : 'false'}"><span>${completed ? '✓' : '○'} ${esc(slot.name)}</span><small>${esc(summary)}</small></button>`;
          })
          .join('')}</div>`
      : '';
    const toppingCount = draft.optionIds.filter(
      (id) => optionById(id)?.category === 'topping'
    ).length;
    const maxToppings = Number(state.store?.maxFreeToppings || 5);
    // Igual ao modo rápido: acompanhamentos e botão de adicionar só
    // aparecem depois que a pessoa escolhe o tamanho.
    const optionsCards =
      size && customizable
        ? `<section class="easy-card"><h3>Acompanhamentos <span class="easy-counter">${toppingCount}/${maxToppings}</span></h3><p class="easy-muted">Escolha até ${maxToppings} — pode pular.</p><div class="model-options">${toppings || '<p class="easy-muted">Nenhuma opção disponível.</p>'}</div></section><section class="easy-card"><h3>Calda</h3><p class="easy-muted">Escolha 1 — pode pular.</p><div class="model-options">${syrups || '<p class="easy-muted">Nenhuma calda disponível.</p>'}</div></section>${
            comboSlot
              ? ''
              : `<section class="easy-card"><h3>Adicionais pagos</h3><p class="easy-muted">Só se quiser.</p><div class="model-options">${extras || '<p class="easy-muted">Nenhum adicional disponível.</p>'}</div></section>`
          }`
        : '';
    const mousseCard =
      size && includedMousseOptions
        ? `<section class="easy-card"><h3>Escolha sua mousse <span class="easy-counter">inclusa</span></h3><div class="model-options">${includedMousseOptions}</div></section>`
        : '';
    const addBar = size
      ? `<section class="easy-card easy-add-bar"><div class="easy-add-info"><span>Valor de cada</span><strong>${money(unitPrice)}</strong></div>${
          comboSlot
            ? ''
            : `<div class="model-stepper"><button type="button" data-model-qty="-" aria-label="Diminuir quantidade">−</button><b>${draft.quantity}</b><button type="button" data-model-qty="+" aria-label="Aumentar quantidade">+</button></div>`
        }<button type="button" class="model-primary easy-add-btn" data-model-add>${comboSlot ? (doneCount + 1 < combo.slots.length ? 'Salvar e montar próximo' : `Adicionar combo ao pedido · ${money(combo.priceCents)}`) : `+ Adicionar ao pedido · ${money(unitPrice * draft.quantity)}`}</button></section>`
      : '';
    const title = comboSlot
      ? `${combo.name} — ${comboSlot.name}`
      : product.name;
    const subtitle = comboSlot
      ? `Preço do combo: ${money(combo.priceCents)}. Escolha apenas opções gratuitas.`
      : product.description || '';
    return `<div id="model-builder-card">${combo ? `<section class="easy-card"><h3>${esc(title)}</h3><p class="easy-muted">${esc(subtitle)}</p>${comboSlotNav}${state.active.slotIndex > 0 ? '<button type="button" class="model-more" data-model-copy-slot>Repetir a montagem do primeiro açaí</button>' : ''}<button type="button" class="model-link" data-model-close>Cancelar combo</button></section>` : ''}<section class="easy-card"><h3>${comboSlot ? 'Tamanho do combo' : 'Escolha o tamanho'}</h3><div class="model-sizes">${sizes}</div>${size ? '' : '<p class="easy-muted">Toque num tamanho para ver os acompanhamentos.</p>'}</section>${halfChoice}${mousseCard}${optionsCards}${addBar}</div>`;
  }
  function cartCard() {
    const items = state.cart
      .map((item) => {
        const options =
          optionSummary(item.optionIds || [], item.optionLayers || {}) ||
          (item.optionNames || []).join(', ');
        const halfName = item.halfIceCreamId
          ? halfIceCreamName(item.halfIceCreamId) ||
            'Sabor de sorvete indisponível'
          : '';
        const comboDetails =
          item.type === 'combo'
            ? `${item.description ? `<em>${esc(item.description)}</em><br>` : ''}${(
                item.slots || []
              )
                .map((slot) => {
                  const optionNames = (slot.optionIds || [])
                    .map((id) => optionById(id)?.name)
                    .filter(Boolean);
                  if (slot.includedMousse?.name)
                    optionNames.push(slot.includedMousse.name);
                  return `${esc(slot.name)}: ${esc(
                    productSize(
                      state.products.find(
                        (product) => product.type === 'traditional'
                      ),
                      slot.sizeId
                    )?.name ||
                      slot.size ||
                      ''
                  )} · ${esc(optionNames.filter(Boolean).join(', ') || 'sem adicionais')}`;
                })
                .join('<br>')}`
            : '';
        return `<article class="model-cart-item"><img src="${esc(imageFor(item.product))}" alt="" loading="lazy" decoding="async"><div><div class="model-cart-top"><div><h3>${esc(item.product.name)}</h3>${item.type === 'combo' ? `<small>${comboDetails}</small>` : `<small>${esc(productSize(item.product, item.sizeId)?.name || '')}${halfName ? ` · ${esc(halfName)}` : ''}${options ? ` · ${esc(options)}` : ''}</small>`}${item.note ? `<small>Obs.: ${esc(item.note)}</small>` : ''}</div><button type="button" class="easy-remove" data-model-remove="${esc(item.id)}" aria-label="Remover ${esc(item.product.name)}">Remover</button></div><div class="model-cart-bottom"><span>${item.type === 'combo' ? '1 combo' : `<div class="model-stepper mini"><button type="button" data-model-cart-qty="${esc(item.id)}:-" aria-label="Diminuir quantidade">−</button><b>${item.quantity}</b><button type="button" data-model-cart-qty="${esc(item.id)}:+" aria-label="Aumentar quantidade">+</button></div>`}</span><strong>${money(itemTotal(item))}</strong></div></div></article>`;
      })
      .join('');
    return `<section class="easy-card" id="model-cart-card" aria-live="polite"><h3>Seu pedido</h3>${
      items ||
      '<p class="easy-muted">Nada por aqui ainda. Escolha um item acima e toque em “Adicionar ao pedido”.</p>'
    }${
      items
        ? '<button type="button" class="model-more" data-model-scroll-builder>＋ Pedir mais alguma coisa</button>'
        : ''
    }<details class="model-coupon-details" ${state.couponDraft || state.couponData ? 'open' : ''}><summary>Tem cupom de desconto?</summary><div class="model-coupon"><input id="model-coupon" value="${esc(state.couponDraft || state.coupon)}" placeholder="Código do cupom" aria-label="Código do cupom"><button type="button" data-model-coupon>${state.couponData ? 'Validado ✓' : 'Aplicar'}</button></div></details><div class="model-sum"><span>Subtotal</span><span>${money(subtotal())}</span></div>${comboDiscountCents() ? `<div class="model-sum discount"><span>Desconto do combo</span><span>−${money(comboDiscountCents())}</span></div>` : ''}${state.couponData ? `<div class="model-sum discount"><span>Desconto do cupom</span><span>−${money(state.couponData.discountCents)}</span></div>` : ''}<div class="model-sum"><span>${state.delivery === 'pickup' ? 'Retirada' : 'Taxa de entrega'}</span><span>${deliveryLabel()}</span></div>${cupSurcharge() ? `<div class="model-sum"><span>Acréscimo do bairro (${money(cupSurchargePerCup())} × ${cupCount()} ${cupCount() === 1 ? 'copo' : 'copos'})</span><span>${money(cupSurcharge())}</span></div>` : ''}${Number(state.spoons) > 0 ? `<div class="model-sum"><span>Colheres (${state.spoons})</span><span>${money(Number(state.spoons) * Number(state.store?.spoonPriceCents || 10))}</span></div>` : ''}<div class="model-sum total"><b>Total</b><b>${money(total())}</b></div></section>`;
  }
  function checkoutCards() {
    const storeClosed = state.store?.openNow === false;
    const noScheduleSlots =
      storeClosed &&
      state.scheduleLoaded &&
      !state.schedule.some((day) => day.slots?.length);
    const scheduleControl = `<label class="model-field">Quando quer receber?<select id="model-schedule"><option value="" ${state.scheduleValue ? '' : 'selected'}>${storeClosed ? 'Selecione um horário para agendar' : 'Assim que possível'}</option>${state.schedule.flatMap((day) => day.slots.map((slot) => `<option value="${esc(slot.value)}" ${state.scheduleValue === slot.value ? 'selected' : ''}>${esc(day.label)} · ${esc(slot.time)}</option>`)).join('')}</select></label>`;
    const changeControls =
      state.payment === 'Dinheiro'
        ? `<fieldset class="model-cash-change"><legend>Precisa de troco?</legend><div class="model-cash-options"><label><input type="radio" name="model-needs-change" value="yes" ${state.needsChange === 'yes' ? 'checked' : ''}><span>Sim, preciso</span></label><label><input type="radio" name="model-needs-change" value="no" ${state.needsChange === 'no' ? 'checked' : ''}><span>Não preciso</span></label></div>${state.needsChange === 'yes' ? `<label class="model-field" for="model-change-for">Troco para quanto?<input id="model-change-for" type="text" inputmode="decimal" autocomplete="off" maxlength="9" value="${esc(state.changeFor)}" placeholder="Ex.: 50,00" aria-describedby="model-change-help"></label><small id="model-change-help">Informe um valor igual ou maior que ${money(total())}.</small>` : ''}</fieldset>`
        : '';
    return `<section class="easy-card" id="model-data-card"><h3>Seus dados</h3><label class="model-field">Seu nome<input id="model-name" value="${esc(state.customerName)}" placeholder="Como devemos te chamar?" autocomplete="name"></label><label class="model-field">Seu WhatsApp<input id="model-phone" value="${esc(state.phone)}" placeholder="(00) 00000-0000" inputmode="tel" autocomplete="tel"></label><label class="model-remember"><input type="checkbox" data-model-remember ${state.rememberDetails ? 'checked' : ''}><span>Lembrar meus dados neste aparelho</span></label><p class="model-privacy-note">Nome, telefone e endereço ficam salvos só neste navegador.</p>${localStorage.getItem(DETAILS_KEY) ? '<button type="button" class="model-forget-details" data-model-forget-details>Apagar dados lembrados neste aparelho</button>' : ''}</section><section class="easy-card" id="model-delivery-card"><h3>Como quer receber?</h3>${
      storeClosed
        ? `<aside class="model-closed-notice" role="status"><strong>Loja fechada para pedidos imediatos</strong><span>${noScheduleSlots ? 'Não há horários disponíveis para agendamento no momento. Fale com a loja para combinar seu pedido.' : 'Agende seu pedido escolhendo um horário disponível abaixo.'}</span></aside>`
        : ''
    }<div class="model-choice"><button type="button" class="${state.delivery === 'delivery' ? 'chosen' : ''}" data-model-delivery="delivery">${state.delivery === 'delivery' ? '✓ ' : ''}Entrega</button><button type="button" class="${state.delivery === 'pickup' ? 'chosen' : ''}" data-model-delivery="pickup">${state.delivery === 'pickup' ? '✓ ' : ''}Retirada</button></div>${
      state.delivery === 'delivery'
        ? `<label class="model-field">Endereço<input id="model-address" value="${esc(state.address)}" placeholder="Rua, número, complemento" autocomplete="street-address"></label><label class="model-field">Bairro<select id="model-zone"><option value="">Selecione seu bairro</option>${state.zones.map((zone) => `<option value="${esc(zone.id)}" ${String(state.zoneId) === String(zone.id) ? 'selected' : ''}>${esc(zone.name)} — ${deliveryFeeLabelForZone(zone)}</option>`).join('')}</select></label>`
        : '<p class="easy-muted">Você retira na loja. Sem taxa de entrega.</p>'
    }${scheduleControl}<label class="model-field">Observações (opcional)<textarea id="model-notes" rows="3" placeholder="Ex.: sem granola, calda à parte…">${esc(state.notes)}</textarea></label></section><section class="easy-card" id="model-payment-card"><h3>Como vai pagar?</h3><div class="easy-pay-grid">${['Pix', 'Cartão de crédito', 'Cartão de débito', 'Dinheiro'].map((method) => `<button type="button" class="model-pay ${state.payment === method ? 'chosen' : ''}" data-model-payment="${method}">${method}<span>${state.payment === method ? '✓' : '○'}</span></button>`).join('')}</div>${changeControls}<label class="model-field">Colheres descartáveis (${money(state.store?.spoonPriceCents || 10)} cada)<input id="model-spoons" type="number" min="0" max="${state.store?.maxSpoons || 10}" value="${state.spoons || 0}"></label><div class="model-sum total"><b>Total</b><b>${money(total())}</b></div><button type="button" class="model-primary full easy-send" data-model-send ${state.submitting ? 'disabled' : ''}>${state.submitting ? 'Enviando pedido…' : 'Enviar meu pedido ✓'}</button><p class="model-warning">Se for Pix, mostramos o código na tela seguinte. Nos outros casos, abrimos o WhatsApp com o pedido pronto: é só tocar em enviar lá também.</p></section>`;
  }
  function pixCountdownText(expiresAt) {
    const seconds = Math.max(
      0,
      Math.ceil((Number(expiresAt) - Date.now()) / 1000)
    );
    const minutes = Math.floor(seconds / 60);
    return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  }
  function pixConfirmationView() {
    const confirmation = state.pixConfirmation;
    const hasPayload = Boolean(confirmation?.payload);
    const expired = hasPayload && Number(confirmation.expiresAt) <= Date.now();
    const timer = hasPayload
      ? `<section class="model-pix-countdown ${expired ? 'is-finished' : ''}" id="model-pix-countdown-card"><strong id="model-pix-countdown" role="timer" aria-label="Prazo recomendado para pagamento">${pixCountdownText(confirmation.expiresAt)}</strong><div><b id="model-pix-countdown-label">${expired ? 'Prazo recomendado encerrado' : 'Prazo recomendado para pagar'}</b><p id="model-pix-countdown-message">${expired ? 'O código Pix estático ainda pode ser pago. Fale com a loja pelo WhatsApp antes de pagar.' : 'Se possível, conclua o pagamento nos próximos 10 minutos.'}</p></div></section>`
      : '';
    const pixSection = hasPayload
      ? `${timer}<section class="model-pix-code-section" aria-labelledby="model-pix-code-title"><h3 id="model-pix-code-title">Pix copia e cola</h3><p>Copie o código e cole no aplicativo do seu banco.</p><output class="model-pix-code" id="model-pix-code" tabindex="0" aria-label="Código Pix copia e cola">${esc(confirmation.payload)}</output><button type="button" class="model-pix-copy" data-model-pix-copy>Copiar código Pix</button><button type="button" class="model-pix-done" data-model-pix-close>Já fiz o Pix</button><p class="model-pix-copy-status" id="model-pix-copy-status" role="status" aria-live="polite"></p></section><p class="model-pix-static-note">Este é um Pix estático e não expira automaticamente. Os 10 minutos são um prazo recomendado, não um bloqueio do código. Se o prazo passar, confirme com a loja pelo WhatsApp antes de pagar.</p>`
      : `<section class="model-pix-unavailable" role="status"><h3>Não foi possível gerar o código Pix</h3><p>O pedido foi registrado, mas o Pix da loja não está configurado no momento. Use o WhatsApp para combinar o pagamento.</p></section>`;
    const whatsapp = confirmation.whatsappUrl
      ? `<a class="model-pix-whatsapp" href="${esc(confirmation.whatsappUrl)}" target="_blank" rel="noopener noreferrer">Confirmar pedido pelo WhatsApp</a>`
      : `<p class="model-pix-whatsapp-missing">O WhatsApp da loja ainda não está configurado. Anote o pedido ${esc(confirmation.orderCode)} e entre em contato pelos canais da loja.</p>`;
    return `<div class="model-modal model-pix-confirmation" role="dialog" aria-modal="true" aria-labelledby="model-pix-title"><div class="model-modal-head"><div><span class="model-eyebrow">Pedido registrado</span><h2 id="model-pix-title">Pagamento via Pix</h2></div><button type="button" class="model-x" data-model-pix-close aria-label="Fechar confirmação Pix">×</button></div><div class="model-pix-body"><p class="model-pix-order">Pedido <strong>${esc(confirmation.orderCode || '')}</strong></p><div class="model-pix-total"><span>Total do pedido</span><strong>${money(confirmation.amountCents)}</strong>${confirmation.pixName ? `<small>Recebedor: ${esc(confirmation.pixName)}</small>` : ''}</div>${pixSection}${whatsapp}${hasPayload ? '' : `<button type="button" class="model-pix-back" data-model-pix-close>Voltar ao cardápio</button>`}</div></div>`;
  }
  function updatePixCountdown() {
    const confirmation = state.pixConfirmation;
    if (!confirmation?.payload || !confirmation.expiresAt) return;
    const seconds = Math.max(
      0,
      Math.ceil((Number(confirmation.expiresAt) - Date.now()) / 1000)
    );
    const countdown = root()?.querySelector('#model-pix-countdown');
    if (countdown)
      countdown.textContent = pixCountdownText(confirmation.expiresAt);
    if (seconds === 0) {
      const card = root()?.querySelector('#model-pix-countdown-card');
      if (card) card.classList.add('is-finished');
      const label = root()?.querySelector('#model-pix-countdown-label');
      if (label) label.textContent = 'Prazo recomendado encerrado';
      const message = root()?.querySelector('#model-pix-countdown-message');
      if (message)
        message.textContent =
          'O código Pix estático ainda pode ser pago. Fale com a loja pelo WhatsApp antes de pagar.';
      clearInterval(pixCountdownTimer);
      pixCountdownTimer = null;
    }
  }
  function startPixCountdown() {
    clearInterval(pixCountdownTimer);
    pixCountdownTimer = null;
    updatePixCountdown();
    if (
      state.pixConfirmation?.payload &&
      Number(state.pixConfirmation.expiresAt) > Date.now()
    )
      pixCountdownTimer = setInterval(updatePixCountdown, 1000);
  }
  function persistPixConfirmation() {
    try {
      if (state.pixConfirmation)
        sessionStorage.setItem(
          PIX_CONFIRMATION_KEY,
          JSON.stringify(state.pixConfirmation)
        );
      else sessionStorage.removeItem(PIX_CONFIRMATION_KEY);
    } catch {}
  }
  async function copyPixPayload() {
    const payload = state.pixConfirmation?.payload;
    if (!payload) return;
    let copied = false;
    try {
      await navigator.clipboard.writeText(payload);
      copied = true;
    } catch {}
    if (!copied) {
      const temporary = document.createElement('textarea');
      temporary.value = payload;
      temporary.setAttribute('readonly', '');
      temporary.style.position = 'fixed';
      temporary.style.left = '-9999px';
      document.body.append(temporary);
      temporary.select();
      try {
        copied = document.execCommand('copy');
      } catch {}
      temporary.remove();
    }
    const status = root()?.querySelector('#model-pix-copy-status');
    if (status)
      status.textContent = copied
        ? 'Código copiado. Cole no aplicativo do seu banco.'
        : 'Não foi possível copiar automaticamente. Selecione e copie o código acima.';
  }
  function closePixConfirmation() {
    clearInterval(pixCountdownTimer);
    pixCountdownTimer = null;
    state.pixConfirmation = null;
    state.active = null;
    state.drawer = false;
    state.checkout = false;
    state.step = 0;
    persistPixConfirmation();
    renderOverlay();
  }
  function renderOverlay() {
    const r = root();
    if (!r) return;
    persistComboDraft();
    const overlay = r.querySelector('#model-overlay');
    if (overlay)
      overlay.innerHTML = state.pixConfirmation ? pixConfirmationView() : '';
    r.classList.toggle('model-locked', Boolean(state.pixConfirmation));
    document.body.style.overflow = state.pixConfirmation ? 'hidden' : '';
    if (state.pixConfirmation) startPixCountdown();
    else {
      clearInterval(pixCountdownTimer);
      pixCountdownTimer = null;
    }
    renderPage();
  }
  function renderSticky() {
    const count = document.querySelector('#cart-count');
    if (count) count.textContent = String(cartCount());
    const sticky = root()?.querySelector('#model-sticky');
    if (!sticky) return;
    sticky.classList.toggle('hidden', !state.cart.length);
    updateStickyVisibility();
    sticky.innerHTML = `<span>🛍 <b>${cartCount()} ${cartCount() === 1 ? 'item' : 'itens'}</b></span><strong>${money(total())}</strong><button type="button" data-model-scroll-data>Continuar ↓</button>`;
  }
  // A barra "Continuar" some quando a pessoa já chegou nos dados/pagamento.
  function updateStickyVisibility() {
    const sticky = root()?.querySelector('#model-sticky');
    const data = document.getElementById('model-data-card');
    if (!sticky || !data || !state.cart.length) return;
    sticky.style.visibility =
      data.getBoundingClientRect().top < window.innerHeight * 0.7
        ? 'hidden'
        : '';
  }
  function toast(text, action = null) {
    const element = root()?.querySelector('#model-toast');
    if (!element) return;
    element.replaceChildren(document.createTextNode(text));
    if (action?.href) {
      const link = document.createElement('a');
      link.className = 'model-toast-link';
      link.href = action.href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = action.label;
      element.append(' ', link);
    }
    element.classList.add('on');
    clearTimeout(element._hideTimer);
    element._hideTimer = setTimeout(
      () => element.classList.remove('on'),
      action ? 15000 : 5000
    );
  }
  function orderWhatsAppUrl(order) {
    const number = String(
      order.whatsappNumber || state.store?.whatsappNumber || ''
    ).replace(/\D/g, '');
    if (!/^\d{10,15}$/.test(number)) return null;
    const whatsappMoney = (value) => money(value).replace(/\u00a0/g, ' ');
    const items = (order.items || [])
      .map((item) => {
        if (item.type === 'combo') {
          const slots = (item.slots || [])
            .map((slot) => {
              const details = (slot.options || []).map((option) => option.name);
              if (
                slot.includedMousse?.name &&
                !details.includes(slot.includedMousse.name)
              )
                details.push(slot.includedMousse.name);
              return `  ${slot.name || 'Açaí'} (${slot.size}): ${details.join(', ') || 'Sem adicionais'}`;
            })
            .join('\n');
          return `- ${item.product} — ${whatsappMoney(item.lineTotalCents)}\n  ${item.description || ''}\n${slots}`;
        }
        const details = [];
        if (item.halfIceCream?.name)
          details.push(`Metade com sorvete de ${item.halfIceCream.name}`);
        details.push(
          ...(item.options || []).map(
            (option) =>
              `${option.name}${Number(option.layers) > 1 ? ` (${option.layers} camadas)` : ''}`
          )
        );
        return `- ${item.quantity}x ${item.product} (${item.size})\n  ${details.join(', ') || 'Sem adicionais'} — ${whatsappMoney(item.lineTotalCents)}`;
      })
      .join('\n\n');
    const delivery =
      order.fulfillment === 'pickup'
        ? 'Entrega: Retirada na loja'
        : `Entrega (${order.neighborhood}): ${Number(order.deliveryFeeCents) ? whatsappMoney(order.deliveryFeeCents) : 'Grátis'}`;
    const paymentMethod = order.paymentMethod || 'A combinar';
    const isPix = /pix/i.test(paymentMethod);
    const estimatedMin = Number(order.estimatedMinutesMin);
    const estimatedMax = Number(order.estimatedMinutesMax);
    const estimatedTime =
      Number.isFinite(estimatedMin) && Number.isFinite(estimatedMax)
        ? `Previsão estimada: ${estimatedMin} a ${estimatedMax} minutos`
        : '';
    const scheduledFor = order.scheduledFor
      ? `Agendamento: ${new Intl.DateTimeFormat('pt-BR', {
          timeZone: 'America/Sao_Paulo',
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hourCycle: 'h23'
        }).format(new Date(order.scheduledFor))}`
      : 'Agendamento: Assim que possível';
    const spoon = order.needsSpoon
      ? `Colher: Sim${Number(order.spoonQuantity) > 1 ? ` (${order.spoonQuantity})` : ''} — ${whatsappMoney(order.spoonCents)}`
      : 'Colher: Não';
    const lines = [
      `Olá! Quero confirmar o pedido ${order.orderCode} no Açaí da Roça.`,
      '',
      items,
      '',
      `Subtotal: ${whatsappMoney(order.subtotalCents)}`,
      order.comboDiscountCents
        ? `Desconto combo: -${whatsappMoney(order.comboDiscountCents)}`
        : null,
      order.discountCents
        ? `Desconto do cupom ${order.couponCode || ''}: -${whatsappMoney(order.discountCents)}`
        : null,
      delivery,
      order.cupSurchargeCents
        ? `Acréscimo do bairro (${whatsappMoney(order.cupSurchargePerCupCents || 200)} por copo): ${whatsappMoney(order.cupSurchargeCents)}`
        : null,
      spoon,
      `TOTAL: ${whatsappMoney(order.totalCents)}`,
      estimatedTime,
      '',
      `Nome: ${order.customerName}`,
      `Telefone: ${order.phone}`,
      order.fulfillment === 'pickup' ? null : `Endereço: ${order.address}`,
      `Forma de pagamento: ${paymentMethod}`,
      isPix
        ? '⚠️ *O pedido só será preparado após o envio do comprovante.*'
        : null,
      order.changeFor ? `Troco para: R$ ${order.changeFor}` : null,
      scheduledFor,
      order.notes ? `Observações: ${order.notes}` : null,
      '',
      'O pedido foi registrado pelo site.'
    ].filter((line) => line !== null && line !== undefined);
    const url = new URL(`https://wa.me/${number}`);
    url.searchParams.set('text', lines.join('\n'));
    return url.toString();
  }

  function openBuilder(id) {
    const product = state.products.find((p) => Number(p.id) === Number(id));
    if (!product) return;
    state.active = { productId: product.id };
    state.draft = freshDraft();
    renderPage();
    scrollToId('model-builder-card');
  }
  function openCombo(comboId) {
    const combo = state.menu?.combos?.find((entry) => entry.id === comboId);
    const product = state.products.find(
      (entry) => entry.type === 'traditional'
    );
    const first = combo?.slots?.[0];
    if (!combo || !product || !first?.size || first.size.soldOut)
      return toast('Este combo não está disponível no momento.');
    state.active = {
      productId: product.id,
      comboId: combo.id,
      slotIndex: 0,
      completedSlots: []
    };
    state.draft = freshDraft(first.size.id);
    persistComboDraft();
    renderPage();
    scrollToId('model-builder-card');
  }
  function persistComboDraft() {
    try {
      if (state.active?.comboId)
        localStorage.setItem(
          COMBO_DRAFT_KEY,
          JSON.stringify({ active: state.active, draft: state.draft })
        );
      else localStorage.removeItem(COMBO_DRAFT_KEY);
    } catch {}
  }
  function addDraft() {
    const product = selectedProduct(),
      draft = state.draft,
      size = productSize(product, draft?.sizeId);
    if (!product || !size || size.soldOut)
      return toast('Escolha um tamanho disponível.');
    if (
      (draft.halfIceCream || draft.halfIceCreamId) &&
      (product.type !== 'traditional' || !iceCreamById(draft.halfIceCreamId))
    )
      return toast(
        'Escolha um sabor de sorvete disponível para a outra metade.'
      );
    const ids = allDraftIds(draft),
      names = ids.map((id) => optionById(id)?.name).filter(Boolean);
    if (state.active.comboId) {
      const combo = state.menu.combos.find(
        (entry) => entry.id === state.active.comboId
      );
      const slot = combo?.slots?.[state.active.slotIndex];
      if (
        !slot ||
        Number(size.id) !== Number(slot.sizeId) ||
        ids.some((id) => isPaidOption(optionById(id))) ||
        draft.halfIceCreamId ||
        Object.keys(draft.optionLayers || {}).length
      )
        return toast(
          'Este slot aceita somente o tamanho e as opções gratuitas permitidas.'
        );
      const allowedMousses = slot.includedMousses || [];
      const mousseOptionId = draft.mousseOptionId
        ? String(draft.mousseOptionId)
        : null;
      const includedMousse =
        allowedMousses.find((mousse) => mousse.id === mousseOptionId) || null;
      if (allowedMousses.length && !includedMousse)
        return toast('Escolha uma das mousses inclusas no combo.');
      if (!allowedMousses.length && mousseOptionId)
        return toast('Este slot não aceita mousse inclusa.');
      state.active.completedSlots[state.active.slotIndex] = {
        slotId: slot.id,
        sizeId: size.id,
        optionIds: ids,
        includedMousseId: mousseOptionId,
        includedMousse
      };
      const nextIndex = combo.slots.findIndex((configuredSlot, index) => {
        const completedSlot = state.active.completedSlots[index];
        return !completedSlot || completedSlot.slotId !== configuredSlot.id;
      });
      if (nextIndex >= 0) {
        state.active.slotIndex = nextIndex;
        const next = combo.slots[nextIndex];
        state.draft = freshDraft(next.size.id);
        persistComboDraft();
        renderPage();
        scrollToId('model-builder-card');
        toast('Salvo! Agora monte o próximo do combo.');
        return;
      }
      state.cart.push({
        id: `${Date.now()}-${Math.random()}`,
        type: 'combo',
        comboId: combo.id,
        product: {
          name: combo.name,
          image_url: combo.image_url,
          type: 'combo'
        },
        description: combo.description,
        slots: state.active.completedSlots.filter(Boolean),
        quantity: 1,
        unitPriceCents: combo.priceCents
      });
      persistCart();
      state.active = null;
      state.draft = null;
      persistComboDraft();
      renderPage();
      scrollToId('model-cart-card');
      toast('Combo adicionado ✓');
      return;
    }
    const unit =
      Number(size.price) +
      ids.reduce(
        (sum, id) =>
          sum +
          layerPrice(optionById(id)?.price, layerCount(draft.optionLayers, id)),
        0
      );
    const optionLayers = Object.fromEntries(
      ids
        .map((id) => [id, layerCount(draft.optionLayers, id)])
        .filter(([, count]) => count > 1)
    );
    state.cart.push({
      id: `${Date.now()}-${Math.random()}`,
      product,
      sizeId: size.id,
      optionIds: ids,
      optionLayers,
      optionNames: names,
      quantity: draft.quantity,
      note: draft.note,
      halfIceCreamId: draft.halfIceCreamId || null,
      unitPriceCents: unit
    });
    persistCart();
    state.draft = freshDraft();
    renderPage();
    scrollToId('model-cart-card');
    toast('Adicionado ao pedido ✓');
  }
  function addFavoriteToCart(favorite) {
    const product = state.products.find(
      (p) => String(p.id) === String(favorite.productId)
    );
    const size = productSize(product, favorite.sizeId);
    const ids = [
      ...new Set([
        ...(favorite.optionIds || []).map(Number),
        ...(favorite.sauceId ? [Number(favorite.sauceId)] : [])
      ])
    ];
    const options = ids.map(optionById);
    const halfIceCream = favorite.halfIceCreamId
      ? iceCreamById(favorite.halfIceCreamId)
      : null;
    if (
      favorite.halfIceCreamId &&
      (product?.type !== 'traditional' || !halfIceCream)
    )
      return toast(
        'O sabor de sorvete deste favorito não está mais disponível.'
      );
    if (!product || !size || size.soldOut)
      return toast('Este produto ou tamanho não está mais disponível.');
    if (options.some((option) => !option))
      return toast(
        'Uma opção deste favorito saiu do cardápio. Edite ou remova esse favorito.'
      );
    if (
      options.filter((option) => option.category === 'topping').length >
      Number(state.store?.maxFreeToppings || 5)
    )
      return toast('Este favorito ultrapassa o limite de acompanhamentos.');
    if (options.filter((option) => option.category === 'syrup').length > 1)
      return toast('Este favorito contém mais de uma calda.');
    const optionLayers = {};
    for (const option of options) {
      const count = layerCount(favorite.optionLayers || {}, option.id);
      if (count > 1 && !isPaidOption(option))
        return toast('Uma camada extra deste favorito não é mais válida.');
      if (count > 1) optionLayers[option.id] = count;
    }
    const unitPriceCents =
      Number(size.price) +
      options.reduce(
        (sum, option) =>
          sum + layerPrice(option.price, optionLayers[option.id] || 1),
        0
      );
    state.cart.push({
      id: `${Date.now()}-${Math.random()}`,
      product,
      sizeId: size.id,
      optionIds: ids,
      optionLayers,
      optionNames: options.map((option) => option.name),
      quantity: 1,
      note: String(favorite.note || '').slice(0, 1000),
      halfIceCreamId: halfIceCream?.id || null,
      unitPriceCents
    });
    persistCart();
    renderPage();
    scrollToId('model-cart-card');
    toast('Adicionado ao pedido ✓');
  }
  function saveFavorite() {
    const product = selectedProduct(),
      draft = state.draft;
    const nameInput = root().querySelector('[data-model-favorite-name]');
    const name = String(nameInput?.value || '').trim();
    if (name.length < 2 || name.length > 40)
      return toast('Dê um nome de 2 a 40 caracteres para o favorito.');
    if (
      (draft.halfIceCream || draft.halfIceCreamId) &&
      (product?.type !== 'traditional' || !iceCreamById(draft.halfIceCreamId))
    )
      return toast('Escolha um sabor de sorvete disponível antes de salvar.');
    if (state.favorites.length >= 20)
      return toast(
        'Você já salvou 20 favoritos. Remova um para adicionar outro.'
      );
    const size = productSize(product, draft?.sizeId);
    if (!product || !size || size.soldOut)
      return toast('Escolha um tamanho disponível antes de salvar.');
    draft.note = root().querySelector('[data-model-note]')?.value || '';
    const ids = allDraftIds(draft);
    const optionLayers = Object.fromEntries(
      ids
        .map((id) => [id, layerCount(draft.optionLayers, id)])
        .filter(([, count]) => count > 1)
    );
    const favorite = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name,
      productId: product.id,
      sizeId: size.id,
      optionIds: ids.filter((id) => id !== Number(draft.sauceId)),
      sauceId: draft.sauceId || null,
      halfIceCreamId: draft.halfIceCreamId || null,
      optionLayers,
      note: String(draft.note || '').slice(0, 1000),
      savedAt: new Date().toISOString()
    };
    state.favorites.unshift(favorite);
    persistFavorites();
    toast(`“${name}” foi salvo em Favoritos.`);
  }
  function validateCoupon() {
    const code = root().querySelector('#model-coupon')?.value.trim();
    if (!code) return;
    const revision = state.cartRevision;
    const query = new URLSearchParams({
      code,
      subtotalCents: String(subtotal()),
      itemCount: String(
        state.cart
          .filter((item) => item.type !== 'combo')
          .reduce((sum, item) => sum + Number(item.quantity || 0), 0)
      ),
      hasCombo: String(state.cart.some((item) => item.type === 'combo'))
    });
    api(`/coupons/validate?${query}`)
      .then((value) => {
        if (revision !== state.cartRevision) return;
        state.coupon = code;
        state.couponData = value;
        renderPage();
        toast('Cupom validado. ✓');
      })
      .catch((error) => toast(error.message));
  }
  function syncCheckoutFields() {
    const r = root();
    const name = r.querySelector('#model-name'),
      phone = r.querySelector('#model-phone'),
      address = r.querySelector('#model-address'),
      zone = r.querySelector('#model-zone'),
      notes = r.querySelector('#model-notes');
    if (name) state.customerName = name.value.trim();
    if (phone) state.phone = phone.value.trim();
    if (address) state.address = address.value.trim();
    if (zone) state.zoneId = zone.value;
    if (notes) state.notes = notes.value.trim();
    const needsChange = r.querySelector(
      'input[name="model-needs-change"]:checked'
    );
    if (needsChange) state.needsChange = needsChange.value;
    const changeFor = r.querySelector('#model-change-for');
    if (changeFor) state.changeFor = changeFor.value.trim();
    const remember = r.querySelector('[data-model-remember]');
    if (remember) state.rememberDetails = remember.checked;
  }
  function rememberCustomerDetails() {
    try {
      if (!state.rememberDetails) {
        localStorage.removeItem(DETAILS_KEY);
        return true;
      }
      localStorage.setItem(
        DETAILS_KEY,
        JSON.stringify({
          customerName: state.customerName,
          phone: state.phone,
          address: state.address,
          zoneId: state.zoneId
        })
      );
      return true;
    } catch {
      return false;
    }
  }
  function missingField(message, selector) {
    toast(message);
    const field = root()?.querySelector(selector);
    if (field) {
      field.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => field.focus({ preventScroll: true }), 450);
    }
  }
  async function sendOrder() {
    if (state.submitting) return;
    if (!state.cart.length) {
      toast('Adicione pelo menos um item ao pedido. 👆');
      scrollToId('model-builder-card');
      return;
    }
    syncCheckoutFields();
    const name = String(state.customerName || '').trim(),
      phone = String(state.phone || '').trim();
    const address = String(
      state.address || (state.delivery === 'pickup' ? 'Retirada na loja' : '')
    ).trim();
    const payment = state.payment || 'Pix';
    const notes =
      state.notes ||
      state.cart
        .map((item) => item.note)
        .filter(Boolean)
        .join(' | ');
    if (!name) return missingField('Falta seu nome. 👇', '#model-name');
    if (!phone) return missingField('Falta seu WhatsApp. 👇', '#model-phone');
    if (state.delivery === 'delivery' && !address)
      return missingField('Falta o endereço de entrega. 👇', '#model-address');
    if (state.delivery === 'delivery' && !state.zoneId)
      return missingField(
        'Selecione seu bairro para calcular a entrega. 👇',
        '#model-zone'
      );
    if (state.store?.openNow === false && !state.scheduleValue)
      return missingField(
        state.scheduleLoaded && !state.schedule.some((day) => day.slots?.length)
          ? 'Não há horários disponíveis agora. Fale com a loja para combinar seu pedido.'
          : 'A loja está fechada para pedidos imediatos. Escolha um horário para agendar. 👇',
        '#model-schedule'
      );
    if (payment === 'Dinheiro') {
      if (!['yes', 'no'].includes(state.needsChange))
        return missingField(
          'Informe se precisa de troco. 👇',
          '#model-payment-card'
        );
      if (state.needsChange === 'yes') {
        const amountText = String(state.changeFor || '').trim();
        const amount = Number(amountText.replace(',', '.'));
        if (
          !/^\d{1,6}(?:[.,]\d{1,2})?$/.test(amountText) ||
          !Number.isFinite(amount) ||
          amount <= 0
        )
          return missingField(
            'Informe um valor válido para o troco, como 50,00. 👇',
            '#model-change-for'
          );
        if (Math.round(amount * 100) < total())
          return missingField(
            'O valor do troco precisa ser igual ou maior que o total do pedido. 👇',
            '#model-change-for'
          );
      }
    }
    if (
      state.cart.some(
        (item) => item.halfIceCreamId && !iceCreamById(item.halfIceCreamId)
      )
    )
      return toast(
        'Um sabor de sorvete do pedido não está mais disponível. Remova esse item e monte novamente.'
      );
    const whatsappTab =
      payment === 'Pix' ? null : window.open('about:blank', '_blank');
    if (whatsappTab) whatsappTab.opener = null;
    state.submitting = true;
    renderOverlay();
    try {
      const result = await api('/orders', {
        method: 'POST',
        body: JSON.stringify({
          customerName: name,
          phone,
          address,
          zoneId:
            state.delivery === 'delivery' ? Number(state.zoneId) : undefined,
          fulfillment: state.delivery,
          paymentMethod: payment,
          needsChange: payment === 'Dinheiro' ? state.needsChange : 'no',
          changeFor:
            payment === 'Dinheiro' && state.needsChange === 'yes'
              ? state.changeFor.trim()
              : '',
          spoonQuantity: Number(state.spoons || 0),
          couponCode: state.coupon,
          notes,
          scheduledFor: state.scheduleValue || undefined,
          items: state.cart.map((item) =>
            item.type === 'combo'
              ? { type: 'combo', comboId: item.comboId, slots: item.slots }
              : {
                  sizeId: item.sizeId,
                  optionIds: item.optionIds,
                  optionLayers: item.optionLayers || {},
                  halfIceCreamId: item.halfIceCreamId || undefined,
                  quantity: item.quantity
                }
          )
        })
      });
      const whatsappUrl = orderWhatsAppUrl(result);
      if (payment === 'Pix') {
        const payload =
          typeof result.pix?.payload === 'string'
            ? result.pix.payload.slice(0, 2048)
            : '';
        state.pixConfirmation = {
          orderCode: String(result.orderCode || '').slice(0, 40),
          amountCents: Number(result.totalCents) || total(),
          pixName: String(result.pix?.name || '').slice(0, 60),
          payload,
          whatsappUrl,
          expiresAt: payload ? Date.now() + 10 * 60 * 1000 : 0
        };
        persistPixConfirmation();
      } else if (whatsappUrl && whatsappTab)
        whatsappTab.location.replace(whatsappUrl);
      else if (whatsappTab) whatsappTab.close();
      const detailsSaved = rememberCustomerDetails();
      state.cart = [];
      state.drawer = false;
      state.checkout = false;
      state.step = 0;
      state.submitting = false;
      state.scheduleValue = '';
      state.spoons = 0;
      state.needsChange = '';
      state.changeFor = '';
      persistCart();
      if (payment === 'Pix') {
        if (!state.pixConfirmation.payload)
          toast(
            `Pedido ${result.orderCode || ''} registrado, mas o Pix da loja não está configurado.`
          );
      } else if (!whatsappUrl)
        toast(
          `Pedido ${result.orderCode || ''} registrado, mas o WhatsApp da loja está sem número válido configurado.`
        );
      else if (!whatsappTab)
        toast(
          `Pedido ${result.orderCode || ''} registrado. O navegador bloqueou a abertura automática.`,
          { href: whatsappUrl, label: 'Abrir WhatsApp' }
        );
      else
        toast(
          `Pedido ${result.orderCode || ''} registrado. Confira os dados e toque em Enviar no WhatsApp.`
        );
      if (!detailsSaved)
        toast(
          'Pedido registrado; não foi possível salvar seus dados neste navegador.'
        );
      renderCatalog();
      renderOverlay();
    } catch (error) {
      if (whatsappTab) whatsappTab.close();
      state.submitting = false;
      renderOverlay();
      toast(error.message);
    }
  }
  function bind() {
    const r = root();
    window.addEventListener('scroll', updateStickyVisibility, {
      passive: true
    });
    r.addEventListener('click', (event) => {
      if (event.target.closest('[data-model-pix-copy]')) {
        void copyPixPayload();
        return;
      }
      if (event.target.closest('[data-model-pix-close]')) {
        closePixConfirmation();
        return;
      }
      if (event.target.closest('[data-model-font-toggle]')) {
        const big = document.documentElement.dataset.fontScale === 'xlarge';
        if (typeof applyFontScale === 'function')
          applyFontScale(big ? 'normal' : 'xlarge', true);
        else if (big) delete document.documentElement.dataset.fontScale;
        else document.documentElement.dataset.fontScale = 'xlarge';
        const fontToggle = r.querySelector('[data-model-font-toggle]');
        if (fontToggle) {
          fontToggle.setAttribute('aria-pressed', String(!big));
          fontToggle.textContent = big ? 'A+ Letra maior' : 'A Letra normal';
        }
        renderCatalog();
        toast(
          big
            ? 'Letra voltou ao tamanho normal.'
            : 'Pronto! A letra ficou maior.'
        );
        return;
      }
      const category = event.target.closest('[data-model-category]');
      if (category) {
        selectCategory(category.dataset.modelCategory);
        renderPage();
        return;
      }
      if (event.target.closest('[data-model-scroll-builder]')) {
        scrollToId('model-builder-card');
        return;
      }
      if (event.target.closest('[data-model-scroll-data]')) {
        scrollToId('model-data-card');
        return;
      }
      if (event.target.closest('[data-model-send]')) {
        sendOrder();
        return;
      }
      const open = event.target.closest('[data-model-open]');
      if (open) return openBuilder(open.dataset.modelOpen);
      const comboButton = event.target.closest('[data-model-combo]');
      if (comboButton) return openCombo(comboButton.dataset.modelCombo);
      const editSlot = event.target.closest('[data-model-edit-slot]');
      if (editSlot && state.active?.comboId) {
        const index = Number(editSlot.dataset.modelEditSlot);
        const completed = state.active.completedSlots[index];
        if (completed) {
          state.active.slotIndex = index;
          const options = (completed.optionIds || [])
            .map(optionById)
            .filter(Boolean);
          state.draft = {
            sizeId: completed.sizeId,
            optionIds: options
              .filter((option) => option.category !== 'syrup')
              .map((option) => option.id),
            sauceId:
              options.find((option) => option.category === 'syrup')?.id || null,
            optionLayers: {},
            quantity: 1,
            note: '',
            favoriteName: '',
            halfIceCreamId: null,
            halfIceCream: false,
            mousseOptionId: completed.includedMousseId || null
          };
          persistComboDraft();
          renderOverlay();
        }
        return;
      }
      if (event.target.closest('[data-model-copy-slot]')) {
        const firstSlot = state.active?.completedSlots?.[0];
        if (firstSlot) {
          const options = (firstSlot.optionIds || [])
            .map(optionById)
            .filter(Boolean);
          state.draft.optionIds = options
            .filter((option) => option.category !== 'syrup')
            .map((option) => option.id);
          state.draft.sauceId =
            options.find((option) => option.category === 'syrup')?.id || null;
          state.draft.mousseOptionId = firstSlot.includedMousseId || null;
          state.draft.optionLayers = {};
          renderOverlay();
        }
        return;
      }
      if (event.target.closest('[data-model-open-drawer]')) {
        scrollToId('model-cart-card');
        return;
      }
      if (event.target.closest('[data-model-close]')) {
        if (
          state.active?.comboId &&
          state.active.completedSlots.length <
            (state.menu?.combos?.find(
              (item) => item.id === state.active.comboId
            )?.slots?.length || 0) &&
          !window.confirm(
            'A montagem do combo ainda está incompleta. Sair e apagar o progresso?'
          )
        )
          return;
        state.active = null;
        state.draft = null;
        persistComboDraft();
        renderPage();
        return;
      }
      const size = event.target.closest('[data-model-size]');
      if (size) {
        state.draft.sizeId = Number(size.dataset.modelSize);
        renderOverlay();
        return;
      }
      const layer = event.target.closest('[data-model-layer]');
      if (layer) {
        const [idText, direction] = layer.dataset.modelLayer.split(':');
        const id = Number(idText),
          current = layerCount(state.draft.optionLayers, id);
        state.draft.optionLayers[id] = Math.max(
          1,
          Math.min(MAX_LAYERS, current + (direction === '+' ? 1 : -1))
        );
        renderOverlay();
        return;
      }
      const optionButton = event.target.closest('[data-model-option]');
      if (optionButton) {
        const id = Number(optionButton.dataset.modelOption),
          index = state.draft.optionIds.indexOf(id),
          option = optionById(id);
        if (index >= 0) {
          state.draft.optionIds.splice(index, 1);
          delete state.draft.optionLayers[id];
        } else if (
          option?.category !== 'topping' ||
          state.draft.optionIds.filter(
            (selectedId) => optionById(selectedId)?.category === 'topping'
          ).length < Number(state.store?.maxFreeToppings || 5)
        )
          state.draft.optionIds.push(id);
        else
          toast(
            `Escolha até ${Number(state.store?.maxFreeToppings || 5)} acompanhamentos.`
          );
        renderOverlay();
        return;
      }
      const sauce = event.target.closest('[data-model-sauce]');
      if (sauce) {
        const id = Number(sauce.dataset.modelSauce);
        if (Number(state.draft.sauceId) === id) {
          state.draft.sauceId = null;
          delete state.draft.optionLayers[id];
        } else {
          if (state.draft.sauceId)
            delete state.draft.optionLayers[state.draft.sauceId];
          state.draft.sauceId = id;
        }
        renderOverlay();
        return;
      }
      const mousse = event.target.closest('[data-model-mousse]');
      if (mousse) {
        state.draft.mousseOptionId = String(mousse.dataset.modelMousse);
        renderOverlay();
        return;
      }
      if (event.target.closest('[data-model-qty]')) {
        state.draft.quantity = Math.min(
          20,
          Math.max(
            1,
            state.draft.quantity +
              (event.target.closest('[data-model-qty]').dataset.modelQty === '+'
                ? 1
                : -1)
          )
        );
        renderOverlay();
        return;
      }
      if (event.target.closest('[data-model-save-favorite]')) {
        saveFavorite();
        return;
      }
      if (event.target.closest('[data-model-add]')) {
        state.draft.note = r.querySelector('[data-model-note]')?.value || '';
        addDraft();
        return;
      }
      const favoriteAdd = event.target.closest('[data-model-favorite-add]');
      if (favoriteAdd) {
        const favorite = state.favorites.find(
          (item) => String(item.id) === favoriteAdd.dataset.modelFavoriteAdd
        );
        if (favorite) addFavoriteToCart(favorite);
        return;
      }
      const favoriteRemove = event.target.closest(
        '[data-model-favorite-remove]'
      );
      if (favoriteRemove) {
        state.favorites = state.favorites.filter(
          (item) =>
            String(item.id) !== favoriteRemove.dataset.modelFavoriteRemove
        );
        persistFavorites();
        renderCatalog();
        toast('Favorito removido.');
        return;
      }
      const remove = event.target.closest('[data-model-remove]');
      if (remove) {
        state.cart = state.cart.filter(
          (item) => String(item.id) !== remove.dataset.modelRemove
        );
        persistCart();
        renderOverlay();
        renderSticky();
        return;
      }
      const cartQty = event.target.closest('[data-model-cart-qty]');
      if (cartQty) {
        const [id, direction] = cartQty.dataset.modelCartQty.split(':');
        const item = state.cart.find((entry) => String(entry.id) === id);
        if (item)
          item.quantity = Math.min(
            20,
            Math.max(1, Number(item.quantity) + (direction === '+' ? 1 : -1))
          );
        persistCart();
        renderOverlay();
        renderSticky();
        return;
      }
      if (event.target.closest('[data-model-coupon]')) return validateCoupon();
      const delivery = event.target.closest('[data-model-delivery]');
      if (delivery) {
        state.delivery = delivery.dataset.modelDelivery;
        renderOverlay();
        return;
      }
      const payment = event.target.closest('[data-model-payment]');
      if (payment) {
        state.payment = payment.dataset.modelPayment;
        if (state.payment !== 'Dinheiro') {
          state.needsChange = '';
          state.changeFor = '';
        }
        renderOverlay();
        return;
      }
      if (event.target.closest('[data-model-forget-details]')) {
        try {
          localStorage.removeItem(DETAILS_KEY);
        } catch {}
        state.customerName = '';
        state.phone = '';
        state.address = '';
        state.zoneId = '';
        state.rememberDetails = false;
        renderOverlay();
        toast('Dados lembrados apagados deste aparelho.');
        return;
      }
    });
    r.addEventListener('change', (event) => {
      if (event.target.matches('[data-model-half-toggle]')) {
        state.draft.halfIceCream = event.target.checked;
        if (!event.target.checked) state.draft.halfIceCreamId = null;
        renderOverlay();
        return;
      }
      if (event.target.matches('[data-model-half-flavor]')) {
        state.draft.halfIceCreamId = Number(
          event.target.dataset.modelHalfFlavor
        );
        state.draft.halfIceCream = true;
        renderOverlay();
        return;
      }
      if (event.target.matches('input[name="model-needs-change"]')) {
        state.needsChange = event.target.value;
        if (state.needsChange === 'no') state.changeFor = '';
        renderOverlay();
        return;
      }
      if (event.target.id === 'model-zone') {
        state.zoneId = event.target.value;
        renderPage();
      }
      if (event.target.id === 'model-schedule')
        state.scheduleValue = event.target.value;
      if (event.target.id === 'model-spoons') {
        state.spoons = Math.max(
          0,
          Math.min(
            Number(state.store?.maxSpoons || 10),
            Number(event.target.value) || 0
          )
        );
        renderPage();
      }
      if (event.target.matches('[data-model-remember]')) {
        state.rememberDetails = event.target.checked;
        if (!state.rememberDetails) {
          try {
            localStorage.removeItem(DETAILS_KEY);
          } catch {}
        }
      }
    });
    r.addEventListener('input', (event) => {
      if (event.target.matches('[data-model-favorite-name]') && state.draft)
        state.draft.favoriteName = event.target.value;
      if (event.target.id === 'model-change-for')
        state.changeFor = event.target.value;
      if (event.target.id === 'model-coupon')
        state.couponDraft = event.target.value;
      if (
        ['model-name', 'model-phone', 'model-address', 'model-notes'].includes(
          event.target.id
        )
      )
        syncCheckoutFields();
    });
  }
  async function api(path, options = {}) {
    const token = localStorage.getItem('acaiCustomerToken');
    const response = await fetch('/api' + path, {
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {})
      },
      ...options
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok)
      throw new Error(data.error || 'Não foi possível concluir.');
    return data;
  }
  async function init() {
    const r = root();
    if (!r) return;
    r.innerHTML = shell();
    bind();
    try {
      const savedPix = JSON.parse(
        sessionStorage.getItem(PIX_CONFIRMATION_KEY) || 'null'
      );
      if (
        savedPix &&
        typeof savedPix === 'object' &&
        typeof savedPix.payload === 'string' &&
        savedPix.payload.startsWith('000201') &&
        savedPix.payload.length <= 2048
      ) {
        let whatsappUrl = '';
        try {
          const url = new URL(String(savedPix.whatsappUrl || ''));
          if (url.protocol === 'https:' && url.hostname === 'wa.me')
            whatsappUrl = url.href;
        } catch {}
        state.pixConfirmation = {
          orderCode: String(savedPix.orderCode || '').slice(0, 40),
          amountCents: Math.max(0, Number(savedPix.amountCents) || 0),
          pixName: String(savedPix.pixName || '').slice(0, 60),
          payload: savedPix.payload,
          whatsappUrl,
          expiresAt: Math.max(0, Number(savedPix.expiresAt) || 0)
        };
      }
    } catch {
      try {
        sessionStorage.removeItem(PIX_CONFIRMATION_KEY);
      } catch {}
    }
    if (state.pixConfirmation) renderOverlay();
    try {
      const savedDetails = JSON.parse(
        localStorage.getItem(DETAILS_KEY) || 'null'
      );
      if (savedDetails) {
        state.customerName = String(savedDetails.customerName || '');
        state.phone = String(savedDetails.phone || '');
        state.address = String(savedDetails.address || '');
        state.zoneId = String(savedDetails.zoneId || '');
        state.rememberDetails = true;
      }
      const favorites = JSON.parse(localStorage.getItem(FAVORITES_KEY) || '[]');
      state.favorites = Array.isArray(favorites)
        ? favorites
            .filter(
              (item) =>
                item &&
                typeof item === 'object' &&
                String(item.name || '').trim().length >= 2 &&
                Number.isFinite(Number(item.productId)) &&
                Number.isFinite(Number(item.sizeId))
            )
            .slice(0, 20)
        : [];
    } catch {
      state.favorites = [];
    }
    const header = document.querySelector('.header-cta[href="#pedido"]');
    if (header && !header.dataset.modelBound) {
      header.dataset.modelBound = '1';
      header.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        document
          .querySelector('#cardapio')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setTimeout(() => scrollToId('model-cart-card'), 500);
      });
    }
    // O catálogo não depende dos horários nem das configurações da loja.
    void api('/menu')
      .then((menu) => {
        state.menu = menu;
        state.zones = menu.zones || [];
        state.products = (menu.products || []).filter(
          (product) => product.sizes?.length
        );
        try {
          const saved = JSON.parse(
            localStorage.getItem(COMBO_DRAFT_KEY) || 'null'
          );
          const combo = menu.combos?.find(
            (entry) => entry.id === saved?.active?.comboId
          );
          if (
            combo &&
            saved.active.slotIndex < combo.slots.length &&
            Array.isArray(saved.active.completedSlots)
          ) {
            state.active = saved.active;
            state.draft = saved.draft;
            state.category = 'Combos';
          } else localStorage.removeItem(COMBO_DRAFT_KEY);
        } catch {
          localStorage.removeItem(COMBO_DRAFT_KEY);
        }
        try {
          state.cart = JSON.parse(
            localStorage.getItem('acaiModelCart') || '[]'
          ).filter(
            (item) =>
              item?.product &&
              Number.isInteger(Number(item.quantity)) &&
              Number(item.quantity) > 0 &&
              Number(item.quantity) <= 20 &&
              (item.type === 'combo'
                ? state.menu.combos?.some((combo) => combo.id === item.comboId)
                : productSize(item.product, item.sizeId))
          );
        } catch {
          state.cart = [];
        }
        if (!state.active) selectCategory(state.category);
        renderPage();
        if (typeof loadReviews === 'function') loadReviews();
      })
      .catch((error) => {
        const page = r.querySelector('#model-page');
        if (page)
          page.innerHTML = `<p class="model-empty" role="alert">${esc(error.message || 'Não foi possível carregar o cardápio. Tente novamente.')}</p>`;
      });
    void api('/store')
      .then((storeData) => {
        state.store = storeData;
        if (typeof store !== 'undefined') store = storeData;
        if (typeof paintStoreBanner === 'function') paintStoreBanner();
        renderPage();
      })
      .catch((error) =>
        console.warn(
          'Não foi possível carregar as configurações da loja.',
          error
        )
      );
    void api('/schedule-slots')
      .then((schedule) => {
        state.schedule = schedule.days || [];
        state.scheduleLoaded = true;
        renderPage();
      })
      .catch((error) =>
        console.warn('Não foi possível carregar os horários de entrega.', error)
      );
  }
  window.initModelOrderUI = init;
})();
