let comboSizes = [];
let comboRows = [];
const comboMoney = (cents) => (Number(cents || 0) / 100).toFixed(2);
function comboSlotFields(slots = []) {
  return (
    slots.length
      ? slots
      : [
          {
            id: 'acai-1',
            name: 'Açaí 1',
            type: 'acai',
            sizeId: '',
            required: true,
            acceptsPaidExtras: false
          }
        ]
  )
    .map(
      (slot, index) =>
        `<div class="combo-slot-row"><label>Nome do slot<input data-slot-name value="${esc(slot.name || `Açaí ${index + 1}`)}" maxlength="80"></label><label>Tamanho<select data-slot-size required><option value="">Escolha o tamanho</option>${comboSizes.map((size) => `<option value="${size.id}" ${Number(slot.sizeId) === Number(size.id) ? 'selected' : ''}>${esc(size.name)}${size.active ? '' : ' (inativo)'}</option>`).join('')}</select></label><input type="hidden" data-slot-mousses value="${esc(JSON.stringify(slot.includedMousses || []))}"><button type="button" class="button button-danger button-small" data-remove-slot>Remover slot</button></div>`
    )
    .join('');
}
function comboForm(combo = null) {
  const c = combo || {
    id: '',
    name: '',
    description: '',
    image_url: '',
    price_cents: 0,
    active: true,
    sort_order: comboRows.length,
    slots: []
  };
  return `<form class="combo-admin-form" data-combo-id="${esc(c.id)}"><div class="combo-fields"><label>Identificador<input name="id" value="${esc(c.id)}" required minlength="2" maxlength="80" pattern="[a-z0-9_-]+" ${combo ? 'readonly' : ''} placeholder="Ex.: combo-familia"></label><label>Nome<input name="name" value="${esc(c.name)}" required minlength="2" maxlength="120"></label><label>Preço fechado (R$)<input name="price" type="number" min="0.01" max="20000" step="0.01" value="${comboMoney(c.price_cents)}" required></label><label>Ordem de exibição<input name="sortOrder" type="number" min="0" max="100000" step="1" value="${Number(c.sort_order || 0)}" required></label><label class="combo-wide">Descrição<textarea name="description" maxlength="500" rows="2">${esc(c.description || '')}</textarea></label><label class="combo-wide">Imagem (HTTPS ou /images/)<input name="imageUrl" value="${esc(c.image_url || '')}" maxlength="1000"></label><label class="mini-check"><input name="active" type="checkbox" ${c.active ? 'checked' : ''}> Ativo no cardápio</label></div><h4>Açaís incluídos</h4><div class="combo-slot-list">${comboSlotFields(c.slots)}</div><button type="button" class="button button-outline button-small" data-add-slot>＋ Adicionar slot</button><p class="muted">Cada slot é montado separadamente. Somente acompanhamentos e caldas gratuitos serão aceitos.</p><p class="form-message" data-combo-message role="status"></p><button class="button button-primary">${combo ? 'Salvar alterações' : 'Cadastrar combo'}</button></form>`;
}
async function loadCombos() {
  const host = document.querySelector('#combos-admin');
  if (!host) return;
  const data = await api('/combos');
  comboSizes = data.sizes || [];
  comboRows = data.combos || [];
  host.innerHTML = `<div class="inventory-main-card"><h3>Novo combo</h3>${comboForm()}</div><div class="admin-option-list">${comboRows.map((combo) => `<section class="inventory-main-card"><h3>${esc(combo.name)} <small>${combo.active ? 'Ativo' : 'Inativo'}</small></h3>${comboForm(combo)}</section>`).join('') || '<p class="muted">Nenhum combo cadastrado.</p>'}</div>`;
}
document.addEventListener('click', (event) => {
  const add = event.target.closest('[data-add-slot]');
  if (add) {
    const form = add.closest('form');
    const list = form.querySelector('.combo-slot-list');
    if (list.children.length >= 10)
      return say('Cada combo pode ter no máximo 10 slots.');
    list.insertAdjacentHTML(
      'beforeend',
      comboSlotFields([
        {
          id: `acai-${list.children.length + 1}`,
          name: `Açaí ${list.children.length + 1}`,
          type: 'acai',
          sizeId: '',
          required: true,
          acceptsPaidExtras: false
        }
      ])
    );
  }
  const remove = event.target.closest('[data-remove-slot]');
  if (remove) remove.closest('.combo-slot-row').remove();
});
document.addEventListener('submit', async (event) => {
  const form = event.target.closest('.combo-admin-form');
  if (!form) return;
  event.preventDefault();
  const msg = form.querySelector('[data-combo-message]');
  try {
    const slots = [...form.querySelectorAll('.combo-slot-row')].map(
      (row, index) => ({
        id: `acai-${index + 1}`,
        name: row.querySelector('[data-slot-name]').value.trim(),
        type: 'acai',
        sizeId: Number(row.querySelector('[data-slot-size]').value),
        required: true,
        acceptsPaidExtras: false,
        includedMousses: JSON.parse(
          row.querySelector('[data-slot-mousses]').value || '[]'
        )
      })
    );
    const payload = {
      id: form.elements.id.value.trim().toLowerCase(),
      name: form.elements.name.value.trim(),
      description: form.elements.description.value.trim(),
      imageUrl: form.elements.imageUrl.value.trim(),
      priceCents: Math.round(Number(form.elements.price.value) * 100),
      sortOrder: Number(form.elements.sortOrder.value),
      active: form.elements.active.checked,
      slots
    };
    if (!slots.length) throw new Error('Adicione pelo menos um slot.');
    msg.textContent = 'Salvando…';
    await api(
      payload.id && form.dataset.comboId
        ? `/combos/${encodeURIComponent(payload.id)}`
        : '/combos',
      {
        method: form.dataset.comboId ? 'PUT' : 'POST',
        body: JSON.stringify(payload)
      }
    );
    say('Combo salvo.');
    await loadCombos();
  } catch (error) {
    msg.textContent = error.message;
    msg.classList.add('error-message');
  }
});
