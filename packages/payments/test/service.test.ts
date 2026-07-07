import { describe, it, expect, beforeEach } from "vitest";
import {
  FixedClock,
  Money,
  ProviderError,
  err,
  ok,
  normalizeMsisdn,
  unwrap,
  type DomainError,
  type Result,
} from "@dukastack/core";
import {
  InMemoryIdempotencyStore,
  InMemoryPaymentRepository,
  InMemoryReplayGuard,
  PaymentService,
  type CallbackEvent,
  type CallbackInput,
  type InitiateResult,
  type Payment,
  type PaymentProvider,
  type RefundResult,
} from "../src/index.js";

const msisdn = unwrap(normalizeMsisdn("0712345678"));

/** Programmable provider isolating the service's orchestration from wire details. */
class StubProvider implements PaymentProvider {
  readonly name = "mpesa" as const;
  private readonly initiations: Array<Result<InitiateResult, DomainError>> = [];
  refundOutcome: RefundResult["outcome"] = "processing";
  initiateCount = 0;

  queueInitiate(providerRef: string): this {
    this.initiations.push(ok({ providerRef, outcome: "processing" }));
    return this;
  }
  queueInitiateError(): this {
    this.initiations.push(err(new ProviderError("network down", { retryable: true })));
    return this;
  }

  async initiate(): Promise<Result<InitiateResult, DomainError>> {
    this.initiateCount += 1;
    return (
      this.initiations.shift() ??
      ok({ providerRef: `chk_${this.initiateCount}`, outcome: "processing" })
    );
  }

  verifyCallback(input: CallbackInput): Result<void, DomainError> {
    return input.pathToken === "ok" ? ok(undefined) : err(new ProviderError("bad token"));
  }

  parseCallback(input: CallbackInput): Result<CallbackEvent, DomainError> {
    const p = JSON.parse(input.rawBody) as {
      providerRef: string;
      outcome: "success" | "failed";
      amountMajor?: number;
      dedupeKey: string;
      receipt?: string;
    };
    return ok({
      providerRef: p.providerRef,
      outcome: p.outcome,
      dedupeKey: p.dedupeKey,
      raw: p,
      ...(p.amountMajor !== undefined ? { amount: Money.of(p.amountMajor, "KES") } : {}),
      ...(p.receipt !== undefined ? { providerTransactionId: p.receipt } : {}),
    });
  }

  async refund(): Promise<Result<RefundResult, DomainError>> {
    return ok({ providerRef: "AG_refund_1", outcome: this.refundOutcome });
  }
}

interface ListenerSpy {
  paid: string[];
  failed: string[];
  refunded: string[];
  mismatches: string[];
}

function makeService(provider: StubProvider, clock = new FixedClock(1_700_000_000_000)) {
  const repo = new InMemoryPaymentRepository();
  const spy: ListenerSpy = { paid: [], failed: [], refunded: [], mismatches: [] };
  const service = new PaymentService({
    repo,
    providers: { mpesa: provider },
    idempotency: new InMemoryIdempotencyStore(clock),
    replayGuard: new InMemoryReplayGuard(clock),
    clock,
    retry: { retries: 1, baseDelayMs: 1, maxDelayMs: 1, jitter: false },
    listener: {
      onPaid: (p) => void spy.paid.push(p.id),
      onFailed: (p) => void spy.failed.push(p.id),
      onRefunded: (p) => void spy.refunded.push(p.id),
      onAmountMismatch: (p) => void spy.mismatches.push(p.id),
    },
  });
  return { service, repo, spy, clock };
}

const checkoutInput = {
  orderId: "ord_1",
  merchantId: "mch_1",
  provider: "mpesa" as const,
  amount: Money.of(1500, "KES"),
  idempotencyKey: "idk_ord_1",
  reference: "ord_1",
  description: "Kitenge Wrap Dress",
  customerMsisdn: msisdn,
};

const callback = (
  payment: Payment,
  over: Partial<Record<string, unknown>> = {},
): CallbackInput => ({
  rawBody: JSON.stringify({
    providerRef: payment.providerRef,
    outcome: "success",
    amountMajor: 1500,
    dedupeKey: "QGH_receipt_1",
    receipt: "QGH_receipt_1",
    ...over,
  }),
  headers: {},
  pathToken: "ok",
});

describe("PaymentService — checkout + callback (PAY-2, PAY-3)", () => {
  let ctx: ReturnType<typeof makeService>;
  let provider: StubProvider;

  beforeEach(() => {
    provider = new StubProvider().queueInitiate("chk_1");
    ctx = makeService(provider);
  });

  it("initiates a checkout into processing, then settles on a success callback", async () => {
    const started = await ctx.service.initiateCheckout(checkoutInput);
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    expect(started.value.status).toBe("processing");
    expect(started.value.providerRef).toBe("chk_1");

    const settled = await ctx.service.handleCallback("mpesa", callback(started.value));
    expect(settled.ok).toBe(true);
    if (!settled.ok) return;
    expect(settled.value.status).toBe("settled");
    if (settled.value.status !== "settled") return;
    expect(settled.value.payment.status).toBe("paid");
    expect(settled.value.payment.providerTransactionId).toBe("QGH_receipt_1");
    expect(ctx.spy.paid).toContain(started.value.id);
  });

  it("is idempotent — a duplicate checkout returns the same payment, one STK push", async () => {
    const first = await ctx.service.initiateCheckout(checkoutInput);
    const second = await ctx.service.initiateCheckout(checkoutInput);
    expect(first.ok && second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(second.value.id).toBe(first.value.id);
    expect(provider.initiateCount).toBe(1); // NOT charged/pushed twice
  });

  it("drops a replayed callback (PAY-7) — settles once only", async () => {
    const started = await ctx.service.initiateCheckout(checkoutInput);
    if (!started.ok) return;
    const first = await ctx.service.handleCallback("mpesa", callback(started.value));
    const replay = await ctx.service.handleCallback("mpesa", callback(started.value));
    expect(first.ok && replay.ok).toBe(true);
    if (!replay.ok) return;
    expect(replay.value.status).toBe("ignored_replay");
    expect(ctx.spy.paid).toHaveLength(1); // settlement side effect fired exactly once
  });

  it("rejects a callback with a bad token", async () => {
    const started = await ctx.service.initiateCheckout(checkoutInput);
    if (!started.ok) return;
    const res = await ctx.service.handleCallback("mpesa", {
      ...callback(started.value),
      pathToken: "forged",
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("PROVIDER_ERROR");
  });

  it("marks the payment failed on a failed callback and never orphans it", async () => {
    const started = await ctx.service.initiateCheckout(checkoutInput);
    if (!started.ok) return;
    const res = await ctx.service.handleCallback("mpesa", {
      rawBody: JSON.stringify({
        providerRef: started.value.providerRef,
        outcome: "failed",
        dedupeKey: "chk_1_fail",
      }),
      headers: {},
      pathToken: "ok",
    });
    expect(res.ok).toBe(true);
    if (!res.ok || res.value.status !== "failed") return;
    expect(res.value.payment.status).toBe("failed");
    expect(ctx.spy.failed).toContain(started.value.id);
  });

  it("flags an amount mismatch but still settles the money that arrived (REC-1)", async () => {
    const started = await ctx.service.initiateCheckout(checkoutInput);
    if (!started.ok) return;
    const res = await ctx.service.handleCallback(
      "mpesa",
      callback(started.value, { amountMajor: 1000, dedupeKey: "QGH_short" }),
    );
    expect(res.ok).toBe(true);
    expect(ctx.spy.mismatches).toContain(started.value.id);
  });

  it("persists a failed payment when initiation exhausts retries (no orphan)", async () => {
    const p = new StubProvider().queueInitiateError().queueInitiateError();
    const c = makeService(p);
    const res = await c.service.initiateCheckout(checkoutInput);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.status).toBe("failed");
    expect(c.spy.failed).toContain(res.value.id);
  });
});

describe("PaymentService — refunds (PAY-5)", () => {
  it("records an async B2C refund as processing, then confirms it via the result webhook", async () => {
    const provider = new StubProvider().queueInitiate("chk_1");
    const ctx = makeService(provider);
    const started = await ctx.service.initiateCheckout(checkoutInput);
    if (!started.ok) return;
    await ctx.service.handleCallback("mpesa", callback(started.value));

    const refunded = await ctx.service.refundPayment(started.value.id, Money.of(500, "KES"), {
      reason: "size exchange",
      destinationMsisdn: msisdn,
    });
    expect(refunded.ok).toBe(true);
    if (!refunded.ok) return;
    // Status stays paid until the async B2C result confirms.
    expect(refunded.value.status).toBe("paid");
    expect(refunded.value.refunds[0]?.status).toBe("processing");

    const confirmed = await ctx.service.confirmRefund(started.value.id, "AG_refund_1", true);
    expect(confirmed.ok).toBe(true);
    if (!confirmed.ok) return;
    expect(confirmed.value.status).toBe("partially_refunded");
    expect(ctx.spy.refunded).toContain(started.value.id);
  });

  it("refuses to refund more than the captured amount", async () => {
    const provider = new StubProvider().queueInitiate("chk_1");
    const ctx = makeService(provider);
    const started = await ctx.service.initiateCheckout(checkoutInput);
    if (!started.ok) return;
    await ctx.service.handleCallback("mpesa", callback(started.value));
    const res = await ctx.service.refundPayment(started.value.id, Money.of(2000, "KES"), {
      destinationMsisdn: msisdn,
    });
    expect(res.ok).toBe(false);
  });

  it("settles a synchronous refund immediately (card-style)", async () => {
    const provider = new StubProvider().queueInitiate("chk_1");
    provider.refundOutcome = "succeeded";
    const ctx = makeService(provider);
    const started = await ctx.service.initiateCheckout(checkoutInput);
    if (!started.ok) return;
    await ctx.service.handleCallback("mpesa", callback(started.value));
    const res = await ctx.service.refundPayment(started.value.id, Money.of(1500, "KES"), {
      destinationMsisdn: msisdn,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.status).toBe("refunded");
  });
});
