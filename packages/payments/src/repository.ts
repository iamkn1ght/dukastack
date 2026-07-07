import type { Payment } from "./types.js";

/**
 * Payment persistence port. The production adapter is Postgres with a UNIQUE
 * index on `provider_ref` (so callback lookups are O(1) and a provider ref can
 * only ever map to one payment) and on `(order_id)` for the active payment.
 */
export interface PaymentRepository {
  save(payment: Payment): Promise<void>;
  findById(id: string): Promise<Payment | null>;
  findByProviderRef(providerRef: string): Promise<Payment | null>;
  findByOrderId(orderId: string): Promise<Payment | null>;
}

export class InMemoryPaymentRepository implements PaymentRepository {
  private readonly byId = new Map<string, Payment>();

  async save(payment: Payment): Promise<void> {
    this.byId.set(payment.id, payment);
  }

  async findById(id: string): Promise<Payment | null> {
    return this.byId.get(id) ?? null;
  }

  async findByProviderRef(providerRef: string): Promise<Payment | null> {
    for (const p of this.byId.values()) {
      if (p.providerRef === providerRef) return p;
    }
    return null;
  }

  async findByOrderId(orderId: string): Promise<Payment | null> {
    for (const p of this.byId.values()) {
      if (p.orderId === orderId) return p;
    }
    return null;
  }
}
