import type { TemplateId } from "./types.js";

export interface OrderConfirmationVars {
  readonly merchantName: string;
  readonly orderNumber: string;
  readonly amountText: string; // pre-formatted, e.g. "KES 1,500"
}

export interface AbandonedCartVars {
  readonly merchantName: string;
  readonly recoveryUrl: string;
  readonly itemCount: number;
}

export interface DeliveryUpdateVars {
  readonly merchantName: string;
  readonly orderNumber: string;
  readonly statusText: string;
}

/**
 * Message copy lives in one place, versioned with the code. Kept short and
 * SMS-safe (≤160 GSM chars where practical) and free of PII beyond what the
 * recipient already knows. WhatsApp reuses the same body.
 */
export const templates = {
  order_confirmation: (v: OrderConfirmationVars): string =>
    `${v.merchantName}: Payment received ✅ Order ${v.orderNumber} for ${v.amountText} is confirmed. Asante! We'll update you on delivery.`,

  abandoned_cart: (v: AbandonedCartVars): string =>
    `${v.merchantName}: You left ${v.itemCount} item${v.itemCount === 1 ? "" : "s"} in your cart. Complete checkout with M-Pesa here: ${v.recoveryUrl}`,

  delivery_update: (v: DeliveryUpdateVars): string =>
    `${v.merchantName}: Order ${v.orderNumber} update — ${v.statusText}.`,
} satisfies Record<TemplateId, (vars: never) => string>;
