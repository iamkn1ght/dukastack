import { describe, it, expect } from "vitest";
import { Money } from "@dukastack/core";
import { meterTakeRate, feeSavingsVsAggregator } from "../src/index.js";
import { clock, paidPayment } from "./_helpers.ts";

describe("take-rate metering (REC-3)", () => {
  it("meters exactly zero at 0 bps but still records gross and net", () => {
    const payment = paidPayment({ orderId: "o1", amountMajor: 1500, receipt: "R1" });
    const fee = meterTakeRate(payment, 0, clock);
    expect(fee.fee.isZero).toBe(true);
    expect(fee.gross.equals(Money.of(1500, "KES"))).toBe(true);
    expect(fee.net.equals(Money.of(1500, "KES"))).toBe(true);
    expect(fee.feeBps).toBe(0);
    expect(fee.paymentId).toBe(payment.id);
  });

  it("meters a non-zero take rate correctly (150 bps of 2000 = 30)", () => {
    const payment = paidPayment({ orderId: "o2", amountMajor: 2000, receipt: "R2" });
    const fee = meterTakeRate(payment, 150, clock);
    expect(fee.fee.equals(Money.of(30, "KES"))).toBe(true);
    expect(fee.net.equals(Money.of(1970, "KES"))).toBe(true);
  });

  it("computes the savings-vs-aggregator pitch (FEE-3)", () => {
    const gross = Money.of(1000, "KES");
    // native ~1.25% vs aggregator ~3.5%
    const s = feeSavingsVsAggregator(gross, 125, 350);
    expect(s.dukastackFee.equals(Money.of(12.5, "KES"))).toBe(true);
    expect(s.aggregatorFee.equals(Money.of(35, "KES"))).toBe(true);
    expect(s.saved.equals(Money.of(22.5, "KES"))).toBe(true);
  });
});
