const MAX_NAME = 120;
const MAX_DESCRIPTION = 500;
const MAX_SLOTS = 10;
const MAX_PRICE_CENTS = 2000000;
const VALID_OPTION_CATEGORIES = new Set(['topping', 'syrup']);
const SAFE_ID = /^[a-z0-9][a-z0-9_-]{1,79}$/;

export class ComboError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = 'ComboError';
    this.status = status;
  }
}

const trim = (value, max) =>
  String(value ?? '')
    .trim()
    .slice(0, max);
const validImageUrl = (value) =>
  !value || /^(https:\/\/|\/images\/)/i.test(value);

// Validação comum a create/update: o banco guarda slots configuráveis, mas o
// produto inicial suporta apenas slots de açaí com tamanho fixo e extras pagos bloqueados.
export function validateComboDefinition(raw, sizes = []) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new ComboError('Cadastro do combo inválido.');
  const id = trim(raw.id, 80).toLowerCase();
  if (!SAFE_ID.test(id))
    throw new ComboError(
      'O identificador deve usar letras minúsculas, números, hífen ou sublinhado.'
    );
  const name = trim(raw.name, MAX_NAME);
  if (name.length < 2) throw new ComboError('Informe um nome de combo.');
  const description = trim(raw.description, MAX_DESCRIPTION);
  const imageUrl = trim(raw.imageUrl, 1000);
  if (!validImageUrl(imageUrl))
    throw new ComboError(
      'A imagem deve usar HTTPS ou um caminho local em /images/.'
    );
  const priceCents = Number(raw.priceCents);
  if (
    !Number.isInteger(priceCents) ||
    priceCents < 1 ||
    priceCents > MAX_PRICE_CENTS
  )
    throw new ComboError('Informe um preço em centavos válido.');
  if (typeof raw.active !== 'boolean')
    throw new ComboError('Informe se o combo está ativo.');
  const sortOrder = Number(raw.sortOrder);
  if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 100000)
    throw new ComboError('Ordem de exibição inválida.');
  if (
    !Array.isArray(raw.slots) ||
    raw.slots.length < 1 ||
    raw.slots.length > MAX_SLOTS
  )
    throw new ComboError(`Cada combo deve ter de 1 a ${MAX_SLOTS} slots.`);

  const seenSlots = new Set();
  const slots = raw.slots.map((slot, index) => {
    if (!slot || typeof slot !== 'object' || Array.isArray(slot))
      throw new ComboError(`O slot ${index + 1} é inválido.`);
    const slotId = trim(slot.id || `slot-${index + 1}`, 40);
    if (!SAFE_ID.test(slotId) || seenSlots.has(slotId))
      throw new ComboError(
        `Identificador inválido ou repetido no slot ${index + 1}.`
      );
    seenSlots.add(slotId);
    const slotName = trim(slot.name || `Açaí ${index + 1}`, 80);
    if (slotName.length < 2)
      throw new ComboError(`Informe o nome do slot ${index + 1}.`);
    if (slot.type !== 'acai')
      throw new ComboError(
        'Atualmente, os slots disponíveis são do tipo açaí tradicional.'
      );
    const sizeId = Number(slot.sizeId);
    if (!Number.isInteger(sizeId) || sizeId < 1)
      throw new ComboError(`Escolha o tamanho fixo do slot ${index + 1}.`);
    if (sizes.length) {
      const size = sizes.find((candidate) => Number(candidate.id) === sizeId);
      if (!size || size.active === false || size.product_type !== 'traditional')
        throw new ComboError(
          `O tamanho do slot “${slotName}” não é um tamanho ativo de açaí tradicional.`
        );
    }
    const includedMousses = slot.includedMousses ?? [];
    if (!Array.isArray(includedMousses) || includedMousses.length > 10)
      throw new ComboError(
        `As opções de mousse do slot “${slotName}” são inválidas.`
      );
    const seenMousses = new Set();
    const normalizedMousses = includedMousses.map((mousse) => {
      const mousseId = trim(mousse?.id, 40).toLowerCase();
      const mousseName = trim(mousse?.name, 80);
      if (
        !SAFE_ID.test(mousseId) ||
        seenMousses.has(mousseId) ||
        mousseName.length < 2
      )
        throw new ComboError(
          `As opções de mousse do slot “${slotName}” são inválidas.`
        );
      seenMousses.add(mousseId);
      return { id: mousseId, name: mousseName };
    });
    if (
      slot.acceptsPaidExtras !== undefined &&
      slot.acceptsPaidExtras !== false
    )
      throw new ComboError('Adicionais pagos não são permitidos nos combos.');
    return {
      id: slotId,
      name: slotName,
      type: 'acai',
      sizeId,
      required: slot.required !== false,
      acceptsPaidExtras: false,
      ...(normalizedMousses.length
        ? { includedMousses: normalizedMousses }
        : {})
    };
  });

  return {
    id,
    name,
    description,
    imageUrl,
    priceCents,
    active: raw.active,
    sortOrder,
    slots
  };
}

export function validateComboSelection(combo, rawSlots) {
  if (!Array.isArray(rawSlots))
    throw new ComboError('Envie as montagens dos slots do combo.');
  if (rawSlots.length > MAX_SLOTS)
    throw new ComboError('Quantidade de slots inválida.');
  const configured = new Map(
    (combo.slots || []).map((slot) => [slot.id, slot])
  );
  const submitted = new Map();
  for (const raw of rawSlots) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
      throw new ComboError('Uma montagem do combo está inválida.');
    const slotId = String(raw.slotId || '');
    if (!configured.has(slotId) || submitted.has(slotId))
      throw new ComboError('O combo contém um slot desconhecido ou repetido.');
    const slot = configured.get(slotId);
    const sizeId = Number(raw.sizeId);
    if (slot.type !== 'acai' || sizeId !== Number(slot.sizeId))
      throw new ComboError(
        `O tamanho do slot “${slot.name}” não corresponde ao cadastro do combo.`
      );
    const includedMousseId =
      raw.includedMousseId == null || raw.includedMousseId === ''
        ? null
        : String(raw.includedMousseId);
    const allowedMousses = slot.includedMousses || [];
    const includedMousse =
      allowedMousses.find((mousse) => mousse.id === includedMousseId) || null;
    if (allowedMousses.length && !includedMousse)
      throw new ComboError(
        `Escolha uma das mousses inclusas no slot “${slot.name}”.`
      );
    if (!allowedMousses.length && includedMousseId !== null)
      throw new ComboError(`O slot “${slot.name}” não aceita mousse inclusa.`);
    if (raw.optionIds !== undefined && !Array.isArray(raw.optionIds))
      throw new ComboError(`As opções do slot “${slot.name}” são inválidas.`);
    const optionIds = [...new Set((raw.optionIds || []).map(Number))];
    if (
      optionIds.length > 30 ||
      optionIds.some((id) => !Number.isInteger(id) || id < 1)
    )
      throw new ComboError(`As opções do slot “${slot.name}” são inválidas.`);
    if (raw.optionLayers && Object.keys(raw.optionLayers).length)
      throw new ComboError('Camadas extras não são permitidas nos combos.');
    if (raw.halfIceCreamId)
      throw new ComboError(
        'A opção metade sorvete não está disponível nos combos.'
      );
    submitted.set(slotId, { slot, sizeId, optionIds, includedMousse });
  }
  for (const slot of combo.slots || []) {
    if (slot.required && !submitted.has(slot.id))
      throw new ComboError(
        `Monte o slot obrigatório “${slot.name}” antes de adicionar o combo.`
      );
  }
  return combo.slots
    .filter((slot) => submitted.has(slot.id))
    .map((slot) => submitted.get(slot.id));
}

export function validateComboOptions(options, maxFreeToppings = 5) {
  if (options.some((option) => !option))
    throw new ComboError('Uma opção do combo não está mais disponível.');
  if (
    options.some(
      (option) =>
        !VALID_OPTION_CATEGORIES.has(option.category) ||
        Number(option.price_cents) !== 0
    )
  )
    throw new ComboError(
      'Combos aceitam somente acompanhamentos e caldas gratuitos.'
    );
  if (
    options.filter((option) => option.category === 'topping').length >
    maxFreeToppings
  )
    throw new ComboError(
      `Escolha até ${maxFreeToppings} acompanhamentos gratuitos por açaí.`
    );
  if (options.filter((option) => option.category === 'syrup').length > 1)
    throw new ComboError('Escolha no máximo uma calda gratuita por açaí.');
}

export function comboOrderItem(combo, slots) {
  const price = Number(combo.price_cents);
  return {
    type: 'combo',
    comboId: combo.id,
    product: combo.name,
    description: combo.description,
    imageUrl: combo.image_url || '',
    quantity: 1,
    size: `${slots.length} ${slots.length === 1 ? 'item' : 'itens'}`,
    slots,
    unitPriceCents: price,
    lineTotalCents: price
  };
}

export function flattenComboSlots(items = []) {
  return items.flatMap((item) =>
    item?.type === 'combo'
      ? (item.slots || []).map((slot) => ({ ...slot, quantity: 1 }))
      : [item]
  );
}

export function avulsoItemCount(items = []) {
  return items.reduce(
    (sum, item) =>
      sum + (item?.type === 'combo' ? 0 : Number(item?.quantity || 0)),
    0
  );
}

export function hasCombo(items = []) {
  return items.some((item) => item?.type === 'combo');
}
