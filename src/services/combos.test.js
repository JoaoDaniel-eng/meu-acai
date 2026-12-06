import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ComboError,
  avulsoItemCount,
  comboOrderItem,
  flattenComboSlots,
  hasCombo,
  validateComboDefinition,
  validateComboOptions,
  validateComboSelection
} from './combos.js';

const sizes = [
  { id: 1, name: '300 ml', active: true, product_type: 'traditional' },
  { id: 2, name: '500 ml', active: true, product_type: 'traditional' },
  { id: 3, name: '700 ml', active: true, product_type: 'traditional' },
  { id: 4, name: 'Pote de 1 litro', active: true, product_type: 'traditional' },
  { id: 5, name: '400 ml', active: true, product_type: 'truffled' }
];
const definition = (overrides = {}) => ({
  id: 'combo-teste',
  name: 'Combo Teste',
  description: 'Descrição de teste.',
  imageUrl: '/images/acai-tradicional-cliente.webp',
  priceCents: 4000,
  active: true,
  sortOrder: 0,
  slots: [
    { id: 'acai-1', name: 'Açaí 1', type: 'acai', sizeId: 2, required: true },
    { id: 'acai-2', name: 'Açaí 2', type: 'acai', sizeId: 2, required: true }
  ],
  ...overrides
});

test('validateComboDefinition normaliza id e mantém tamanhos fixos de açaí tradicional', () => {
  const result = validateComboDefinition(
    definition({ id: ' COMBO-TESTE ' }),
    sizes
  );
  assert.equal(result.id, 'combo-teste');
  assert.equal(result.slots[0].sizeId, 2);
  assert.equal(result.slots[0].acceptsPaidExtras, false);
});

test('mousse inclusa: exibe e valida somente opções cadastradas no slot e exige uma escolha', () => {
  const combo = validateComboDefinition(
    definition({
      slots: [
        {
          id: 'acai-1',
          name: 'Açaí',
          type: 'acai',
          sizeId: 2,
          required: true,
          includedMousses: [
            { id: 'morango', name: 'Mousse de Morango' },
            { id: 'maracuja', name: 'Mousse de Maracujá' }
          ]
        }
      ]
    }),
    sizes
  );
  const selected = validateComboSelection(combo, [
    { slotId: 'acai-1', sizeId: 2, optionIds: [], includedMousseId: 'maracuja' }
  ]);
  assert.deepEqual(selected[0].includedMousse, {
    id: 'maracuja',
    name: 'Mousse de Maracujá'
  });
  assert.throws(
    () =>
      validateComboSelection(combo, [
        { slotId: 'acai-1', sizeId: 2, optionIds: [] }
      ]),
    /Escolha uma das mousses/
  );
  assert.throws(
    () =>
      validateComboDefinition(
        definition({
          slots: [
            {
              id: 'acai-1',
              name: 'Açaí',
              type: 'acai',
              sizeId: 2,
              includedMousses: [
                { id: 'same', name: 'Morango' },
                { id: 'same', name: 'Maracujá' }
              ]
            }
          ]
        }),
        sizes
      ),
    /opções de mousse.*inválidas/
  );
});

test('validateComboDefinition recusa preço, imagem, slot, tamanho ou id inválidos', () => {
  assert.throws(
    () => validateComboDefinition(definition({ priceCents: 4.5 }), sizes),
    ComboError
  );
  assert.throws(
    () =>
      validateComboDefinition(
        definition({ imageUrl: 'javascript:alert(1)' }),
        sizes
      ),
    ComboError
  );
  assert.throws(
    () => validateComboDefinition(definition({ slots: [] }), sizes),
    ComboError
  );
  assert.throws(
    () => validateComboDefinition(definition({ id: 'ID suspeito' }), sizes),
    ComboError
  );
  assert.throws(
    () =>
      validateComboDefinition(
        definition({ slots: [{ id: 'acai-1', type: 'acai', sizeId: 5 }] }),
        sizes
      ),
    ComboError
  );
  assert.throws(
    () =>
      validateComboDefinition(
        definition({ slots: [{ id: 'acai-1', type: 'sorvete', sizeId: 2 }] }),
        sizes
      ),
    ComboError
  );
  assert.throws(
    () =>
      validateComboDefinition(
        definition({
          slots: [
            { id: 'acai-1', type: 'acai', sizeId: 2, acceptsPaidExtras: true }
          ]
        }),
        sizes
      ),
    ComboError
  );
});

test('validateComboSelection exige todos os slots e recusa slots repetidos, tamanhos trocados e opções ruins', () => {
  const combo = validateComboDefinition(definition(), sizes);
  const slot = (slotId) => ({ slotId, sizeId: 2, optionIds: [10] });
  assert.equal(
    validateComboSelection(combo, [slot('acai-1'), slot('acai-2')]).length,
    2
  );
  assert.throws(
    () => validateComboSelection(combo, [slot('acai-1')]),
    /obrigatório/
  );
  assert.throws(
    () => validateComboSelection(combo, [slot('acai-1'), slot('acai-1')]),
    /desconhecido ou repetido/
  );
  assert.throws(
    () =>
      validateComboSelection(combo, [
        { ...slot('acai-1'), sizeId: 3 },
        slot('acai-2')
      ]),
    /não corresponde/
  );
  assert.throws(
    () =>
      validateComboSelection(combo, [
        { ...slot('acai-1'), optionLayers: { 10: 2 } },
        slot('acai-2')
      ]),
    /Camadas extras/
  );
  assert.throws(
    () =>
      validateComboSelection(combo, [
        { ...slot('acai-1'), halfIceCreamId: 3 },
        slot('acai-2')
      ]),
    /metade sorvete/
  );
});

test('validateComboOptions permite apenas topping/calda grátis dentro dos limites', () => {
  validateComboOptions(
    [
      { id: 1, category: 'topping', price_cents: 0 },
      { id: 2, category: 'syrup', price_cents: 0 }
    ],
    2
  );
  assert.throws(
    () => validateComboOptions([{ category: 'extra', price_cents: 0 }]),
    /somente/
  );
  assert.throws(
    () => validateComboOptions([{ category: 'topping', price_cents: 100 }]),
    /somente/
  );
  assert.throws(
    () =>
      validateComboOptions(
        [
          { category: 'topping', price_cents: 0 },
          { category: 'topping', price_cents: 0 }
        ],
        1
      ),
    /até 1/
  );
  assert.throws(
    () =>
      validateComboOptions([
        { category: 'syrup', price_cents: 0 },
        { category: 'syrup', price_cents: 0 }
      ]),
    /no máximo uma calda/
  );
});

test('linha de combo é um item de preço fechado e seus slots podem ser achatados para estoque', () => {
  const item = comboOrderItem(
    {
      id: 'combo',
      name: 'Casal',
      description: '',
      image_url: '',
      price_cents: 4000
    },
    [
      { slotId: 'a1', sizeId: 2, quantity: 1 },
      { slotId: 'a2', sizeId: 2, quantity: 1 }
    ]
  );
  assert.equal(item.type, 'combo');
  assert.equal(item.quantity, 1);
  assert.equal(item.lineTotalCents, 4000);
  assert.deepEqual(
    flattenComboSlots([item, { sizeId: 3, quantity: 2 }]).map((x) => x.sizeId),
    [2, 2, 3]
  );
  assert.equal(avulsoItemCount([item, { sizeId: 3, quantity: 2 }]), 2);
  assert.equal(hasCombo([item]), true);
  assert.equal(hasCombo([{ sizeId: 3 }]), false);
});
