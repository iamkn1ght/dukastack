import { Money, type Currency, type Msisdn } from "@dukastack/core";
import type {
  InventoryItem,
  InventoryReservation,
  Product,
  ProductVariant,
} from "@dukastack/catalog";
import type { Payment, PaymentAttempt, ProviderName, Refund } from "@dukastack/payments";

/** Raw row shapes as pg returns them (bigint → string, timestamptz → Date, jsonb → object). */
export interface ProductRow {
  id: string;
  merchant_id: string;
  title: string;
  handle: string;
  description: string;
  status: Product["status"];
  images: string[];
  created_at: Date;
  updated_at: Date;
}

export interface VariantRow {
  id: string;
  product_id: string;
  sku: string;
  title: string;
  options: Record<string, string>;
  price_minor: string;
  currency: Currency;
  barcode: string | null;
  weight_grams: number | null;
}

export function toVariant(row: VariantRow): ProductVariant {
  return {
    id: row.id,
    productId: row.product_id,
    sku: row.sku,
    title: row.title,
    options: row.options ?? {},
    price: Money.ofMinor(BigInt(row.price_minor), row.currency),
    currency: row.currency,
    ...(row.barcode !== null ? { barcode: row.barcode } : {}),
    ...(row.weight_grams !== null ? { weightGrams: row.weight_grams } : {}),
  };
}

export function toProduct(row: ProductRow, variants: readonly VariantRow[]): Product {
  return {
    id: row.id,
    merchantId: row.merchant_id,
    title: row.title,
    handle: row.handle,
    description: row.description,
    status: row.status,
    images: row.images ?? [],
    variants: variants.map(toVariant),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface InventoryRow {
  variant_id: string;
  on_hand: number;
  reserved: number;
  policy: InventoryItem["policy"];
}

export function toInventory(row: InventoryRow): InventoryItem {
  return {
    variantId: row.variant_id,
    onHand: row.on_hand,
    reserved: row.reserved,
    policy: row.policy,
  };
}

export interface ReservationRow {
  id: string;
  variant_id: string;
  quantity: number;
  order_id: string;
  expires_at: Date;
  status: InventoryReservation["status"];
}

export function toReservation(row: ReservationRow): InventoryReservation {
  return {
    id: row.id,
    variantId: row.variant_id,
    quantity: row.quantity,
    orderId: row.order_id,
    expiresAt: row.expires_at,
    status: row.status,
  };
}

// --- Payment (attempts/refunds live in jsonb; Money/Date are (de)serialized) ---

interface AttemptJson {
  attempt: number;
  providerRef?: string;
  at: string;
  outcome: PaymentAttempt["outcome"];
  resultCode?: string;
  resultDesc?: string;
}

interface RefundJson {
  id: string;
  paymentId: string;
  amount: { minorUnits: string; currency: Currency };
  reason?: string;
  status: Refund["status"];
  providerRef?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRow {
  id: string;
  order_id: string;
  merchant_id: string;
  provider: ProviderName;
  amount_minor: string;
  currency: Currency;
  status: Payment["status"];
  idempotency_key: string;
  provider_ref: string | null;
  provider_transaction_id: string | null;
  customer_msisdn: string | null;
  attempts: AttemptJson[];
  refunds: RefundJson[];
  metadata: Record<string, string>;
  created_at: Date;
  updated_at: Date;
}

export function serializeAttempts(attempts: readonly PaymentAttempt[]): AttemptJson[] {
  return attempts.map((a) => ({
    attempt: a.attempt,
    at: a.at.toISOString(),
    outcome: a.outcome,
    ...(a.providerRef !== undefined ? { providerRef: a.providerRef } : {}),
    ...(a.resultCode !== undefined ? { resultCode: a.resultCode } : {}),
    ...(a.resultDesc !== undefined ? { resultDesc: a.resultDesc } : {}),
  }));
}

export function serializeRefunds(refunds: readonly Refund[]): RefundJson[] {
  return refunds.map((r) => ({
    id: r.id,
    paymentId: r.paymentId,
    amount: r.amount.toJSON(),
    status: r.status,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    ...(r.reason !== undefined ? { reason: r.reason } : {}),
    ...(r.providerRef !== undefined ? { providerRef: r.providerRef } : {}),
  }));
}

function toAttempt(a: AttemptJson): PaymentAttempt {
  return {
    attempt: a.attempt,
    at: new Date(a.at),
    outcome: a.outcome,
    ...(a.providerRef !== undefined ? { providerRef: a.providerRef } : {}),
    ...(a.resultCode !== undefined ? { resultCode: a.resultCode } : {}),
    ...(a.resultDesc !== undefined ? { resultDesc: a.resultDesc } : {}),
  };
}

function toRefund(r: RefundJson): Refund {
  return {
    id: r.id,
    paymentId: r.paymentId,
    amount: Money.fromJSON(r.amount),
    status: r.status,
    createdAt: new Date(r.createdAt),
    updatedAt: new Date(r.updatedAt),
    ...(r.reason !== undefined ? { reason: r.reason } : {}),
    ...(r.providerRef !== undefined ? { providerRef: r.providerRef } : {}),
  };
}

export function toPayment(row: PaymentRow): Payment {
  return {
    id: row.id,
    orderId: row.order_id,
    merchantId: row.merchant_id,
    provider: row.provider,
    amount: Money.ofMinor(BigInt(row.amount_minor), row.currency),
    status: row.status,
    idempotencyKey: row.idempotency_key,
    attempts: (row.attempts ?? []).map(toAttempt),
    refunds: (row.refunds ?? []).map(toRefund),
    metadata: row.metadata ?? {},
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...(row.provider_ref !== null ? { providerRef: row.provider_ref } : {}),
    ...(row.provider_transaction_id !== null
      ? { providerTransactionId: row.provider_transaction_id }
      : {}),
    ...(row.customer_msisdn !== null ? { customerMsisdn: row.customer_msisdn as Msisdn } : {}),
  };
}
