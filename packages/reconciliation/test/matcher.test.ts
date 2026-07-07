import { describe, it, expect } from "vitest";
import { Money } from "@dukastack/core";
import { reconcile, summarize, meterTakeRate, type SettlementRecord } from "../src/index.js";
import { clock, paidPayment, processingPayment } from "./_helpers.ts";

const settlement = (txId: string, amountMajor: number): SettlementRecord => ({
  providerTransactionId: txId,
  amount: Money.of(amountMajor, "KES"),
  occurredAt: clock.now(),
});

describe("reconcile (REC-1)", () => {
  it("balances when every settled payment has a matching settlement", () => {
    const payments = [
      paidPayment({ orderId: "o1", amountMajor: 1500, receipt: "R1" }),
      paidPayment({ orderId: "o2", amountMajor: 800, receipt: "R2" }),
    ];
    const report = reconcile("KES", payments, [settlement("R1", 1500), settlement("R2", 800)]);
    expect(report.balanced).toBe(true);
    expect(report.matchedCount).toBe(2);
    expect(report.discrepancyCount).toBe(0);
  });

  it("flags a missing settlement (money we expected but did not receive)", () => {
    const payments = [paidPayment({ orderId: "o1", amountMajor: 1500, receipt: "R1" })];
    const report = reconcile("KES", payments, []);
    expect(report.balanced).toBe(false);
    expect(report.discrepancies[0]?.type).toBe("missing_settlement");
  });

  it("flags an unmatched settlement (money with no order)", () => {
    const report = reconcile("KES", [], [settlement("R_orphan", 999)]);
    expect(report.discrepancies[0]?.type).toBe("unmatched_settlement");
  });

  it("flags an amount mismatch", () => {
    const payments = [paidPayment({ orderId: "o1", amountMajor: 1500, receipt: "R1" })];
    const report = reconcile("KES", payments, [settlement("R1", 1400)]);
    const d = report.discrepancies[0];
    expect(d?.type).toBe("amount_mismatch");
    expect(d?.expected?.equals(Money.of(1500, "KES"))).toBe(true);
    expect(d?.actual?.equals(Money.of(1400, "KES"))).toBe(true);
  });

  it("flags duplicate settlements", () => {
    const payments = [paidPayment({ orderId: "o1", amountMajor: 1500, receipt: "R1" })];
    const report = reconcile("KES", payments, [settlement("R1", 1500), settlement("R1", 1500)]);
    expect(report.discrepancies.some((d) => d.type === "duplicate_settlement")).toBe(true);
  });
});

describe("summarize (REC-2)", () => {
  it("produces gross, pending, fees and payout for the merchant view", () => {
    const payments = [
      paidPayment({ orderId: "o1", amountMajor: 1500, receipt: "R1" }),
      paidPayment({ orderId: "o2", amountMajor: 500, receipt: "R2" }),
      processingPayment("o3", 300),
    ];
    const fees = payments
      .filter((p) => p.status === "paid")
      .map((p) => meterTakeRate(p, 150, clock)); // 1.5% while illustrating
    const summary = summarize("KES", payments, fees);

    expect(summary.grossSales.equals(Money.of(2000, "KES"))).toBe(true);
    expect(summary.pending.equals(Money.of(300, "KES"))).toBe(true);
    expect(summary.settledCount).toBe(2);
    expect(summary.pendingCount).toBe(1);
    // fees = 1.5% of 2000 = 30; payout = 2000 - 0 refunds - 30 = 1970
    expect(summary.fees.equals(Money.of(30, "KES"))).toBe(true);
    expect(summary.payout.equals(Money.of(1970, "KES"))).toBe(true);
  });
});
