"use client";

import { useState } from "react";
import { DukastackApiError, type PaymentDTO } from "@dukastack/sdk";
import { sdk } from "@/lib/sdk";
import { useCart } from "@/lib/cart";
import { formatMinor } from "@/lib/format";

type Phase =
  | { name: "idle" }
  | { name: "initiating" }
  | { name: "awaiting_pin"; paymentId: string }
  | { name: "paid"; payment: PaymentDTO }
  | { name: "failed"; message: string; paymentId?: string };

/**
 * On-site M-Pesa checkout (STF-2/STF-3). Never leaves the store: submit → STK
 * push → poll status → confirmation, all inline. Every phase has an explicit,
 * accessible state (STF-5) and the button is disabled while in flight to prevent
 * double submits (idempotency is also enforced server-side).
 */
export function CheckoutClient({ merchantName }: { merchantName: string }) {
  const cart = useCart();
  const [phone, setPhone] = useState("");
  const [phase, setPhase] = useState<Phase>({ name: "idle" });

  const disabled = phase.name === "initiating" || phase.name === "awaiting_pin";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!cart.merchantId || cart.items.length === 0) return;
    setPhase({ name: "initiating" });
    try {
      const { payment } = await sdk.checkout.create({
        merchantId: cart.merchantId,
        merchantName,
        method: "mpesa",
        customerPhone: phone,
        lines: cart.items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
      });

      if (payment.status === "failed") {
        setPhase({
          name: "failed",
          message: "We couldn't start the M-Pesa prompt. Please try again.",
        });
        return;
      }

      setPhase({ name: "awaiting_pin", paymentId: payment.id });
      const settled = await sdk.waitForPayment(payment.id, { intervalMs: 3000, attempts: 20 });

      if (settled.status === "paid") {
        cart.clear();
        setPhase({ name: "paid", payment: settled });
      } else {
        setPhase({
          name: "failed",
          message:
            settled.status === "processing"
              ? "Still waiting for M-Pesa. If you entered your PIN, your order will confirm shortly."
              : "The M-Pesa payment did not go through. No money was taken — you can try again.",
          paymentId: settled.id,
        });
      }
    } catch (err) {
      const message =
        err instanceof DukastackApiError ? err.message : "Something went wrong. Please try again.";
      setPhase({ name: "failed", message });
    }
  }

  async function retry() {
    if (phase.name !== "failed" || !phase.paymentId) {
      setPhase({ name: "idle" });
      return;
    }
    setPhase({ name: "awaiting_pin", paymentId: phase.paymentId });
    try {
      await sdk.payments.retry(phase.paymentId);
      const settled = await sdk.waitForPayment(phase.paymentId, { intervalMs: 3000, attempts: 20 });
      if (settled.status === "paid") {
        cart.clear();
        setPhase({ name: "paid", payment: settled });
      } else {
        setPhase({
          name: "failed",
          message: "Still not confirmed. Please try again.",
          paymentId: settled.id,
        });
      }
    } catch {
      setPhase({
        name: "failed",
        message: "Retry failed. Please try again.",
        paymentId: phase.paymentId,
      });
    }
  }

  if (phase.name === "paid") {
    return (
      <div className="alert alert--info" role="status" style={{ padding: 24 }}>
        <h2 style={{ marginTop: 0 }}>Payment received ✅</h2>
        <p>
          Your order <strong>{phase.payment.orderId}</strong> is confirmed for{" "}
          <strong>{phase.payment.amount.display}</strong>. We&apos;ve sent an SMS confirmation.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="field">
        <label htmlFor="phone">M-Pesa phone number</label>
        <input
          id="phone"
          name="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel"
          placeholder="07XX XXX XXX"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          required
          disabled={disabled}
          aria-describedby="phone-hint"
        />
        <span id="phone-hint" className="hint">
          You&apos;ll get a prompt on this number to enter your M-Pesa PIN.
        </span>
      </div>

      {phase.name === "awaiting_pin" && (
        <div
          className="alert alert--info"
          role="status"
          style={{ marginBottom: 16, display: "flex", gap: 10 }}
        >
          <span
            className="spinner"
            style={{ borderTopColor: "var(--native)", borderColor: "rgba(46,125,91,.3)" }}
            aria-hidden
          />
          Check your phone — enter your M-Pesa PIN to complete{" "}
          {formatMinor(cart.subtotalMinor.toString(), cart.currency)}.
        </div>
      )}

      {phase.name === "failed" && (
        <div className="alert alert--error" role="alert" style={{ marginBottom: 16 }}>
          {phase.message}
        </div>
      )}

      {phase.name === "failed" ? (
        <button type="button" className="btn btn--clay" onClick={retry}>
          Try again
        </button>
      ) : (
        <button
          type="submit"
          className="btn btn--clay"
          disabled={disabled || cart.items.length === 0}
        >
          {disabled ? (
            <>
              <span className="spinner" aria-hidden /> Processing…
            </>
          ) : (
            `Pay ${formatMinor(cart.subtotalMinor.toString(), cart.currency)} with M-Pesa`
          )}
        </button>
      )}
    </form>
  );
}
