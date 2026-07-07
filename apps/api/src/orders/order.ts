import type { Money, Msisdn } from "@dukastack/core";
import type { ResolvedLine } from "@dukastack/catalog";

/**
 * An order records what was bought and for how much, priced from the catalog at
 * checkout time. Payment state lives on the Payment aggregate; the order's
 * live status is derived by joining the two, so there is a single source of
 * truth for money and no risk of the two drifting.
 */
export interface OrderRecord {
  readonly id: string;
  readonly merchantId: string;
  readonly merchantName: string;
  readonly currency: Money["currency"];
  readonly subtotal: Money;
  readonly lines: readonly ResolvedLine[];
  readonly customerMsisdn: Msisdn | undefined;
  readonly customerEmail: string | undefined;
  readonly createdAt: Date;
}

export interface OrderRepository {
  save(order: OrderRecord): Promise<void>;
  findById(id: string): Promise<OrderRecord | null>;
  listByMerchant(merchantId: string, limit: number): Promise<readonly OrderRecord[]>;
}

export class InMemoryOrderRepository implements OrderRepository {
  private readonly byId = new Map<string, OrderRecord>();

  async save(order: OrderRecord): Promise<void> {
    this.byId.set(order.id, order);
  }

  async findById(id: string): Promise<OrderRecord | null> {
    return this.byId.get(id) ?? null;
  }

  async listByMerchant(merchantId: string, limit: number): Promise<readonly OrderRecord[]> {
    return [...this.byId.values()]
      .filter((o) => o.merchantId === merchantId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }
}
