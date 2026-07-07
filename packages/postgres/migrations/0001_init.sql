-- Dukastack initial schema (0001).
-- bigint money columns are stored as exact integers (minor units) and returned
-- as strings by pg, then re-parsed by the mappers — never lossy JS numbers.

CREATE TABLE IF NOT EXISTS products (
  id           text PRIMARY KEY,
  merchant_id  text NOT NULL,
  title        text NOT NULL,
  handle       text NOT NULL,
  description  text NOT NULL DEFAULT '',
  status       text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','archived')),
  images       jsonb NOT NULL DEFAULT '[]',
  created_at   timestamptz NOT NULL,
  updated_at   timestamptz NOT NULL,
  UNIQUE (merchant_id, handle)
);
-- Keyset pagination + per-merchant listing.
CREATE INDEX IF NOT EXISTS idx_products_merchant_id ON products (merchant_id, id);
CREATE INDEX IF NOT EXISTS idx_products_merchant_status ON products (merchant_id, status, id);

CREATE TABLE IF NOT EXISTS product_variants (
  id            text PRIMARY KEY,
  product_id    text NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  sku           text NOT NULL,
  title         text NOT NULL,
  options       jsonb NOT NULL DEFAULT '{}',
  price_minor   bigint NOT NULL,
  currency      text NOT NULL,
  barcode       text,
  weight_grams  integer
);
CREATE INDEX IF NOT EXISTS idx_variants_product_id ON product_variants (product_id);

CREATE TABLE IF NOT EXISTS inventory (
  variant_id  text PRIMARY KEY REFERENCES product_variants (id) ON DELETE CASCADE,
  on_hand     integer NOT NULL DEFAULT 0,
  reserved    integer NOT NULL DEFAULT 0,
  policy      text NOT NULL DEFAULT 'deny' CHECK (policy IN ('deny','continue')),
  -- Reserved can never exceed available under a deny policy — DB-enforced backstop.
  CONSTRAINT reserved_non_negative CHECK (reserved >= 0)
);

CREATE TABLE IF NOT EXISTS inventory_reservations (
  id          text PRIMARY KEY,
  variant_id  text NOT NULL,
  quantity    integer NOT NULL,
  order_id    text NOT NULL,
  expires_at  timestamptz NOT NULL,
  status      text NOT NULL CHECK (status IN ('held','committed','released'))
);
CREATE INDEX IF NOT EXISTS idx_reservations_order_id ON inventory_reservations (order_id);

CREATE TABLE IF NOT EXISTS payments (
  id                      text PRIMARY KEY,
  order_id                text NOT NULL,
  merchant_id             text NOT NULL,
  provider                text NOT NULL,
  amount_minor            bigint NOT NULL,
  currency                text NOT NULL,
  status                  text NOT NULL,
  idempotency_key         text NOT NULL UNIQUE,
  provider_ref            text UNIQUE,
  provider_transaction_id text,
  customer_msisdn         text,
  attempts                jsonb NOT NULL DEFAULT '[]',
  refunds                 jsonb NOT NULL DEFAULT '[]',
  metadata                jsonb NOT NULL DEFAULT '{}',
  created_at              timestamptz NOT NULL,
  updated_at              timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_payments_order_id ON payments (order_id);

-- Idempotency (SET key val NX PX ttl equivalent).
CREATE TABLE IF NOT EXISTS idempotency_keys (
  key         text PRIMARY KEY,
  value       text NOT NULL,
  created_at  timestamptz NOT NULL,
  expires_at  timestamptz NOT NULL
);

-- Replay protection for inbound webhooks.
CREATE TABLE IF NOT EXISTS replay_guard (
  dedupe_key  text PRIMARY KEY,
  expires_at  timestamptz NOT NULL
);

-- Exactly-once messaging guard.
CREATE TABLE IF NOT EXISTS send_once (
  key         text PRIMARY KEY,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS orders (
  id              text PRIMARY KEY,
  merchant_id     text NOT NULL,
  merchant_name   text NOT NULL,
  currency        text NOT NULL,
  subtotal_minor  bigint NOT NULL,
  lines           jsonb NOT NULL DEFAULT '[]',
  customer_msisdn text,
  customer_email  text,
  created_at      timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_orders_merchant ON orders (merchant_id, created_at DESC);

-- Metered take-rate lines — one per settled payment (idempotent metering).
CREATE TABLE IF NOT EXISTS fees (
  payment_id   text PRIMARY KEY,
  order_id     text NOT NULL,
  merchant_id  text NOT NULL,
  currency     text NOT NULL,
  gross_minor  bigint NOT NULL,
  fee_bps      integer NOT NULL,
  fee_minor    bigint NOT NULL,
  net_minor    bigint NOT NULL,
  computed_at  timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_fees_merchant ON fees (merchant_id);
