import { Money, type Currency, type Msisdn } from "@dukastack/core";
import type { ResolvedLine } from "@dukastack/catalog";
import type { Db } from "@dukastack/postgres";
import type { OrderRecord, OrderRepository } from "./order.js";

interface OrderRow {
  id: string;
  merchant_id: string;
  merchant_name: string;
  currency: Currency;
  subtotal_minor: string;
  lines: SerializedLine[];
  customer_msisdn: string | null;
  customer_email: string | null;
  created_at: Date;
}

interface SerializedLine {
  variantId: string;
  productId: string;
  title: string;
  sku: string;
  quantity: number;
  unitPrice: { minorUnits: string; currency: Currency };
  lineTotal: { minorUnits: string; currency: Currency };
}

function serializeLines(lines: readonly ResolvedLine[]): SerializedLine[] {
  return lines.map((l) => ({
    variantId: l.variantId,
    productId: l.productId,
    title: l.title,
    sku: l.sku,
    quantity: l.quantity,
    unitPrice: l.unitPrice.toJSON(),
    lineTotal: l.lineTotal.toJSON(),
  }));
}

function toOrder(row: OrderRow): OrderRecord {
  return {
    id: row.id,
    merchantId: row.merchant_id,
    merchantName: row.merchant_name,
    currency: row.currency,
    subtotal: Money.ofMinor(BigInt(row.subtotal_minor), row.currency),
    lines: (row.lines ?? []).map((l) => ({
      variantId: l.variantId,
      productId: l.productId,
      title: l.title,
      sku: l.sku,
      quantity: l.quantity,
      unitPrice: Money.fromJSON(l.unitPrice),
      lineTotal: Money.fromJSON(l.lineTotal),
    })),
    customerMsisdn: row.customer_msisdn ? (row.customer_msisdn as Msisdn) : undefined,
    customerEmail: row.customer_email ?? undefined,
    createdAt: row.created_at,
  };
}

export class PostgresOrderRepository implements OrderRepository {
  constructor(private readonly db: Db) {}

  async save(order: OrderRecord): Promise<void> {
    await this.db.query(
      `INSERT INTO orders (id, merchant_id, merchant_name, currency, subtotal_minor, lines, customer_msisdn, customer_email, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (id) DO UPDATE SET lines = EXCLUDED.lines`,
      [
        order.id,
        order.merchantId,
        order.merchantName,
        order.currency,
        order.subtotal.minorUnits.toString(),
        JSON.stringify(serializeLines(order.lines)),
        order.customerMsisdn ?? null,
        order.customerEmail ?? null,
        order.createdAt,
      ],
    );
  }

  async findById(id: string): Promise<OrderRecord | null> {
    const res = await this.db.query<OrderRow>(`SELECT * FROM orders WHERE id = $1`, [id]);
    return res.rows[0] ? toOrder(res.rows[0]) : null;
  }

  async listByMerchant(merchantId: string, limit: number): Promise<readonly OrderRecord[]> {
    const res = await this.db.query<OrderRow>(
      `SELECT * FROM orders WHERE merchant_id = $1 ORDER BY created_at DESC LIMIT $2`,
      [merchantId, limit],
    );
    return res.rows.map(toOrder);
  }
}
