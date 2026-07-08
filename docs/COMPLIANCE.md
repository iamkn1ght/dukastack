# Regulatory & Data-Protection Posture (REG-1)

> **Status:** engineering posture documented and implemented in code. Legal
> review and formal sign-off are the remaining external steps (see end).
> This is a compliance _note_ for review, not legal advice.

## 1. Payments — CBK / National Payment System (NPS)

**What Dukastack does.** Dukastack orchestrates payments over licensed rails; it
does **not** hold, pool, or settle customer funds itself. Collection runs through
**Safaricom Daraja (Lipa na M-Pesa Online / STK push)** — either direct or via
the KMV-aggregated Kipkiren Pay shortcode — and card fallback runs through
**Paystack**. Money moves merchant⇄customer over these CBK-regulated /
PSP-licensed rails; Dukastack is the software layer that initiates, tracks, and
reconciles those movements.

**Posture points:**

- **No custody / no float.** Settlement lands in the merchant's own M-Pesa
  shortcode or PSP account. Dukastack never becomes an unlicensed deposit-taker
  or money-remitter. The take-rate (REC-3) is a software fee on a transaction,
  metered and invoiced — not a spread taken from held funds.
- **Traceability.** Every payment is reconciled to a settlement record with
  discrepancy flagging ([reconciliation](../packages/reconciliation)); a finance
  reviewer can tie each shilling on the M-Pesa statement to an order.
- **Refunds** are issued over M-Pesa **B2C** from the merchant's own shortcode,
  auditable end-to-end (initiate → async result webhook → confirmed).
- **Where a licence question arises** (e.g. if Dukastack ever aggregates
  settlement across merchants into a Dukastack-controlled account), that model is
  **out of the MVP** and gated behind the payments licence review below.

## 2. Data protection — Data Protection Act 2019 / ODPC

Kenya's DPA 2019 and the Office of the Data Protection Commissioner (ODPC) govern
personal data (customer phone numbers, names, order history).

**Implemented data-minimization controls:**

- **PII minimization in logs.** The logger redacts secrets and sensitive headers;
  phone numbers are masked (`maskMsisdn`, e.g. `2547*****678`) in error details
  and receipts. Validation errors never echo the full number.
  ([`phone.ts`](../packages/core/src/phone.ts), [`logger.ts`](../apps/api/src/logger.ts))
- **Purpose limitation.** A customer's phone is captured for one order and used to
  push the STK prompt and send the confirmation — stated at the point of capture
  in the storefront checkout copy.
- **Lawful basis & consent.** Checkout collects only what's needed to transact;
  the storefront surfaces a plain-language note ("Your number is only used for
  this order").
- **Security of processing** (see [SECURITY.md](SECURITY.md)): webhook signature
  verification, replay protection, constant-time secret comparison, secrets never
  in code, TLS-terminated ingress, least-privilege API keys.
- **Data residency.** Infrastructure is pinned to **eu-west-1** (config + Reboot
  Pack region lock). Cross-border transfer posture is documented for the ODPC
  registration.

**Records-of-processing readiness:** the data captured (identifiers, order,
settlement), retention intent, and the processors involved (Safaricom, Paystack,
Todoku, Supabase) are enumerated so an ROPA and ODPC registration can be filed.

## 3. What still requires a human (external)

- [ ] **Legal review & sign-off** of this note by counsel.
- [ ] **Payments licence review** — confirm the direct/aggregated model needs no
      PSP/PSSP authorization for the chosen settlement topology.
- [ ] **ODPC registration** as a data controller/processor and ROPA filing.
- [ ] **Production Daraja go-live** approval and shortcode/passkey issuance.
