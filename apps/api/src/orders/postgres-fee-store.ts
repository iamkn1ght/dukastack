import { Money, type Currency } from "@dukastack/core";
import type { FeeRecord } from "@dukastack/reconciliation";
import type { Db } from "@dukastack/postgres";
import type { FeeStore } from "./fee-store.js";

interface FeeRow {
  payment_id: string;
  order_id: string;
  merchant_id: string;
  currency: Currency;
  gross_minor: string;
  fee_bps: number;
  fee_minor: string;
  net_minor: string;
  computed_at: Date;
}

function toFee(row: FeeRow): FeeRecord {
  return {
    paymentId: row.payment_id,
    orderId: row.order_id,
    merchantId: row.merchant_id,
    currency: row.currency,
    gross: Money.ofMinor(BigInt(row.gross_minor), row.currency),
    feeBps: row.fee_bps,
    fee: Money.ofMinor(BigInt(row.fee_minor), row.currency),
    net: Money.ofMinor(BigInt(row.net_minor), row.currency),
    computedAt: row.computed_at,
  };
}

export class PostgresFeeStore implements FeeStore {
  constructor(private readonly db: Db) {}

  async record(fee: FeeRecord): Promise<void> {
    // One metered fee per payment; re-settlement is idempotent.
    await this.db.query(
      `INSERT INTO fees (payment_id, order_id, merchant_id, currency, gross_minor, fee_bps, fee_minor, net_minor, computed_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (payment_id) DO NOTHING`,
      [
        fee.paymentId,
        fee.orderId,
        fee.merchantId,
        fee.currency,
        fee.gross.minorUnits.toString(),
        fee.feeBps,
        fee.fee.minorUnits.toString(),
        fee.net.minorUnits.toString(),
        fee.computedAt,
      ],
    );
  }

  async listByMerchant(merchantId: string): Promise<readonly FeeRecord[]> {
    const res = await this.db.query<FeeRow>(`SELECT * FROM fees WHERE merchant_id = $1`, [
      merchantId,
    ]);
    return res.rows.map(toFee);
  }
}
