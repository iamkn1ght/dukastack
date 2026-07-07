# Dukastack — Path to MVP Sprint Plan

**Phase 0 → the Done test.** Distilled from [dukastack-sprint-backlog.html](dukastack%20brandguide/dukastack-sprint-backlog.html) and the [strategy pack](dukastack%20brandguide/dukastack-strategy_v01_20260627.md). Companion to [recap.md](dukastack%20brandguide/recap.md).

| | |
|---|---|
| **Cadence** | 1-week sprints |
| **Squad** | ~2–3 engineers + founder |
| **Span** | Sprint 0 → Sprint 8 (~9 weeks) |
| **Scope** | 37 stories · ~112 points (of the 51-story / ~154-pt full backlog) |
| **Exit** | The single Done test — ≥2 KMV-portfolio merchants transacting real M-Pesa volume, unattended |
| **Substrate** | Medusa v2 (pre-built) — points are spent on the *rails*, not the primitives |

> **MoSCoW:** `Must` = MVP-critical · `Should` = strongly wanted · `Could` = if capacity allows. Points are directional planning aids, not commitments.

---

## The MVP critical path

The one chain that decides whether the company is real. Everything else supports it:

```
Infra (S0)
  → M-Pesa module + catalog model (S1)
    → payment state machine + admin (S2)
      → storefront + cart (S3)
        → on-site STK checkout end-to-end + refunds (S4)   ← the wedge proven
          → comms + reconciliation (S5)                     ← "the money reconciles"
            → API/SDK + metering + quality floor (S6)
              → docs + agentic-ready catalog + regulatory (S7)
                → pilot onboarding → the Done test (S8)      ← DONE
```

**Highest-risk epics: PAY and STF.** If the engine substrate or default payment rail changes, re-point these two first — they carry the most risk. `API-4` deliberately keeps the future agentic surface unblocked without pulling it into MVP.

---

## Sprint-by-sprint

### Sprint 0 — Foundation & infra · `FND` · 9 pts
**Goal:** a reproducible, observable Medusa v2 environment on KMV infra that anyone can boot from a versioned Reboot Pack.

| ID | Story | Pts | Pri |
|---|---|---|---|
| FND-1 | Stand up Medusa v2 on KMV infra, reproducible from a versioned Reboot Pack | 3 | Must |
| FND-2 | CI/CD + dev/staging/prod environments with secrets management | 2 | Must |
| FND-3 | Repo conventions, Node 22 / TS / Fastify alignment, lint + test scaffold | 2 | Must |
| FND-4 | Observability baseline — logs, error tracking, uptime | 2 | Should |

**Depends on:** nothing (start here). **Exit / demo:** a fresh deploy from the Reboot Pack boots admin + API; Supabase locked to eu-west-1; merge-to-main auto-deploys staging; errors surface to a channel.

---

### Sprint 1 — M-Pesa module + catalog model · `PAY` `CAT` · 13 pts
**Goal:** the M-Pesa rail exists as a swappable Medusa payment module and can fire an STK push; the catalog can hold real products.

| ID | Story | Pts | Pri |
|---|---|---|---|
| PAY-1 | Kipkiren Pay / direct-Daraja provider as a swappable Medusa payment module | 5 | Must |
| PAY-2 | STK-push initiation from cart → checkout | 5 | Must |
| CAT-1 | Product / variant / price model + inventory tracking | 3 | Must |

**Depends on:** S0 (infra). **Exit / demo:** the module registers as a payment provider, sandbox token auth works, a test phone receives the STK prompt bound to an order; a product with variants/prices exists with stock tracked.

---

### Sprint 2 — Payment state machine + merchant admin · `PAY` `CAT` · 15 pts
**Goal:** payments resolve correctly and safely (no orphaned orders, no double charges); a non-engineer can run the catalog.

| ID | Story | Pts | Pri |
|---|---|---|---|
| PAY-3 | Callback handling + order state machine (pending → paid → failed) | 5 | Must |
| PAY-4 | STK retry + timeout handling with idempotency | 3 | Must |
| PAY-7 | Webhook signature verification + replay protection | 2 | Must |
| CAT-2 | Merchant admin usable by a non-engineer for catalog + inventory | 5 | Must |

**Depends on:** S1 (STK initiation must exist before callbacks/retries). **Exit / demo:** a successful payment confirms the order and failures never orphan one; a timed-out STK retries with no duplicate charge; forged/replayed callbacks are rejected; a non-technical user creates a product and adjusts stock **unaided in a usability test**.

---

### Sprint 3 — Reference storefront + cart · `STF` `CAT` · 11 pts
**Goal:** a real customer-facing store — mobile-first — with a cart and an on-site checkout shell, and accurate orders in admin.

| ID | Story | Pts | Pri |
|---|---|---|---|
| STF-1 | Next.js reference theme, mobile-first, consuming the API/SDK | 5 | Must |
| STF-2 | Cart + on-site checkout flow (no redirect) | 3 | Must |
| CAT-3 | Orders view in admin with accurate status | 3 | Must |

**Depends on:** S1 (catalog/API), S2 (order state). **Exit / demo:** the catalog renders and product + cart pages work on mobile; a customer reaches checkout without leaving the store; orders appear in admin with correct status and stock decrements on order.

---

### Sprint 4 — On-site checkout end-to-end + refunds + card fallback · `PAY` `STF` · 14 pts
**Goal:** **the wedge, proven** — a real STK payment completes on the storefront, refunds work, and there's one card fallback. Performance meets the Kenyan-device reality.

| ID | Story | Pts | Pri |
|---|---|---|---|
| STF-3 | M-Pesa STK checkout wired into the storefront end-to-end | 3 | Must |
| STF-4 | Core Web Vitals floor on a mid-range Android over mobile network | 3 | Must |
| PAY-5 | Partial refund flow over M-Pesa | 3 | Must |
| PAY-6 | Paystack card fallback module | 3 | Should |
| STF-5 | Empty / error / loading states for graceful failure | 2 | Should |

**Depends on:** S2 (payment state machine), S3 (storefront + cart). **Exit / demo:** a real order is paid via STK on the storefront; a partial refund reflects in the order; a non-M-Pesa card checkout completes end-to-end at least once; the store meets agreed LCP/INP thresholds on the test device.

> **Milestone:** at S4's end the core value proposition — *on-site M-Pesa checkout that a customer completes without leaving the store* — physically works.

---

### Sprint 5 — Comms + reconciliation · `MSG` `REC` · 15 pts
**Goal:** the money can be *trusted* (reconciliation) and the customer is *kept informed* (confirmations + cart recovery). This closes the "…and the money reconciles" clause of the Done test.

| ID | Story | Pts | Pri |
|---|---|---|---|
| REC-1 | Automated M-Pesa reconciliation — settlement tied to orders | 5 | Must |
| MSG-1 | Order confirmation over SMS / WhatsApp via Todoku | 3 | Must |
| MSG-2 | Abandoned-cart recovery (one message) | 3 | Must |
| REC-2 | Basic financial visibility — sales, settled, pending | 2 | Must |
| MSG-3 | Delivery / status-update message hook (scaffold for Itafika) | 2 | Could |

**Depends on:** S4 (real settled transactions to reconcile against). **Exit / demo:** finance can match settlement to orders and discrepancies are flagged; a paid order triggers a confirmation; an abandoned cart triggers one recovery message after a threshold; a merchant sees daily totals.

---

### Sprint 6 — API + SDK + metering + quality floor · `API` `REC` `REG` `CAT` · 12 pts
**Goal:** make the engine *consumable and legible* — documented API, typed SDK, the take-rate meter running (at 0%), and the quality/oversell floor.

| ID | Story | Pts | Pri |
|---|---|---|---|
| API-1 | Public REST API surface documented (catalog/cart/checkout/orders) | 3 | Must |
| API-2 | Typed JS SDK for storefront consumption | 3 | Must |
| REC-3 | Transaction take-rate metering (at zero rate) | 2 | Must |
| CAT-4 | Oversell prevention | 2 | Should |
| REG-2 | Quality floor — keyboard focus, reduced motion, responsive | 2 | Must |

**Depends on:** stable API from S1–S4; reconciliation from S5 (metering rides the same transaction path). **Exit / demo:** docs cover catalog/cart/checkout/orders; the SDK is published internally and the sample storefront builds against it; a per-transaction fee is computed and recorded even at 0%; an out-of-stock variant cannot be ordered; storefront + admin pass the accessibility checklist.

---

### Sprint 7 — Docs, agentic-ready catalog, regulatory & security · `API` `REG` · 10 pts
**Goal:** de-risk the two non-negotiables before real merchants — regulatory posture and security — and prove the docs let an outside dev build. Keep the agentic future unblocked.

| ID | Story | Pts | Pri |
|---|---|---|---|
| REG-1 | CBK / NPS payment-path posture + DPA 2019 / ODPC data handling, documented | 3 | Must |
| API-3 | Developer docs good enough for an outside dev ("Brian") to build unaided | 3 | Should |
| REG-3 | Security pass — secrets, PII, webhook auth review | 2 | Should |
| API-4 | Catalog architected for the future agentic endpoint | 2 | Should |

**Depends on:** S6 (API/SDK + docs base). **Exit / demo:** a compliance note is reviewed and signed off; an external dev builds a basic storefront from docs in a dry run; no high-severity security findings remain open; the catalog exposes a structured, machine-readable product feed (agentic surface not blocked).

---

### Sprint 8 — Pilot onboarding → the Done test · `PIL` · 13 pts
**Goal:** put it in real merchants' hands and pass the single Done test. This is the sprint the whole plan exists for.

| ID | Story | Pts | Pri |
|---|---|---|---|
| PIL-1 | Onboard 2–3 KMV-portfolio design-partner merchants live | 5 | Must |
| PIL-2 | Runbooks — support, refund, reconciliation ops | 3 | Must |
| PIL-3 | The Done test — unattended, repeatable, real M-Pesa order by a non-engineer merchant | 3 | Must |
| PIL-4 | Pilot feedback loop + issue triage | 2 | Should |

**Depends on:** everything (S0–S7). **Exit / demo (= MVP Done):** ≥2 merchants transacting real M-Pesa volume; a non-author can execute a refund from the runbook; **3+ consecutive orders complete on-site, reconcile, and are visible — with no Dukastack staff touching the transaction.**

---

## Dependency map (epic level)

```
FND ──▶ PAY ──▶ REC ──▶ FEE-metering
  │      │  ╲
  │      │   ╲──▶ STF ──▶ (checkout e2e)
  │      ▼        │
  └───▶ CAT ──────┘
         │
         ▼
        API ──▶ REG ──▶ PIL ──▶ ✅ DONE
        MSG ────────────┘
```

- **PAY and STF are the risk core** — sequence and staff them first.
- **REC (S5) cannot precede real settled transactions (S4)** — reconciliation needs something to reconcile.
- **PIL (S8) is a true integration gate** — it depends on every prior epic; do not compress it.
- **MSG** can slip a sprint without breaking the critical path (confirmations are Must, but not a checkout blocker); **REC cannot.**

---

## Scope discipline — explicitly NOT in the path to MVP

Guard these out (they are Phase 1+ in the backlog, `KIT` / `FEE` / `ACQ` / `SUP`):

- Self-serve sign-up / open API tier — services-led onboarding only at first.
- Bespoke per-merchant theming at scale.
- Multi-vendor / marketplace splits and disbursements.
- The live agentic-checkout endpoint (only the *catalog architecture* for it, via API-4).
- White-label agency program; full Identiti KYC / Hakken discovery / Itafika logistics depth — hook interfaces, defer depth.
- **Turning the take-rate on** (that's `FEE-1`, S10) — MVP only *meters* it at 0% (`REC-3`).

---

## Risk register

| Risk | Where it bites | Mitigation |
|---|---|---|
| Daraja/Kipkiren Pay integration harder than scoped | S1–S2 | Front-load PAY; sandbox first; idempotency + webhook verification as Must, not later |
| Orphaned orders / double charges | S2 | State machine (PAY-3), idempotent retries (PAY-4), replay protection (PAY-7) all in one sprint |
| Reconciliation reveals settlement mismatches | S5 | Automate matching + flag discrepancies early; finance can audit before pilots |
| Non-engineer merchant can't actually run admin | S2 | CAT-2 gated by a real usability test, not a self-assessment |
| Storefront too slow on real Kenyan devices/networks | S4 | CWV floor (STF-4) tested on an actual mid-range Android over mobile network |
| Regulatory gap surfaces late | S7 | CBK/NPS + DPA posture documented and signed off *before* onboarding real merchants |
| Substrate/rail decision reverses | Whole plan | If Medusa v2 or the default rail changes, re-point PAY + STF first |

---

## What comes right after MVP (Phase 1 · S9–S13, ~42 pts)

Not part of the path to Done, but the immediate next arc — services-led merchant wedge:

- **S9 · `KIT`** — Store-in-a-fortnight build kit (templated intake→launch, 2–3 theming variants).
- **S10 · `KIT` `FEE` `ACQ`** — Self-onboarding + **take-rate turned on** + results dashboards.
- **S11 · `FEE` `ACQ`** — Billing/invoicing + sourcing engine.
- **S12 · `ACQ`** — First external merchant cohort (toward 15–30) + public references.
- **S13 · `SUP`** — Support SLAs + productized "care" retainer.
