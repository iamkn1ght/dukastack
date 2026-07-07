import { describe, it, expect } from "vitest";
import { FixedClock, Money, newId } from "@dukastack/core";
import {
  applyRefund,
  createPayment,
  markFailed,
  markPaid,
  markProcessing,
  refundableRemaining,
  totalRefunded,
  type Payment,
  type Refund,
} from "../src/index.js";

const clock = new FixedClock(1_700_000_000_000);

function newPaidPayment(amountMajor = 1000): Payment {
  const p = createPayment(
    {
      orderId: "ord_1",
      merchantId: "mch_1",
      provider: "mpesa",
      amount: Money.of(amountMajor, "KES"),
      idempotencyKey: "idk_1",
    },
    clock,
  );
  const processing = markProcessing(p, "chk_1", clock);
  if (!processing.ok) throw processing.error;
  const paid = markPaid(processing.value, { providerTransactionId: "QGH1234" }, clock);
  if (!paid.ok) throw paid.error;
  return paid.value;
}

function refund(payment: Payment, amountMajor: number): Refund {
  return {
    id: newId("ref", clock.nowMs()),
    paymentId: payment.id,
    amount: Money.of(amountMajor, "KES"),
    status: "succeeded",
    createdAt: clock.now(),
    updatedAt: clock.now(),
  };
}

describe("payment aggregate", () => {
  it("starts pending and records attempts through the lifecycle", () => {
    const p = createPayment(
      {
        orderId: "o",
        merchantId: "m",
        provider: "mpesa",
        amount: Money.of(500, "KES"),
        idempotencyKey: "k",
      },
      clock,
    );
    expect(p.status).toBe("pending");
    const processing = markProcessing(p, "chk_9", clock);
    expect(processing.ok).toBe(true);
    if (!processing.ok) return;
    expect(processing.value.status).toBe("processing");
    expect(processing.value.providerRef).toBe("chk_9");
    expect(processing.value.attempts).toHaveLength(1);
  });

  it("cannot mark a failed payment as paid (guards double settlement)", () => {
    const p = createPayment(
      {
        orderId: "o",
        merchantId: "m",
        provider: "mpesa",
        amount: Money.of(500, "KES"),
        idempotencyKey: "k",
      },
      clock,
    );
    const processing = markProcessing(p, "chk", clock);
    if (!processing.ok) return;
    const failed = markFailed(processing.value, { resultCode: "1032" }, clock);
    if (!failed.ok) return;
    const paid = markPaid(failed.value, {}, clock);
    expect(paid.ok).toBe(false);
  });

  describe("refunds (PAY-5)", () => {
    it("marks partially_refunded then refunded as amounts accumulate", () => {
      const paid = newPaidPayment(1000);
      const first = applyRefund(paid, refund(paid, 400), clock);
      expect(first.ok).toBe(true);
      if (!first.ok) return;
      expect(first.value.status).toBe("partially_refunded");
      expect(totalRefunded(first.value).equals(Money.of(400, "KES"))).toBe(true);
      expect(refundableRemaining(first.value).equals(Money.of(600, "KES"))).toBe(true);

      const second = applyRefund(first.value, refund(first.value, 600), clock);
      expect(second.ok).toBe(true);
      if (!second.ok) return;
      expect(second.value.status).toBe("refunded");
      expect(refundableRemaining(second.value).isZero).toBe(true);
    });

    it("refuses to refund more than was captured", () => {
      const paid = newPaidPayment(1000);
      const tooMuch = applyRefund(paid, refund(paid, 1200), clock);
      expect(tooMuch.ok).toBe(false);
      if (!tooMuch.ok) expect(tooMuch.error.code).toBe("VALIDATION");
    });

    it("refuses to refund an unsettled payment", () => {
      const p = createPayment(
        {
          orderId: "o",
          merchantId: "m",
          provider: "mpesa",
          amount: Money.of(500, "KES"),
          idempotencyKey: "k",
        },
        clock,
      );
      const res = applyRefund(p, refund(p, 100), clock);
      expect(res.ok).toBe(false);
    });
  });
});
