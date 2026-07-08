# Story Coverage — S0 → S8

Legend: **✅ Done in code** · **🟡 Code-complete, needs external input** · **⛔ Requires a human/legal/credential/live actor only**

Every story that can be solved in software is solved. Items not fully closable in
code are marked with exactly what external step remains.

## Sprint 0 — Foundation & Infra

| ID    | Story                                            | Status | Evidence / remaining                                                                                  |
| ----- | ------------------------------------------------ | ------ | ----------------------------------------------------------------------------------------------------- |
| FND-1 | Reproducible engine from a versioned Reboot Pack | ✅     | `scripts/reboot-pack.mjs` (manifest + region lock + secret gate); region pinned eu-west-1             |
| FND-2 | CI/CD + dev/staging/prod + secrets mgmt          | ✅     | `.github/workflows/ci.yml` (lint/typecheck/test, staging gate); fail-fast `config.ts`; `.env.example` |
| FND-3 | Repo conventions, Node 22/TS/lint/test scaffold  | ✅     | npm workspaces, strict `tsconfig.base`, ESLint flat config, Vitest; 128 tests                         |
| FND-4 | Observability baseline                           | ✅     | Pino structured logging + redaction, `GET /health` + `/health/ready`, request ids                     |

## Sprint 1 — M-Pesa module + catalog model

| ID    | Story                                         | Status | Evidence / remaining                                                                 |
| ----- | --------------------------------------------- | ------ | ------------------------------------------------------------------------------------ |
| PAY-1 | Kipkiren/Daraja as a swappable payment module | ✅     | `DarajaProvider` implements `PaymentProvider` port; registered in `container.ts`     |
| PAY-2 | STK-push initiation from cart → checkout      | ✅     | `DarajaClient.stkPush`, wired through `CheckoutService` + `/v1/checkout`; tested e2e |
| CAT-1 | Product/variant/price model + inventory       | ✅     | `packages/catalog`; 17 tests                                                         |

## Sprint 2 — Payment state machine + admin

| ID    | Story                                        | Status | Evidence / remaining                                                                                             |
| ----- | -------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------- |
| PAY-3 | Callback handling + order state machine      | ✅     | `state-machine.ts`, `handleCallback`; no-orphan guarantee tested                                                 |
| PAY-4 | STK retry + timeout + idempotency            | ✅     | `retry.ts` (transient-only backoff), `idempotency.ts`, `retryStk`; tested                                        |
| PAY-7 | Webhook signature verify + replay protection | ✅     | path-token + HMAC verify, `replay-guard.ts`; forged/replayed rejected in tests                                   |
| CAT-2 | Admin usable by a non-engineer               | 🟡     | Full admin API (create product, adjust stock) + seed flow; **the moderated usability test itself needs a human** |

## Sprint 3 — Reference storefront + cart

| ID    | Story                                                       | Status | Evidence / remaining                                                  |
| ----- | ----------------------------------------------------------- | ------ | --------------------------------------------------------------------- |
| STF-1 | Next.js reference theme on the SDK                          | ✅     | `apps/storefront` (catalog, product, cart) consuming `@dukastack/sdk` |
| STF-2 | Cart + on-site checkout (no redirect)                       | ✅     | `CartView` + `CheckoutClient`, inline STK flow                        |
| CAT-3 | Orders view with accurate status; stock decrements on order | ✅     | `/v1/orders`, status derived from payment; commit-on-paid tested      |

## Sprint 4 — On-site checkout e2e + refunds + card fallback

| ID    | Story                                      | Status | Evidence / remaining                                                                                                                |
| ----- | ------------------------------------------ | ------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| STF-3 | M-Pesa STK wired into storefront e2e       | ✅     | checkout → callback → paid proven in API e2e; storefront calls the same path                                                        |
| STF-4 | Core Web Vitals floor on mid-range Android | 🟡     | Built for it (RSC, font-swap, lazy images, no-CLS skeletons, small bundle); **measuring on the test device needs the deployed app** |
| PAY-5 | Partial refund over M-Pesa                 | ✅     | B2C refund + async confirm; over-refund rejected; tested                                                                            |
| PAY-6 | Paystack card fallback                     | ✅     | `PaystackProvider` (initialize + HMAC-verified webhook + refund); tested                                                            |
| STF-5 | Empty / error / loading states             | ✅     | loading skeleton, empty/error/404, checkout failure + retry states                                                                  |

## Sprint 5 — Comms + reconciliation

| ID    | Story                                   | Status | Evidence / remaining                                                                                           |
| ----- | --------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------- |
| REC-1 | Automated reconciliation tied to orders | ✅     | `reconcile()` with 4 discrepancy classes; balances in Done test                                                |
| MSG-1 | Order confirmation over SMS/WhatsApp    | ✅     | `CommsService.sendOrderConfirmation`, fired on paid; exactly-once                                              |
| MSG-2 | Abandoned-cart recovery (one message)   | ✅     | `sendAbandonedCartRecovery` with send-once guard; **the scheduler trigger + a live Todoku key are ops config** |
| REC-2 | Basic financial visibility              | ✅     | `summarize()` (gross/pending/refunded/fees/payout)                                                             |
| MSG-3 | Delivery/status hook (Itafika scaffold) | ✅     | `sendDeliveryUpdate` hook                                                                                      |

## Sprint 6 — API + SDK + metering + quality floor

| ID    | Story                                             | Status | Evidence / remaining                                                                            |
| ----- | ------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------- |
| API-1 | Public REST API documented                        | ✅     | `docs/API.md`; Fastify routes with validation                                                   |
| API-2 | Typed JS SDK                                      | ✅     | `packages/sdk`; 6 tests; storefront builds on it                                                |
| REC-3 | Take-rate metering at 0%                          | ✅     | `meterTakeRate`, recorded on every settlement at `DUKASTACK_TAKE_RATE_BPS=0`                    |
| CAT-4 | Oversell prevention                               | ✅     | atomic reservation; checkout returns 409 on shortfall (tested)                                  |
| REG-2 | Quality floor (focus, reduced motion, responsive) | ✅     | storefront a11y: focus-visible, `prefers-reduced-motion`, skip link, live regions, 48px targets |

## Sprint 7 — Docs, agentic catalog, regulatory & security

| ID    | Story                                        | Status | Evidence / remaining                                                      |
| ----- | -------------------------------------------- | ------ | ------------------------------------------------------------------------- |
| REG-1 | CBK/NPS + DPA 2019/ODPC posture documented   | 🟡     | `docs/COMPLIANCE.md`; **legal sign-off + ODPC registration remain**       |
| API-3 | Docs good enough for an outside dev unaided  | ✅     | `docs/API.md` + SDK; storefront is the proof-build using only public APIs |
| REG-3 | Security pass (secrets, PII, webhook auth)   | ✅     | `docs/SECURITY.md` checklist implemented; **external pentest pre-GA**     |
| API-4 | Catalog architected for the agentic endpoint | ✅     | versioned machine-readable feed `/v1/feed/...`                            |

## Sprint 8 — Pilot onboarding → the Done test

| ID    | Story                                      | Status | Evidence / remaining                                                                                                                                           |
| ----- | ------------------------------------------ | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PIL-1 | Onboard 2–3 KMV design-partner merchants   | 🟡     | `scripts/seed.mjs` automates catalog onboarding; **the live merchants + prod Daraja creds are external**                                                       |
| PIL-2 | Runbooks (support, refund, reconciliation) | ✅     | `docs/RUNBOOKS.md` — executable by a non-author                                                                                                                |
| PIL-3 | The Done test — unattended, repeatable     | 🟡     | **codified & green**: `apps/api/test/done-test.test.ts` runs 3 consecutive orders + reconciles; **the real-money live run needs prod creds + a real customer** |
| PIL-4 | Pilot feedback loop + triage               | ⛔     | Process/people — request-id tracing + structured logs are in place to support it                                                                               |

---

## The only work that is _not_ in code

Exactly the external actors the brief carved out:

1. **Daraja production credentials** (consumer key/secret, passkey, B2C security
   credential, go-live approval) — sandbox-wired today; drop in prod values.
2. **A live merchant and a paying customer** for the real-money Done-test run.
3. **Legal sign-off** on the compliance note + **ODPC registration**.
4. **A deployed environment** to measure CWV on-device and run an external pentest.

Everything else in S0–S8 is implemented, typed, and tested.
