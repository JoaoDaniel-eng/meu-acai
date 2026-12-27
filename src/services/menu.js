// Corrige dados legados na resposta pública sem alterar o banco.
// Algumas versões antigas cadastraram os sabores de sorvete com product_type='traditional'.
const legacyTruffledNames = new Set([
  'ninho com brigadeiro e nutella',
  'brigadeiro e nutella com maracuja',
  'brigadeiro com nutella e pacoca'
]);

export function publicProductType(product) {
  const type = String(product?.type ?? product?.product_type ?? '')
    .trim()
    .toLowerCase();
  const name = String(product?.name ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase('pt-BR');

  if (type === 'traditional') {
    if (/^sorvete\s+de\b/.test(name)) return 'ice_cream';
    if (legacyTruffledNames.has(name)) return 'truffled';
  }

  return type;
}

// Botão "só açaí" do painel (settings.ice_cream_paused) + 2026-12-27: a loja pediu para trabalhar só com açaí neste domingo (calor + freezer
// não aguenta o sorvete). Sorvetes somem do cardápio e dos pedidos só nesta data
// (horário de Brasília) e voltam sozinhos no dia seguinte, sem mexer no banco/painel.
export function iceCreamPaused(settings = {}, date = new Date()) {
  if (settings?.ice_cream_paused === 'true') return true;
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date);
  return today === '2026-12-27';
}

export function iceCreamPausedOn(date = new Date()) {
  return iceCreamPaused({}, date);
}
