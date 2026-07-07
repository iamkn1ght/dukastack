import type { Payment, PaymentRepository } from "@dukastack/payments";
import type { Db } from "./db.js";
import { serializeAttempts, serializeRefunds, toPayment, type PaymentRow } from "./mappers.js";

export class PostgresPaymentRepository implements PaymentRepository {
  constructor(private readonly db: Db) {}

  async save(payment: Payment): Promise<void> {
    await this.db.query(
      `INSERT INTO payments (
         id, order_id, merchant_id, provider, amount_minor, currency, status,
         idempotency_key, provider_ref, provider_transaction_id, customer_msisdn,
         attempts, refunds, metadata, created_at, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
       ON CONFLICT (id) DO UPDATE SET
         status = EXCLUDED.status,
         provider_ref = EXCLUDED.provider_ref,
         provider_transaction_id = EXCLUDED.provider_transaction_id,
         attempts = EXCLUDED.attempts,
         refunds = EXCLUDED.refunds,
         updated_at = EXCLUDED.updated_at`,
      [
        payment.id,
        payment.orderId,
        payment.merchantId,
        payment.provider,
        payment.amount.minorUnits.toString(),
        payment.amount.currency,
        payment.status,
        payment.idempotencyKey,
        payment.providerRef ?? null,
        payment.providerTransactionId ?? null,
        payment.customerMsisdn ?? null,
        JSON.stringify(serializeAttempts(payment.attempts)),
        JSON.stringify(serializeRefunds(payment.refunds)),
        JSON.stringify(payment.metadata),
        payment.createdAt,
        payment.updatedAt,
      ],
    );
  }

  async findById(id: string): Promise<Payment | null> {
    const res = await this.db.query<PaymentRow>(`SELECT * FROM payments WHERE id = $1`, [id]);
    return res.rows[0] ? toPayment(res.rows[0]) : null;
  }

  async findByProviderRef(providerRef: string): Promise<Payment | null> {
    const res = await this.db.query<PaymentRow>(`SELECT * FROM payments WHERE provider_ref = $1`, [
      providerRef,
    ]);
    return res.rows[0] ? toPayment(res.rows[0]) : null;
  }

  async findByOrderId(orderId: string): Promise<Payment | null> {
    const res = await this.db.query<PaymentRow>(
      `SELECT * FROM payments WHERE order_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [orderId],
    );
    return res.rows[0] ? toPayment(res.rows[0]) : null;
  }
}
