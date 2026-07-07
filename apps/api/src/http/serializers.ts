import { maskMsisdn } from "@dukastack/core";
import type { Product } from "@dukastack/catalog";
import type { Payment } from "@dukastack/payments";
import type { OrderRecord } from "../orders/order.js";
import { serializeMoney } from "../util/format.js";

export function serializeProduct(product: Product) {
  return {
    id: product.id,
    merchantId: product.merchantId,
    title: product.title,
    handle: product.handle,
    description: product.description,
    status: product.status,
    images: product.images,
    variants: product.variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      title: v.title,
      options: v.options,
      price: serializeMoney(v.price),
    })),
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
  };
}

const ORDER_STATUS: Record<Payment["status"] | "created", string> = {
  created: "created",
  pending: "awaiting_payment",
  processing: "awaiting_payment",
  paid: "paid",
  partially_refunded: "partially_refunded",
  refunded: "refunded",
  failed: "payment_failed",
};

export function serializePayment(payment: Payment) {
  return {
    id: payment.id,
    orderId: payment.orderId,
    status: payment.status,
    provider: payment.provider,
    amount: serializeMoney(payment.amount),
    providerRef: payment.providerRef ?? null,
    providerTransactionId: payment.providerTransactionId ?? null,
    refunds: payment.refunds.map((r) => ({
      id: r.id,
      amount: serializeMoney(r.amount),
      status: r.status,
      reason: r.reason ?? null,
    })),
    createdAt: payment.createdAt.toISOString(),
    updatedAt: payment.updatedAt.toISOString(),
  };
}

export function serializeOrder(order: OrderRecord, payment: Payment | null) {
  return {
    id: order.id,
    merchantId: order.merchantId,
    merchantName: order.merchantName,
    status: ORDER_STATUS[payment?.status ?? "created"],
    currency: order.currency,
    subtotal: serializeMoney(order.subtotal),
    lines: order.lines.map((l) => ({
      variantId: l.variantId,
      title: l.title,
      sku: l.sku,
      quantity: l.quantity,
      unitPrice: serializeMoney(l.unitPrice),
      lineTotal: serializeMoney(l.lineTotal),
    })),
    customer: order.customerMsisdn ? { phone: maskMsisdn(order.customerMsisdn) } : null,
    payment: payment ? serializePayment(payment) : null,
    createdAt: order.createdAt.toISOString(),
  };
}
