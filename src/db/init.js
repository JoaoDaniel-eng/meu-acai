import bcrypt from 'bcryptjs';
import { getPool } from './pool.js';
const schema = `
CREATE TABLE IF NOT EXISTS products (
  id SERIAL PRIMARY KEY, name VARCHAR(120) NOT NULL, description TEXT NOT NULL DEFAULT '',
  product_type VARCHAR(20) NOT NULL DEFAULT 'traditional' CHECK(product_type IN ('traditional','truffled','ice_cream')),
  image_url TEXT,
  active BOOLEAN NOT NULL DEFAULT TRUE, sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS product_sizes (
  id SERIAL PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  name VARCHAR(80) NOT NULL, price_cents INTEGER NOT NULL CHECK(price_cents >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE, sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE(product_id, name)
);
CREATE TABLE IF NOT EXISTS options (
  id SERIAL PRIMARY KEY, name VARCHAR(120) NOT NULL, category VARCHAR(30) NOT NULL CHECK(category IN ('topping','syrup','extra','mousse')),
  price_cents INTEGER NOT NULL DEFAULT 0 CHECK(price_cents >= 0), active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0, UNIQUE(name, category)
);
CREATE TABLE IF NOT EXISTS combos (
  id VARCHAR(80) PRIMARY KEY CHECK(id ~ '^[a-z0-9][a-z0-9_-]{1,79}$'),
  name VARCHAR(120) NOT NULL, description VARCHAR(500) NOT NULL DEFAULT '', image_url TEXT NOT NULL DEFAULT '',
  price_cents INTEGER NOT NULL CHECK(price_cents > 0 AND price_cents <= 2000000),
  active BOOLEAN NOT NULL DEFAULT TRUE, sort_order INTEGER NOT NULL DEFAULT 0,
  slots JSONB NOT NULL CHECK(jsonb_typeof(slots)='array'), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS delivery_zones (
  id SERIAL PRIMARY KEY, name VARCHAR(120) NOT NULL UNIQUE, fee_cents INTEGER NOT NULL CHECK(fee_cents >= 0),
  cup_surcharge_cents INTEGER NOT NULL DEFAULT 0 CHECK(cup_surcharge_cents >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS settings (
  key VARCHAR(80) PRIMARY KEY, value TEXT NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS customers (
  id BIGSERIAL PRIMARY KEY, name VARCHAR(120) NOT NULL, phone VARCHAR(15) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS orders (
  id BIGSERIAL PRIMARY KEY, customer_id BIGINT REFERENCES customers(id) ON DELETE SET NULL, order_code VARCHAR(20) NOT NULL UNIQUE, customer_name VARCHAR(120) NOT NULL,
  customer_phone VARCHAR(30) NOT NULL, address TEXT NOT NULL, neighborhood VARCHAR(120) NOT NULL,
  notes TEXT NOT NULL DEFAULT '', scheduled_for TIMESTAMPTZ, fulfillment VARCHAR(20) NOT NULL DEFAULT 'delivery' CHECK(fulfillment IN ('delivery','pickup','quick')),
  items JSONB NOT NULL, subtotal_cents INTEGER NOT NULL CHECK(subtotal_cents >= 0), delivery_fee_cents INTEGER NOT NULL CHECK(delivery_fee_cents >= 0),
  total_cents INTEGER NOT NULL CHECK(total_cents >= 0), status VARCHAR(30) NOT NULL DEFAULT 'new' CHECK(status IN ('new','preparing','out_for_delivery','delivered','cancelled')),
  whatsapp_opened BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS reviews (
  id BIGSERIAL PRIMARY KEY, customer_name VARCHAR(100) NOT NULL, rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL, approved BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS admins (
  id SERIAL PRIMARY KEY, email VARCHAR(255) NOT NULL UNIQUE, password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS developers (
  id SERIAL PRIMARY KEY, email VARCHAR(255) NOT NULL UNIQUE, password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS coupons (
  id SERIAL PRIMARY KEY, code VARCHAR(40) NOT NULL UNIQUE,
  discount_type VARCHAR(10) NOT NULL CHECK(discount_type IN ('percent','fixed')),
  discount_value INTEGER NOT NULL CHECK(discount_value > 0),
  min_subtotal_cents INTEGER NOT NULL DEFAULT 0 CHECK(min_subtotal_cents >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS orders_created_at_idx ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders(status);
CREATE INDEX IF NOT EXISTS reviews_approved_idx ON reviews(approved, created_at DESC);
CREATE TABLE IF NOT EXISTS loyalty_points (id BIGSERIAL PRIMARY KEY, order_id BIGINT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE, customer_phone VARCHAR(30) NOT NULL, points INTEGER NOT NULL CHECK(points >= 0), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
CREATE INDEX IF NOT EXISTS loyalty_phone_idx ON loyalty_points(customer_phone);
CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id BIGSERIAL PRIMARY KEY, admin_id INTEGER, admin_email VARCHAR(255) NOT NULL,
  action VARCHAR(20) NOT NULL, route TEXT NOT NULL, status_code INTEGER NOT NULL,
  ip_address VARCHAR(120), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS admin_audit_created_idx ON admin_audit_logs(created_at DESC);
CREATE TABLE IF NOT EXISTS client_errors (
  id BIGSERIAL PRIMARY KEY, kind VARCHAR(10) NOT NULL DEFAULT 'tela', message TEXT NOT NULL, source TEXT, line INTEGER, col INTEGER,
  stack TEXT, page TEXT, build VARCHAR(20), user_agent TEXT, ip_address VARCHAR(120), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS client_errors_created_idx ON client_errors(created_at DESC);
CREATE TABLE IF NOT EXISTS customer_favorites (
  id BIGSERIAL PRIMARY KEY, customer_id BIGINT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  name VARCHAR(60) NOT NULL, size_id INTEGER NOT NULL, option_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS customer_favorites_customer_idx ON customer_favorites(customer_id, created_at DESC);
CREATE TABLE IF NOT EXISTS inventory_items (
 id BIGSERIAL PRIMARY KEY, name VARCHAR(140) NOT NULL, unit VARCHAR(20) NOT NULL,
 quantity NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK(quantity>=0), minimum_quantity NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK(minimum_quantity>=0),
 unit_cost NUMERIC(14,4) NOT NULL DEFAULT 0 CHECK(unit_cost>=0), option_id INTEGER UNIQUE REFERENCES options(id) ON DELETE SET NULL,
 active BOOLEAN NOT NULL DEFAULT TRUE, auto_disable BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS inventory_recipes (
 id BIGSERIAL PRIMARY KEY, inventory_item_id BIGINT NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
 size_id INTEGER REFERENCES product_sizes(id) ON DELETE CASCADE, option_id INTEGER REFERENCES options(id) ON DELETE CASCADE,
 quantity NUMERIC(14,3) NOT NULL CHECK(quantity>0), CHECK ((size_id IS NOT NULL)::int + (option_id IS NOT NULL)::int = 1),
 UNIQUE(inventory_item_id,size_id,option_id)
);
CREATE TABLE IF NOT EXISTS inventory_movements (
 id BIGSERIAL PRIMARY KEY, inventory_item_id BIGINT NOT NULL REFERENCES inventory_items(id), movement_type VARCHAR(20) NOT NULL,
 quantity NUMERIC(14,3) NOT NULL CHECK(quantity>0), unit_cost NUMERIC(14,4) NOT NULL DEFAULT 0,
 reason TEXT, supplier VARCHAR(160), order_id BIGINT REFERENCES orders(id) ON DELETE SET NULL,
 idempotency_key VARCHAR(180) UNIQUE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS inventory_recipe_size_uidx ON inventory_recipes(inventory_item_id,size_id) WHERE size_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS inventory_recipe_option_uidx ON inventory_recipes(inventory_item_id,option_id) WHERE option_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS inventory_movements_item_idx ON inventory_movements(inventory_item_id,created_at DESC);
CREATE TABLE IF NOT EXISTS inventory_calibrations (
 id BIGSERIAL PRIMARY KEY, inventory_item_id BIGINT NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
 size_id INTEGER REFERENCES product_sizes(id) ON DELETE CASCADE, option_id INTEGER REFERENCES options(id) ON DELETE CASCADE,
 samples NUMERIC(14,3)[] NOT NULL, average_quantity NUMERIC(14,3) NOT NULL, approved BOOLEAN NOT NULL DEFAULT FALSE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), approved_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS cash_sessions (
  id BIGSERIAL PRIMARY KEY, opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), opened_by VARCHAR(254) NOT NULL,
  opening_cents INTEGER NOT NULL CHECK(opening_cents >= 0), open_notes TEXT NOT NULL DEFAULT '',
  closed_at TIMESTAMPTZ, closed_by VARCHAR(254), counted_cents INTEGER CHECK(counted_cents >= 0),
  expected_cents INTEGER, difference_cents INTEGER, close_notes TEXT NOT NULL DEFAULT '', summary JSONB
);
CREATE UNIQUE INDEX IF NOT EXISTS cash_sessions_one_open ON cash_sessions((TRUE)) WHERE closed_at IS NULL;
CREATE INDEX IF NOT EXISTS cash_sessions_opened_idx ON cash_sessions(opened_at DESC);
CREATE TABLE IF NOT EXISTS cash_movements (
  id BIGSERIAL PRIMARY KEY, session_id BIGINT NOT NULL REFERENCES cash_sessions(id) ON DELETE CASCADE,
  kind VARCHAR(20) NOT NULL CHECK(kind IN ('suprimento','sangria','despesa')),
  amount_cents INTEGER NOT NULL CHECK(amount_cents > 0), reason VARCHAR(200) NOT NULL,
  created_by VARCHAR(254) NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS cash_movements_session_idx ON cash_movements(session_id,created_at);
-- Aparelhos que aceitaram notificações push. Cliente: a linha existir já significa "quero o lembrete diário" (apagar = desligar).
-- O mesmo aparelho pode ter uma linha de cliente e uma de administrador (por isso a chave é endpoint + papel).
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id BIGSERIAL PRIMARY KEY, endpoint TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL,
  role VARCHAR(10) NOT NULL CHECK(role IN ('admin','customer')),
  admin_id INTEGER REFERENCES admins(id) ON DELETE CASCADE,
  customer_id BIGINT REFERENCES customers(id) ON DELETE CASCADE,
  last_daily_date DATE, user_agent VARCHAR(300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(endpoint, role)
);
CREATE INDEX IF NOT EXISTS push_subscriptions_role_idx ON push_subscriptions(role);
CREATE TABLE IF NOT EXISTS marketing_campaigns (
 id BIGSERIAL PRIMARY KEY, title VARCHAR(120) NOT NULL, message TEXT NOT NULL,
 offer_price VARCHAR(40) NOT NULL DEFAULT '', offer_url TEXT NOT NULL DEFAULT '/#cardapio',
 starts_at TIMESTAMPTZ, ends_at TIMESTAMPTZ, audience VARCHAR(30) NOT NULL DEFAULT 'all',
 push_sent INTEGER NOT NULL DEFAULT 0, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS marketing_campaigns_created_idx ON marketing_campaigns(created_at DESC);
`;
const products = [
  {
    name: 'Açaí tradicional',
    description: 'Monte do seu jeito com acompanhamentos e caldas.',
    sizes: [
      ['300 ml', 1300],
      ['400 ml', 1700],
      ['500 ml', 2000],
      ['700 ml', 2500],
      ['Pote de 1 litro', 4000]
    ]
  }
];
const options = [
  ...[
    'Paçoca',
    'Amendoim',
    'Leite em pó',
    'Chocoboll',
    'Sucrilhos',
    'Cocada branca',
    'Granola',
    'Granulado de chocolate',
    'Flocos de arroz'
  ].map((name, i) => ({ name, category: 'topping', price: 0, sort: i })),
  ...[
    'Morango',
    'Chocolate',
    'Menta',
    'Uva',
    'Banana caramelizada',
    'Maracujá'
  ].map((name, i) => ({ name, category: 'syrup', price: 0, sort: i })),
  ...[
    ['Nutella', 600],
    ['Creme de paçoca', 600],
    ['Creme de Ninho', 600],
    ['Creme de Ferrero Rocher', 600],
    ['Creme de Kinder Bueno', 600],
    ['Creme Sensação de morango', 600],
    ['Creme de Ovomaltine', 600],
    ['Creme de beijinho', 500],
    ['Creme de avelã', 500],
    ['Marshmallow', 300],
    ['Morango (fruta)', 400],
    ['Banana (fruta)', 200],
    ['Manga (fruta)', 400]
  ].map(([name, price], i) => ({ name, category: 'extra', price, sort: i })),
  ...[
    ['Mousse de maracujá', 500],
    ['Mousse de morango', 500],
    ['Mousse de limão', 500]
  ].map(([name, price], i) => ({ name, category: 'mousse', price, sort: i }))
];
// Taxas provisórias por faixas de distância a partir do Cruzeiro (Vale do Paquequer).
// A lista foi reduzida para bairros próximos; confirme a distância pela rota antes de ativar vendas.
const zones = [
  ['Cruzeiro', 500],
  ['Pessegueiros', 1000],
  ['Andradas', 1000],
  ['Santa Rita', 1000],
  ['Campo Limpo', 1000],
  ['Providência', 1500],
  ['Ponte Nova', 1500],
  ['Granja Mafra', 1500]
];
export async function initializeDatabase() {
  const db = getPool();
  await db.query(schema);
  await db.query('DROP TABLE IF EXISTS admin_login_attempts');
  // Momento da última troca de senha: tokens emitidos antes dela deixam de valer (ver services/sessionVersion.js).
  await db.query(
    'ALTER TABLE admins ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ'
  );
  // Bairros sem taxa podem cobrar um acréscimo por copo; o pedido guarda o total desse acréscimo.
  await db.query(
    'ALTER TABLE delivery_zones ADD COLUMN IF NOT EXISTS cup_surcharge_cents INTEGER NOT NULL DEFAULT 0 CHECK(cup_surcharge_cents >= 0)'
  );
  await db.query(
    'ALTER TABLE orders ADD COLUMN IF NOT EXISTS cup_surcharge_cents INTEGER NOT NULL DEFAULT 0 CHECK(cup_surcharge_cents >= 0)'
  );
  await db.query(
    'ALTER TABLE developers ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ'
  );
  // Auditoria compartilhada: 'admin' (painel da loja) ou 'dev' (painel do desenvolvedor). Linhas antigas viram 'admin'.
  await db.query(
    "ALTER TABLE admin_audit_logs ADD COLUMN IF NOT EXISTS actor VARCHAR(10) NOT NULL DEFAULT 'admin'"
  );
  await db.query(
    "ALTER TABLE products ADD COLUMN IF NOT EXISTS product_type VARCHAR(20) NOT NULL DEFAULT 'traditional'"
  );
  await db.query(
    'ALTER TABLE products ADD COLUMN IF NOT EXISTS image_url TEXT'
  );
  // Sorvetes: bancos antigos só aceitavam 'traditional' e 'truffled'. Troca a regra só se ela ainda não conhecer 'ice_cream'.
  await db.query(`DO $$ DECLARE c RECORD; BEGIN
    FOR c IN SELECT conname FROM pg_constraint WHERE conrelid='products'::regclass AND contype='c' AND pg_get_constraintdef(oid) LIKE '%product_type%' AND pg_get_constraintdef(oid) NOT LIKE '%ice_cream%' LOOP
      EXECUTE format('ALTER TABLE products DROP CONSTRAINT %I', c.conname);
      ALTER TABLE products ADD CONSTRAINT products_product_type_check CHECK(product_type IN ('traditional','truffled','ice_cream'));
    END LOOP;
  END $$`);
  await db.query('ALTER TABLE reviews ADD COLUMN IF NOT EXISTS photo TEXT');
  // Fotos novas ficam no armazenamento de arquivos (Cloudinary); o banco guarda só o endereço.
  await db.query('ALTER TABLE reviews ADD COLUMN IF NOT EXISTS photo_url TEXT');
  await db.query(
    'ALTER TABLE reviews ADD COLUMN IF NOT EXISTS photo_public_id TEXT'
  );
  await db.query(
    'ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS purchase_total NUMERIC(14,2) NOT NULL DEFAULT 0'
  );
  await db.query(
    'ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS capacity_quantity NUMERIC(14,3) NOT NULL DEFAULT 0'
  );
  await db.query(
    'UPDATE inventory_items SET capacity_quantity=quantity WHERE capacity_quantity=0 AND quantity>0'
  );
  await db.query(
    'ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS consumption_quantity NUMERIC(14,3)'
  );
  await db.query(
    'ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS consumption_unit VARCHAR(10)'
  );
  await db.query(
    'ALTER TABLE inventory_movements ADD COLUMN IF NOT EXISTS unit_cost NUMERIC(14,4) NOT NULL DEFAULT 0'
  );
  await db.query(
    'ALTER TABLE inventory_movements ADD COLUMN IF NOT EXISTS reason TEXT'
  );
  await db.query(
    'ALTER TABLE inventory_movements ADD COLUMN IF NOT EXISTS supplier VARCHAR(160)'
  );
  await db.query(
    'ALTER TABLE inventory_movements ADD COLUMN IF NOT EXISTS order_id BIGINT REFERENCES orders(id) ON DELETE SET NULL'
  );
  await db.query(
    'ALTER TABLE inventory_movements ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(180)'
  );
  await db.query(
    'CREATE UNIQUE INDEX IF NOT EXISTS inventory_movements_idempotency_uidx ON inventory_movements(idempotency_key) WHERE idempotency_key IS NOT NULL'
  );
  // Vincula automaticamente itens cujo nome corresponde exatamente a um acompanhamento existente.
  await db.query(`WITH candidates AS (
    SELECT DISTINCT ON (o.id) i.id AS item_id,o.id AS option_id
    FROM inventory_items i JOIN options o ON LOWER(TRIM(i.name))=LOWER(TRIM(o.name))
    WHERE i.active=true AND i.option_id IS NULL AND NOT EXISTS (SELECT 1 FROM inventory_items x WHERE x.option_id=o.id)
    ORDER BY o.id,i.id
  ) UPDATE inventory_items i SET option_id=c.option_id,auto_disable=TRUE FROM candidates c WHERE i.id=c.item_id`);
  // Consolida produtos duplicados criados por inicializações anteriores.
  // Mantém o produto mais antigo e transfere tamanhos que ainda não existam nele.
  await db.query(`
    WITH ranked_products AS (
      SELECT id,
             FIRST_VALUE(id) OVER (PARTITION BY LOWER(TRIM(name)) ORDER BY id) AS keeper_id
      FROM products
    )
    INSERT INTO product_sizes(product_id, name, price_cents, active, sort_order)
    SELECT rp.keeper_id, ps.name, ps.price_cents, ps.active, ps.sort_order
    FROM product_sizes ps
    JOIN ranked_products rp ON rp.id = ps.product_id
    WHERE rp.id <> rp.keeper_id
    ON CONFLICT(product_id, name) DO NOTHING
  `);
  await db.query(`
    WITH ranked_products AS (
      SELECT id,
             FIRST_VALUE(id) OVER (PARTITION BY LOWER(TRIM(name)) ORDER BY id) AS keeper_id
      FROM products
    )
    DELETE FROM products p
    USING ranked_products rp
    WHERE p.id = rp.id AND rp.id <> rp.keeper_id
  `);
  await db.query(
    'CREATE UNIQUE INDEX IF NOT EXISTS products_name_normalized_uidx ON products (LOWER(TRIM(name)))'
  );
  // Compatibilidade com bancos já existentes: adiciona a forma de pagamento sem apagar pedidos.
  await db.query(
    'ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_id BIGINT REFERENCES customers(id) ON DELETE SET NULL'
  );
  // Estoque por unidade (trufados): NULL = sem controle. O pedido guarda o que reservou para devolver no cancelamento.
  await db.query(
    'ALTER TABLE product_sizes ADD COLUMN IF NOT EXISTS stock_quantity INTEGER CHECK (stock_quantity IS NULL OR stock_quantity >= 0)'
  );
  await db.query(
    "ALTER TABLE orders ADD COLUMN IF NOT EXISTS unit_stock JSONB NOT NULL DEFAULT '{}'::jsonb"
  );
  await db.query(
    'ALTER TABLE customers ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()'
  );
  await db.query(
    'ALTER TABLE customers ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE'
  );
  await db.query(
    "ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_method VARCHAR(40) NOT NULL DEFAULT 'A combinar'"
  );
  await db.query(
    'ALTER TABLE orders ADD COLUMN IF NOT EXISTS change_for VARCHAR(30)'
  );
  await db.query(
    'ALTER TABLE orders ADD COLUMN IF NOT EXISTS coupon_code VARCHAR(40)'
  );
  await db.query(
    'ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount_cents INTEGER NOT NULL DEFAULT 0'
  );
  await db.query(
    'ALTER TABLE orders ADD COLUMN IF NOT EXISTS combo_discount_cents INTEGER NOT NULL DEFAULT 0'
  );
  await db.query(
    'ALTER TABLE orders ADD COLUMN IF NOT EXISTS estimated_minutes_min INTEGER NOT NULL DEFAULT 35'
  );
  await db.query(
    'ALTER TABLE orders ADD COLUMN IF NOT EXISTS estimated_minutes_max INTEGER NOT NULL DEFAULT 55'
  );
  // Colher: spoon_quantity = quantas colheres o cliente pediu; spoon_cents = quanto foi cobrado; needs_spoon = quantidade > 0.
  await db.query(
    'ALTER TABLE orders ADD COLUMN IF NOT EXISTS needs_spoon BOOLEAN NOT NULL DEFAULT FALSE'
  );
  await db.query(
    'ALTER TABLE orders ADD COLUMN IF NOT EXISTS spoon_cents INTEGER NOT NULL DEFAULT 0'
  );
  await db.query(
    'ALTER TABLE orders ADD COLUMN IF NOT EXISTS spoon_quantity INTEGER NOT NULL DEFAULT 0'
  );
  // Retirada na loja: bancos antigos só aceitavam 'delivery'. Troca a regra uma única vez (só se ainda for a antiga).
  await db.query(`DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='orders'::regclass AND contype='c' AND pg_get_constraintdef(oid) LIKE '%fulfillment%' AND pg_get_constraintdef(oid) NOT LIKE '%pickup%') THEN
      ALTER TABLE orders DROP CONSTRAINT orders_fulfillment_check;
      ALTER TABLE orders ADD CONSTRAINT orders_fulfillment_check CHECK(fulfillment IN ('delivery','pickup'));
    END IF;
  END $$`);
  // Pedido rápido (QR code na loja): bancos que ainda não aceitam 'quick' ganham a regra nova uma única vez.
  await db.query(`DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='orders'::regclass AND contype='c' AND pg_get_constraintdef(oid) LIKE '%fulfillment%' AND pg_get_constraintdef(oid) NOT LIKE '%quick%') THEN
      ALTER TABLE orders DROP CONSTRAINT orders_fulfillment_check;
      ALTER TABLE orders ADD CONSTRAINT orders_fulfillment_check CHECK(fulfillment IN ('delivery','pickup','quick'));
    END IF;
  END $$`);
  // Pedidos feitos quando a colher era só Sim/Não (1 colher) passam a ter quantidade 1.
  await db.query(
    'UPDATE orders SET spoon_quantity=1 WHERE needs_spoon AND spoon_quantity=0'
  );
  // Cupom de boas-vindas (5% na primeira compra, uso único): fica na tabela coupons, ligado a uma conta de cliente.
  // used_order_id é só um número (sem chave estrangeira) para o backup poder restaurar cupons antes dos pedidos.
  await db.query(
    "ALTER TABLE coupons ADD COLUMN IF NOT EXISTS kind VARCHAR(20) NOT NULL DEFAULT 'manual'"
  );
  await db.query(
    'ALTER TABLE coupons ADD COLUMN IF NOT EXISTS customer_id BIGINT REFERENCES customers(id) ON DELETE CASCADE'
  );
  await db.query(
    'ALTER TABLE coupons ADD COLUMN IF NOT EXISTS used_at TIMESTAMPTZ'
  );
  await db.query(
    'ALTER TABLE coupons ADD COLUMN IF NOT EXISTS used_order_id BIGINT'
  );
  await db.query(
    "CREATE UNIQUE INDEX IF NOT EXISTS coupons_one_welcome_per_customer_uidx ON coupons(customer_id) WHERE kind='welcome'"
  );
  for (const [key, value] of Object.entries({
    manual_closed: 'false',
    store_name: 'Açaí da Roça',
    whatsapp_number: process.env.WHATSAPP_NUMBER || '5521969081157',
    timezone: 'America/Sao_Paulo',
    opening_days: '2,3,4,5,6,0',
    opening_time: '13:30',
    closing_time: '22:00',
    minimum_schedule_minutes: '30',
    max_free_toppings: '5',
    combo_min_items: '2',
    combo_discount_percent: '0',
    free_delivery_min: '0',
    estimated_minutes_min: '35',
    estimated_minutes_max: '55',
    push_daily_enabled: 'true',
    push_daily_time: '16:30'
  }))
    await db.query(
      'INSERT INTO settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO NOTHING',
      [key, value]
    );
  // A loja não quer o desconto de combo: desliga uma única vez (0%). Se ela quiser religar depois, é só definir no painel: esta regra não roda de novo.
  const comboOff = await db.query(
    "INSERT INTO settings(key,value) VALUES('combo_disabled_v1','1') ON CONFLICT(key) DO NOTHING RETURNING key"
  );
  if (comboOff.rowCount)
    await db.query(
      "UPDATE settings SET value='0' WHERE key='combo_discount_percent'"
    );
  for (const product of products) {
    let productId = (
      await db.query(
        'SELECT id FROM products WHERE LOWER(TRIM(name))=LOWER(TRIM($1)) ORDER BY id LIMIT 1',
        [product.name]
      )
    ).rows[0]?.id;
    if (!productId)
      productId = (
        await db.query(
          'INSERT INTO products(name,description,sort_order) VALUES($1,$2,0) RETURNING id',
          [product.name, product.description]
        )
      ).rows[0].id;
    for (const [name, price] of product.sizes)
      await db.query(
        'INSERT INTO product_sizes(product_id,name,price_cents) VALUES($1,$2,$3) ON CONFLICT(product_id,name) DO NOTHING',
        [productId, name, price]
      );
  }
  // Sabores trufados são produtos independentes: o tamanho já determina o preço e não aceita adicionais.
  const truffledFlavors = [
    ['Trufado de Bueno', 'Kinder Bueno, Nutella e biscoito Kinder.'],
    [
      'Trufado Traquinas Sensação',
      'Sensação: creme de morango, Nutella ou creme de Ovomaltine e biscoito Traquinas.'
    ],
    ['Trufado Ferrero', 'Creme de Ferrero e bombom Ferrero Rocher.'],
    ['Trufado Maltine', 'Creme de Ovomaltine e KitKat.']
  ];
  for (const [index, [flavor, flavorDescription]] of truffledFlavors.entries()) {
    let productId = (
      await db.query(
        'SELECT id FROM products WHERE LOWER(TRIM(name))=LOWER(TRIM($1))',
        [flavor]
      )
    ).rows[0]?.id;
    if (!productId)
      productId = (
        await db.query(
          "INSERT INTO products(name,description,product_type,sort_order) VALUES($1,$2,'truffled',$3) RETURNING id",
          [flavor, flavorDescription, 100 + index]
        )
      ).rows[0].id;
    else
      await db.query(
        "UPDATE products SET product_type='truffled' WHERE id=$1",
        [productId]
      );
    for (const [sizeIndex, [sizeName, price]] of [
      ['300 ml', 2500],
      ['500 ml', 3500],
      ['700 ml', 4500],
      ['1 litro', 5700]
    ].entries())
      await db.query(
        'INSERT INTO product_sizes(product_id,name,price_cents,sort_order) VALUES($1,$2,$3,$4) ON CONFLICT(product_id,name) DO NOTHING',
        [productId, sizeName, price, sizeIndex]
      );
  }
  // Sorvetes: sabores são produtos próprios (como os trufados), com os mesmos tamanhos e preços do açaí tradicional.
  // Só são criados uma vez (marcador em settings): depois disso o painel manda, e um sabor excluído não volta no reinício.
  const iceCreamSeed = await db.query(
    "INSERT INTO settings(key,value) VALUES('ice_cream_seed_v1','1') ON CONFLICT(key) DO NOTHING RETURNING key"
  );
  if (iceCreamSeed.rowCount) {
    const baseProduct = (
      await db.query(
        "SELECT id FROM products WHERE product_type='traditional' ORDER BY sort_order,id LIMIT 1"
      )
    ).rows[0]?.id;
    for (const [index, flavor] of [
      'Sorvete de Pistache',
      'Sorvete de Flocos',
      'Sorvete de Ninho Trufado'
    ].entries()) {
      if (
        (
          await db.query(
            'SELECT 1 FROM products WHERE LOWER(TRIM(name))=LOWER(TRIM($1))',
            [flavor]
          )
        ).rowCount
      )
        continue;
      const productId = (
        await db.query(
          "INSERT INTO products(name,description,product_type,sort_order) VALUES($1,$2,'ice_cream',$3) RETURNING id",
          [flavor, 'Sorvete cremoso, no tamanho que você quiser.', 200 + index]
        )
      ).rows[0].id;
      if (baseProduct)
        await db.query(
          `INSERT INTO product_sizes(product_id,name,price_cents,active,sort_order)
          SELECT $1,name,price_cents,active,(ROW_NUMBER() OVER (ORDER BY sort_order,id))-1 FROM product_sizes WHERE product_id=$2
          ON CONFLICT(product_id,name) DO NOTHING`,
          [productId, baseProduct]
        );
    }
  }
  // Troca pontual solicitada pela loja: cria o sabor Creme com a foto do Ninho e desativa o Ninho apenas nesta migração.
  // O marcador só é gravado após todas as alterações; lock + transação evitam duplicatas em inicializações concorrentes.
  const cremeSwap = await db.connect();
  try {
    await cremeSwap.query('BEGIN');
    await cremeSwap.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
      'ice_cream_creme_swap_v1'
    ]);
    const alreadyApplied = await cremeSwap.query(
      'SELECT 1 FROM settings WHERE key=$1',
      ['ice_cream_creme_swap_v1']
    );
    if (!alreadyApplied.rowCount) {
      const flavorName = 'Sorvete de Creme';
      const imageUrl = '/images/sorvete-ninho-trufado-copo-card.webp';
      const existing = await cremeSwap.query(
        'SELECT id FROM products WHERE LOWER(TRIM(name))=LOWER(TRIM($1)) ORDER BY id LIMIT 1',
        [flavorName]
      );
      let productId;
      if (existing.rowCount) {
        productId = existing.rows[0].id;
        await cremeSwap.query(
          "UPDATE products SET product_type='ice_cream',image_url=$1,active=TRUE WHERE id=$2",
          [imageUrl, productId]
        );
      } else {
        const order = (
          await cremeSwap.query(
            "SELECT COALESCE(MAX(sort_order),199)+1 AS next FROM products WHERE product_type='ice_cream'"
          )
        ).rows[0].next;
        productId = (
          await cremeSwap.query(
            "INSERT INTO products(name,description,product_type,image_url,sort_order) VALUES($1,$2,'ice_cream',$3,$4) RETURNING id",
            [
              flavorName,
              'Sorvete cremoso, no tamanho que você quiser.',
              imageUrl,
              order
            ]
          )
        ).rows[0].id;
      }
      const baseProduct = (
        await cremeSwap.query(
          "SELECT id FROM products WHERE product_type='traditional' ORDER BY sort_order,id LIMIT 1"
        )
      ).rows[0]?.id;
      if (baseProduct)
        await cremeSwap.query(
          `INSERT INTO product_sizes(product_id,name,price_cents,active,sort_order)
          SELECT $1,name,price_cents,active,(ROW_NUMBER() OVER (ORDER BY sort_order,id))-1 FROM product_sizes WHERE product_id=$2
          ON CONFLICT(product_id,name) DO NOTHING`,
          [productId, baseProduct]
        );
      await cremeSwap.query(
        'UPDATE products SET active=FALSE WHERE LOWER(TRIM(name))=LOWER(TRIM($1))',
        ['Sorvete de Ninho Trufado']
      );
      await cremeSwap.query(
        "INSERT INTO settings(key,value) VALUES($1,'1') ON CONFLICT(key) DO NOTHING",
        ['ice_cream_creme_swap_v1']
      );
    }
    await cremeSwap.query('COMMIT');
  } catch (error) {
    await cremeSwap.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    cremeSwap.release();
  }
  for (const item of options)
    await db.query(
      'INSERT INTO options(name,category,price_cents,sort_order) VALUES($1,$2,$3,$4) ON CONFLICT(name,category) DO NOTHING',
      [item.name, item.category, item.price, item.sort]
    );
  // Combos de exemplo entram apenas uma vez; alterações feitas no painel não são sobrescritas no reinício.
  const comboSeed = await db.query(
    "INSERT INTO settings(key,value) VALUES('montable_combos_seed_v1','1') ON CONFLICT(key) DO NOTHING RETURNING key"
  );
  if (comboSeed.rowCount) {
    const baseProduct = (
      await db.query(
        "SELECT id FROM products WHERE product_type='traditional' ORDER BY sort_order,id LIMIT 1"
      )
    ).rows[0]?.id;
    const sizes = baseProduct
      ? (
          await db.query(
            'SELECT id,name FROM product_sizes WHERE product_id=$1',
            [baseProduct]
          )
        ).rows
      : [];
    const sizeId = (name) =>
      sizes.find((size) => size.name.toLowerCase() === name.toLowerCase())?.id;
    const includedMousses = [
      { id: 'morango', name: 'Mousse de Morango' },
      { id: 'maracuja', name: 'Mousse de Maracujá' }
    ];
    const catalog = [
      [
        'casal-delivery',
        'Casal Delivery',
        '2 açaís de 500 ml para montar separadamente. Nutella da casa grátis, inclusa no combo.',
        4000,
        ['500 ml', '500 ml']
      ],
      [
        'familia-delivery',
        'Família Delivery',
        '1 pote de 1 litro e 1 açaí de 500 ml para montar do seu jeito.',
        5200,
        ['Pote de 1 litro', '500 ml']
      ],
      [
        'acai-com-mousse',
        'Açaí com Mousse',
        '1 açaí de 500 ml para montar, com mousse de morango ou de maracujá à sua escolha.',
        2500,
        ['500 ml']
      ],
      [
        'noite-de-filme',
        'Noite de Filme',
        '2 açaís de 700 ml para montar separadamente, com gotas de chocolate grátis e banana fresca grátis, inclusas no combo.',
        4700,
        ['700 ml', '700 ml']
      ],
      [
        'pra-experimentar',
        'Pra Experimentar',
        '2 açaís de 300 ml para montar separadamente, com doce de leite grátis, incluso no combo.',
        2500,
        ['300 ml', '300 ml']
      ]
    ];
    for (const [
      sortOrder,
      [id, name, description, priceCents, slotSizes]
    ] of catalog.entries()) {
      const slots = slotSizes.map((sizeName, index) => ({
        id: `acai-${index + 1}`,
        name: slotSizes.length > 1 ? `Açaí ${index + 1}` : 'Açaí',
        type: 'acai',
        sizeId: sizeId(sizeName),
        required: true,
        acceptsPaidExtras: false,
        ...(id === 'acai-com-mousse' ? { includedMousses } : {})
      }));
      if (slots.some((slot) => !slot.sizeId)) {
        console.warn(
          `Combo inicial “${name}” ignorado: tamanho de açaí ausente.`
        );
        continue;
      }
      await db.query(
        'INSERT INTO combos(id,name,description,image_url,price_cents,active,sort_order,slots) VALUES($1,$2,$3,$4,$5,TRUE,$6,$7::jsonb) ON CONFLICT(id) DO NOTHING',
        [
          id,
          name,
          description,
          '/images/acai-tradicional-cliente.webp',
          priceCents,
          sortOrder,
          JSON.stringify(slots)
        ]
      );
    }
  }
  await db.query(
    "UPDATE combos SET description=$1,updated_at=NOW() WHERE id='casal-delivery' AND description=$2",
    [
      '2 açaís de 500 ml para montar separadamente. Nutella da casa grátis, inclusa no combo.',
      '2 açaís de 500 ml para montar separadamente. Sugestão da casa: Nutella.'
    ]
  );
  await db.query(
    "UPDATE combos SET description=CASE WHEN description=$1 THEN $2 ELSE description END, slots=CASE WHEN NOT ((slots->0) ? 'includedMousses') THEN jsonb_set(slots,'{0,includedMousses}',$3::jsonb,TRUE) ELSE slots END, updated_at=NOW() WHERE id='acai-com-mousse' AND jsonb_typeof(slots)='array' AND jsonb_array_length(slots)>0",
    [
      '1 açaí de 500 ml para montar. Sugestão da casa: mousse e morango congelado.',
      '1 açaí de 500 ml para montar, com mousse de morango ou de maracujá à sua escolha.',
      JSON.stringify([
        { id: 'morango', name: 'Mousse de Morango' },
        { id: 'maracuja', name: 'Mousse de Maracujá' }
      ])
    ]
  );
  await db.query(
    'UPDATE combos SET description=$1,updated_at=NOW() WHERE id=$2 AND description=$3',
    [
      '2 açaís de 700 ml para montar separadamente, com gotas de chocolate grátis e banana fresca grátis, inclusas no combo.',
      'noite-de-filme',
      '2 açaís de 700 ml para montar separadamente. Sugestão da casa: gotas de chocolate e banana fresca.'
    ]
  );
  await db.query(
    'UPDATE combos SET description=$1,updated_at=NOW() WHERE id=$2 AND description=$3',
    [
      '2 açaís de 300 ml para montar separadamente, com doce de leite grátis, incluso no combo.',
      'pra-experimentar',
      '2 açaís de 300 ml para montar separadamente. Sugestão da casa: doce de leite.'
    ]
  );
  // Desativa zonas antigas de demonstração que não pertencem à área de entrega solicitada.
  await db.query(
    'UPDATE delivery_zones SET active=FALSE WHERE name = ANY($1::text[])',
    [['Centro', 'Alto', 'Várzea', 'Agriões', 'Barra do Imbuí']]
  );
  // Bairros iniciais só entram em banco novo (tabela vazia). Depois disso o painel manda: taxas editadas,
  // bairros desativados e bairros excluídos não voltam ao padrão a cada reinício ou deploy.
  if (!(await db.query('SELECT 1 FROM delivery_zones LIMIT 1')).rowCount)
    for (const [name, fee] of zones)
      await db.query(
        'INSERT INTO delivery_zones(name,fee_cents) VALUES($1,$2) ON CONFLICT(name) DO NOTHING',
        [name, fee]
      );
  // 2026-12-14: Santa Rita (antes do bar do Waguinho), Providência e Pessegueiros (antes da ponte)
  // ficam sem taxa de entrega, com acréscimo de R$ 2,00 por copo. Os lados "depois" mantêm a taxa
  // que já tinham. Roda uma única vez (marcador em settings): depois disso o painel manda.
  const cupSurchargeZones = await db.query(
    "INSERT INTO settings(key,value) VALUES('zone_cup_surcharge_v1','1') ON CONFLICT(key) DO NOTHING RETURNING key"
  );
  if (cupSurchargeZones.rowCount) {
    const splitZone = async (baseName, beforeName, afterName, fallbackFee) => {
      const base = (
        await db.query(
          'SELECT id,fee_cents,active FROM delivery_zones WHERE LOWER(TRIM(name))=LOWER(TRIM($1)) ORDER BY id LIMIT 1',
          [baseName]
        )
      ).rows[0];
      const afterFee = base ? base.fee_cents : fallbackFee;
      const active = base ? base.active : true;
      if (base)
        await db.query(
          'UPDATE delivery_zones SET name=$1,cup_surcharge_cents=0 WHERE id=$2',
          [afterName, base.id]
        );
      else
        await db.query(
          'INSERT INTO delivery_zones(name,fee_cents,cup_surcharge_cents,active) VALUES($1,$2,0,$3) ON CONFLICT(name) DO NOTHING',
          [afterName, afterFee, active]
        );
      await db.query(
        'INSERT INTO delivery_zones(name,fee_cents,cup_surcharge_cents,active) VALUES($1,0,200,$2) ON CONFLICT(name) DO UPDATE SET fee_cents=0,cup_surcharge_cents=200,active=EXCLUDED.active',
        [beforeName, active]
      );
    };
    await splitZone(
      'Santa Rita',
      'Santa Rita (antes do bar do Waguinho)',
      'Santa Rita (depois do bar do Waguinho)',
      600
    );
    await splitZone(
      'Pessegueiros',
      'Pessegueiros (antes da ponte)',
      'Pessegueiros (depois da ponte)',
      500
    );
    const providencia = await db.query(
      'UPDATE delivery_zones SET fee_cents=0,cup_surcharge_cents=200 WHERE LOWER(TRIM(name))=LOWER(TRIM($1))',
      ['Providência']
    );
    if (!providencia.rowCount)
      await db.query(
        'INSERT INTO delivery_zones(name,fee_cents,cup_surcharge_cents) VALUES($1,0,200) ON CONFLICT(name) DO NOTHING',
        ['Providência']
      );
  }
  // 2026-12-14 (ajuste da cliente): Parque de Pessegueiros também fica sem taxa, com
  // acréscimo de R$ 2,00 por copo. Providência sem taxa é só até a ponte (antes de
  // Andradas); depois da ponte volta a taxa de R$ 10,00, sem acréscimo. Cruzeiro não
  // entra na mudança. Roda uma única vez (marcador em settings): depois o painel manda.
  const cupSurchargeZonesV2 = await db.query(
    "INSERT INTO settings(key,value) VALUES('zone_cup_surcharge_v2','1') ON CONFLICT(key) DO NOTHING RETURNING key"
  );
  if (cupSurchargeZonesV2.rowCount) {
    const parque = await db.query(
      'UPDATE delivery_zones SET fee_cents=0,cup_surcharge_cents=200 WHERE LOWER(TRIM(name))=LOWER(TRIM($1))',
      ['Parque de Pessegueiros']
    );
    if (!parque.rowCount)
      await db.query(
        'INSERT INTO delivery_zones(name,fee_cents,cup_surcharge_cents) VALUES($1,0,200) ON CONFLICT(name) DO UPDATE SET fee_cents=0,cup_surcharge_cents=200',
        ['Parque de Pessegueiros']
      );
    const providenciaRows = (
      await db.query(
        'SELECT id,name,active FROM delivery_zones WHERE LOWER(TRIM(name)) IN ($1,$2,$3) ORDER BY id',
        [
          'providência',
          'providência (até a ponte)',
          'providência (depois da ponte)'
        ]
      )
    ).rows;
    const byName = (name) =>
      providenciaRows.find(
        (row) => row.name.trim().toLowerCase() === name.toLowerCase()
      );
    const base = byName('Providência');
    const atePonte = byName('Providência (até a ponte)');
    const depoisPonte = byName('Providência (depois da ponte)');
    const active = (atePonte || depoisPonte || base)?.active ?? true;
    if (atePonte)
      await db.query(
        'UPDATE delivery_zones SET fee_cents=0,cup_surcharge_cents=200 WHERE id=$1',
        [atePonte.id]
      );
    if (depoisPonte)
      await db.query(
        'UPDATE delivery_zones SET fee_cents=1000,cup_surcharge_cents=0 WHERE id=$1',
        [depoisPonte.id]
      );
    if (base && !depoisPonte)
      await db.query(
        'UPDATE delivery_zones SET name=$1,fee_cents=1000,cup_surcharge_cents=0 WHERE id=$2',
        ['Providência (depois da ponte)', base.id]
      );
    else if (base && !atePonte)
      await db.query(
        'UPDATE delivery_zones SET name=$1,fee_cents=0,cup_surcharge_cents=200 WHERE id=$2',
        ['Providência (até a ponte)', base.id]
      );
    else if (base)
      await db.query('UPDATE delivery_zones SET active=FALSE WHERE id=$1', [
        base.id
      ]);
    if (!atePonte && !(base && depoisPonte))
      await db.query(
        'INSERT INTO delivery_zones(name,fee_cents,cup_surcharge_cents,active) VALUES($1,0,200,$2) ON CONFLICT(name) DO UPDATE SET fee_cents=0,cup_surcharge_cents=200,active=EXCLUDED.active',
        ['Providência (até a ponte)', active]
      );
    if (!depoisPonte && !base)
      await db.query(
        'INSERT INTO delivery_zones(name,fee_cents,cup_surcharge_cents,active) VALUES($1,1000,0,$2) ON CONFLICT(name) DO UPDATE SET fee_cents=1000,cup_surcharge_cents=0,active=EXCLUDED.active',
        ['Providência (depois da ponte)', active]
      );
  }

  // 2026-12-23: cardápio novo enviado pela loja. Copos normais (açaí e sorvetes, mesmo preço):
  // 300 ml R$ 13, 400 ml R$ 17, 500 ml R$ 20, 700 ml R$ 25, 1 litro R$ 40 (copo especial sai).
  // Trufados novos (Bueno, Traquinas Sensação, Ferrero e Maltine): 300 ml R$ 25, 500 ml R$ 35,
  // 700 ml R$ 45, 1 litro R$ 57; os sabores trufados antigos são desativados.
  // Complementos grátis do cardápio novo (entra cocada branca; saem aveia e jujuba) e cremes
  // adicionais a R$ 6 (Ninho, Ferrero Rocher, Kinder Bueno, Sensação de morango e Ovomaltine).
  // Roda uma única vez, em transação: depois disso o painel manda.
  const menuUpdate = await db.connect();
  try {
    await menuUpdate.query('BEGIN');
    await menuUpdate.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
      'menu_2026_12_23_v1'
    ]);
    const menuAlreadyApplied = await menuUpdate.query(
      'SELECT 1 FROM settings WHERE key=$1',
      ['menu_2026_12_23_v1']
    );
    if (!menuAlreadyApplied.rowCount) {
      const normalSizes = [
        ['300 ml', 1300],
        ['400 ml', 1700],
        ['500 ml', 2000],
        ['700 ml', 2500],
        ['Pote de 1 litro', 4000]
      ];
      const normalProducts = (
        await menuUpdate.query(
          "SELECT id FROM products WHERE product_type IN ('traditional','ice_cream') AND active=TRUE"
        )
      ).rows;
      for (const { id: productId } of normalProducts) {
        for (const [sizeIndex, [sizeName, price]] of normalSizes.entries())
          await menuUpdate.query(
            `INSERT INTO product_sizes(product_id,name,price_cents,active,sort_order)
             VALUES($1,$2,$3,TRUE,$4)
             ON CONFLICT(product_id,name) DO UPDATE SET price_cents=EXCLUDED.price_cents,active=TRUE,sort_order=EXCLUDED.sort_order`,
            [productId, sizeName, price, sizeIndex]
          );
        await menuUpdate.query(
          'UPDATE product_sizes SET active=FALSE WHERE product_id=$1 AND name <> ALL($2::text[])',
          [productId, normalSizes.map(([sizeName]) => sizeName)]
        );
      }
      const newTruffled = [
        ['Trufado de Bueno', 'Kinder Bueno, Nutella e biscoito Kinder.'],
        [
          'Trufado Traquinas Sensação',
          'Sensação: creme de morango, Nutella ou creme de Ovomaltine e biscoito Traquinas.'
        ],
        ['Trufado Ferrero', 'Creme de Ferrero e bombom Ferrero Rocher.'],
        ['Trufado Maltine', 'Creme de Ovomaltine e KitKat.']
      ];
      const truffledSizes = [
        ['300 ml', 2500],
        ['500 ml', 3500],
        ['700 ml', 4500],
        ['1 litro', 5700]
      ];
      await menuUpdate.query(
        `UPDATE products SET active=FALSE
         WHERE product_type='truffled' AND LOWER(TRIM(name)) <> ALL($1::text[])`,
        [newTruffled.map(([name]) => name.toLowerCase())]
      );
      for (const [index, [name, description]] of newTruffled.entries()) {
        let productId = (
          await menuUpdate.query(
            'SELECT id FROM products WHERE LOWER(TRIM(name))=LOWER(TRIM($1)) ORDER BY id LIMIT 1',
            [name]
          )
        ).rows[0]?.id;
        if (!productId)
          productId = (
            await menuUpdate.query(
              "INSERT INTO products(name,description,product_type,active,sort_order) VALUES($1,$2,'truffled',TRUE,$3) RETURNING id",
              [name, description, 100 + index]
            )
          ).rows[0].id;
        else
          await menuUpdate.query(
            "UPDATE products SET description=$1,product_type='truffled',active=TRUE,sort_order=$2 WHERE id=$3",
            [description, 100 + index, productId]
          );
        for (const [sizeIndex, [sizeName, price]] of truffledSizes.entries())
          await menuUpdate.query(
            `INSERT INTO product_sizes(product_id,name,price_cents,active,sort_order)
             VALUES($1,$2,$3,TRUE,$4)
             ON CONFLICT(product_id,name) DO UPDATE SET price_cents=EXCLUDED.price_cents,active=TRUE,sort_order=EXCLUDED.sort_order`,
            [productId, sizeName, price, sizeIndex]
          );
        await menuUpdate.query(
          'UPDATE product_sizes SET active=FALSE WHERE product_id=$1 AND name <> ALL($2::text[])',
          [productId, truffledSizes.map(([sizeName]) => sizeName)]
        );
      }
      const freeToppings = [
        'Paçoca',
        'Amendoim',
        'Leite em pó',
        'Chocoboll',
        'Sucrilhos',
        'Cocada branca',
        'Granola',
        'Granulado de chocolate',
        'Flocos de arroz'
      ];
      for (const [index, name] of freeToppings.entries())
        await menuUpdate.query(
          `INSERT INTO options(name,category,price_cents,active,sort_order)
           VALUES($1,'topping',0,TRUE,$2)
           ON CONFLICT(name,category) DO UPDATE SET price_cents=0,active=TRUE,sort_order=EXCLUDED.sort_order`,
          [name, index]
        );
      await menuUpdate.query(
        `UPDATE options SET active=FALSE
         WHERE category='topping' AND LOWER(TRIM(name)) <> ALL($1::text[])`,
        [freeToppings.map((name) => name.toLowerCase())]
      );
      const paidExtras = [
        ['Nutella', 600],
        ['Creme de paçoca', 600],
        ['Creme de Ninho', 600],
        ['Creme de Ferrero Rocher', 600],
        ['Creme de Kinder Bueno', 600],
        ['Creme Sensação de morango', 600],
        ['Creme de Ovomaltine', 600],
        ['Creme de beijinho', 500],
        ['Creme de avelã', 500],
        ['Marshmallow', 300],
        ['Morango (fruta)', 400],
        ['Banana (fruta)', 200],
        ['Manga (fruta)', 400]
      ];
      for (const [index, [name, price]] of paidExtras.entries())
        await menuUpdate.query(
          `INSERT INTO options(name,category,price_cents,active,sort_order)
           VALUES($1,'extra',$2,TRUE,$3)
           ON CONFLICT(name,category) DO UPDATE SET price_cents=EXCLUDED.price_cents,active=TRUE,sort_order=EXCLUDED.sort_order`,
          [name, price, index]
        );
      await menuUpdate.query(
        `UPDATE options SET active=FALSE
         WHERE category='extra' AND LOWER(TRIM(name)) <> ALL($1::text[])`,
        [paidExtras.map(([name]) => name.toLowerCase())]
      );
      await menuUpdate.query(
        "INSERT INTO settings(key,value) VALUES($1,'1') ON CONFLICT(key) DO NOTHING",
        ['menu_2026_12_23_v1']
      );
    }
    await menuUpdate.query('COMMIT');
  } catch (error) {
    await menuUpdate.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    menuUpdate.release();
  }
  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    const hash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 12);
    await db.query(
      'INSERT INTO admins(email,password_hash) VALUES($1,$2) ON CONFLICT(email) DO NOTHING',
      [process.env.ADMIN_EMAIL.toLowerCase(), hash]
    );
  }
  // Conta do desenvolvedor (painel /dev): vem só das variáveis DEV_EMAIL e DEV_PASSWORD. Trocar a senha na variável atualiza a conta.
  if (process.env.DEV_EMAIL && process.env.DEV_PASSWORD) {
    const devEmail = process.env.DEV_EMAIL.trim().toLowerCase();
    if (process.env.DEV_PASSWORD.length < 10)
      console.warn(
        'DEV_PASSWORD precisa ter pelo menos 10 caracteres: conta do desenvolvedor não criada.'
      );
    else {
      const current = (
        await db.query('SELECT password_hash FROM developers WHERE email=$1', [
          devEmail
        ])
      ).rows[0];
      if (!current)
        await db.query(
          'INSERT INTO developers(email,password_hash) VALUES($1,$2)',
          [devEmail, await bcrypt.hash(process.env.DEV_PASSWORD, 12)]
        );
      else if (
        !(await bcrypt.compare(process.env.DEV_PASSWORD, current.password_hash))
      )
        await db.query(
          'UPDATE developers SET password_hash=$2, password_changed_at=NOW() WHERE email=$1',
          [devEmail, await bcrypt.hash(process.env.DEV_PASSWORD, 12)]
        );
    }
  }
  console.log('Banco de dados inicializado.');
}
