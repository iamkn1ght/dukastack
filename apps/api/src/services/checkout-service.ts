import {
  deriveIdempotencyKey,
  newId,
  ok,
  systemClock,
  type Clock,
  type DomainError,
  type Msisdn,
  type Result,
} from "@dukastack/core";
import type { CatalogService, OrderLine } from "@dukastack/catalog";
import type { Payment, PaymentService, ProviderName } from "@dukastack/payments";
import type { OrderRecord, OrderRepository } from "../orders/order.js";

export interface CreateCheckoutInput {
  readonly merchantId: string;
  readonly merchantName: string;
  readonly lines: readonly OrderLine[];
  readonly method: ProviderName;
  readonly customerMsisdn?: Msisdn;
  readonly customerEmail?: string;
  /** Caller-supplied idempotency key; derived from the cart if omitted. */
  readonly idempotencyKey?: string;
}

export interface CheckoutResult {
  readonly order: OrderRecord;
  readonly payment: Payment;
}

/**
 * The on-site checkout orchestration (STF-2/STF-3). Prices the cart from the
 * catalog, reserves stock (oversell-safe), creates the order, and kicks off the
 * payment — in that order, so we never push an STK prompt for stock we can't
 * honour. If payment initiation is rejected the reservation is released.
 */
export class CheckoutService {
  constructor(
    private readonly catalog: CatalogService,
    private readonly payments: PaymentService,
    private readonly orders: OrderRepository,
    private readonly clock: Clock = systemClock,
  ) {}

  async createCheckout(input: CreateCheckoutInput): Promise<Result<CheckoutResult, DomainError>> {
    // 1. Authoritative pricing from the catalog.
    const cart = await this.catalog.resolveLines(input.lines);
    if (!cart.ok) return cart;

    const orderId = newId("ord", this.clock.nowMs());

    // 2. Reserve stock all-or-nothing (releases internally on shortfall).
    const reserved = await this.catalog.reserveForOrder(orderId, input.lines);
    if (!reserved.ok) return reserved;

    // 3. Persist the order.
    const order: OrderRecord = {
      id: orderId,
      merchantId: input.merchantId,
      merchantName: input.merchantName,
      currency: cart.value.currency,
      subtotal: cart.value.subtotal,
      lines: cart.value.lines,
      customerMsisdn: input.customerMsisdn,
      customerEmail: input.customerEmail,
      createdAt: this.clock.now(),
    };
    await this.orders.save(order);

    // 4. Initiate payment. On a hard failure, release the reservation.
    const idempotencyKey =
      input.idempotencyKey ??
      deriveIdempotencyKey([input.merchantId, orderId, cart.value.subtotal.minorUnits.toString()]);

    const payment = await this.payments.initiateCheckout({
      orderId,
      merchantId: input.merchantId,
      provider: input.method,
      amount: cart.value.subtotal,
      idempotencyKey,
      reference: orderId,
      description: `${input.merchantName} order`,
      metadata: { merchantName: input.merchantName },
      ...(input.customerMsisdn !== undefined ? { customerMsisdn: input.customerMsisdn } : {}),
      ...(input.customerEmail !== undefined ? { customerEmail: input.customerEmail } : {}),
    });
    if (!payment.ok) {
      await this.catalog.releaseOrder(orderId);
      return payment;
    }
    // A synchronously-failed initiation already released via the payment listener.
    return ok({ order, payment: payment.value });
  }
}
