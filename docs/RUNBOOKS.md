# Operations Runbooks (PIL-2)

Executable by a non-author. Each runbook lists trigger, steps, and verification.

---

## Runbook 1 — Issue a refund

**When:** a customer is owed money back (full or partial).

1. Find the payment id: `GET /v1/orders/:orderId` (admin) → `payment.id`, and the
   refundable remaining = `amount − Σ succeeded refunds`.
2. Issue the refund:
   ```
   POST /v1/payments/:paymentId/refund
   x-api-key: <admin key>
   { "amountMajor": 500, "reason": "size exchange", "destinationPhone": "07…" }
   ```
   - M-Pesa refunds go out over **B2C** and return `processing`.
3. **Verify:** the async B2C result webhook flips the refund to `succeeded` and the
   payment status to `partially_refunded` / `refunded`. Re-check
   `GET /v1/payments/:paymentId` → `refunds[].status === "succeeded"`.

**Guardrails:** the engine rejects refunds above the captured amount and refunds
on unsettled payments — you cannot over-refund.

---

## Runbook 2 — Daily reconciliation

**When:** end of day, or when a settlement looks off.

1. Pull the day's payments (admin `GET /v1/orders?merchantId=…`) and the M-Pesa
   settlement statement for the same shortcode.
2. Run reconciliation (the `reconcile()` engine powers this; a scheduled job emits
   the report). Inspect `discrepancies[]`:
   - `missing_settlement` — we marked it paid but no money on the statement →
     confirm the receipt with Safaricom; if truly unpaid, the callback may have
     been lost (check webhook logs by `providerRef`).
   - `unmatched_settlement` — money with no order → likely a direct C2B payment;
     match manually or refund.
   - `amount_mismatch` — settle the delta with the customer; flagged with expected
     vs actual.
   - `duplicate_settlement` — one receipt settled twice → raise with Safaricom.
3. **Verify:** `report.balanced === true` (zero discrepancies) closes the day.

---

## Runbook 3 — "Customer paid but order still says awaiting payment"

Most common support ticket.

1. `GET /v1/payments/:id` — check `status`.
   - `processing` and the customer confirms they paid → the callback was delayed
     or lost. Confirm the receipt exists on the M-Pesa statement.
2. If confirmed paid but stuck: replay the callback (safe — replay-guarded and
   idempotent) or run the settlement backfill with the receipt. The order settles
   exactly once regardless of how many times the callback is delivered.
3. If the STK prompt never arrived: `POST /v1/payments/:id/retry` (idempotent — no
   double charge).
4. **Verify:** status → `paid`, confirmation SMS sent, inventory committed.

---

## Runbook 4 — Reproducible redeploy (Reboot Pack)

1. `node scripts/reboot-pack.mjs --verify` — fails if region ≠ eu-west-1 or a
   required secret is missing.
2. `npm run build` then `node scripts/reboot-pack.mjs --deploy --env <env>`.
3. **Verify:** `GET /health/ready` returns `region` and provider availability;
   run `npm test -- apps/api/test/done-test.test.ts` against a staging seed.

---

## Escalation

- **P0** (payments failing / money at risk): page on-call; check provider status,
  webhook auth logs, and recent config changes; roll back via Reboot Pack.
- **P1** (degraded, no money at risk): triage within the business day.
- Capture every incident's `x-request-id` — it threads the structured logs.
