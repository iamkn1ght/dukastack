import { FixedClock, Money, type Currency } from "@dukastack/core";
import { createPayment, markPaid, markProcessing, type Payment } from "@dukastack/payments";

export const clock = new FixedClock(1_700_000_000_000);

export function paidPayment(opts: {
  orderId: string;
  amountMajor: number;
  receipt: string;
  currency?: Currency;
}): Payment {
  const p = createPayment(
    {
      orderId: opts.orderId,
      merchantId: "mch_1",
      provider: "mpesa",
      amount: Money.of(opts.amountMajor, opts.currency ?? "KES"),
      idempotencyKey: `idk_${opts.orderId}`,
    },
    clock,
  );
  const processing = markProcessing(p, `chk_${opts.orderId}`, clock);
  if (!processing.ok) throw processing.error;
  const paid = markPaid(processing.value, { providerTransactionId: opts.receipt }, clock);
  if (!paid.ok) throw paid.error;
  return paid.value;
}

export function processingPayment(orderId: string, amountMajor: number): Payment {
  const p = createPayment(
    {
      orderId,
      merchantId: "mch_1",
      provider: "mpesa",
      amount: Money.of(amountMajor, "KES"),
      idempotencyKey: `idk_${orderId}`,
    },
    clock,
  );
  const processing = markProcessing(p, `chk_${orderId}`, clock);
  if (!processing.ok) throw processing.error;
  return processing.value;
}
