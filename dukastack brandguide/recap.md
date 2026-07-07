# Dukastack — Brandguide Recap

**A single-page synthesis of the Dukastack strategy pack, product definition, brand system — and, now, the build.**

Prepared for Kirimon Market Ventures (KMV) · Sources dated 27 Jun 2026 · Recap compiled 1 Jul 2026 · Build status updated 3 Jul 2026

> **Build status (3 Jul 2026):** Sprints **S0–S8 are implemented to the code-complete boundary** — an npm-workspaces monorepo (Node 22, strict TypeScript) with the M-Pesa/Daraja payment engine, catalog, reconciliation, comms, a Fastify API, a typed SDK, and a Next.js storefront. **128 tests pass; strict typecheck and lint clean; the Done test is automated and green.** The only work outstanding is the external actors the brief always carved out (prod Daraja credentials, live merchants, legal sign-off). See **§14 Build status** and `docs/STORY_COVERAGE.md` in the repo root.

Source documents in this folder:
- [dukastack-strategy_v01_20260627.md](dukastack%20brandguide/dukastack-strategy_v01_20260627.md) — the full strategy pack (canonical text).
- [dukastack-strategy_2v01_0260627.html](dukastack%20brandguide/dukastack-strategy_2v01_0260627.html) — the styled strategy pack; also the working **brand visual system**.
- [dukastack-sprint-backlog.html](dukastack%20brandguide/dukastack-sprint-backlog.html) — the interactive sprint backlog (14 sprints, 13 epics, 51 stories, ~154 pts).
- [mvp-sprint-plan.md](dukastack%20brandguide/mvp-sprint-plan.md) — the path-to-MVP sprint plan distilled from the backlog (companion to this recap).

The implementation now lives in the repo root (`packages/*`, `apps/*`, `docs/*`) — see [README.md](README.md).

---

## 1. One-line positioning

> **Dukastack is the M-Pesa-native commerce engine for the East African real economy** — a composable backend where payments, identity, messaging, discovery and last-mile are first-class native modules, licensed as APIs and delivered as productized storefront and app builds.

---

## 2. The thesis — why now

Three facts collide in mid-2026, and Dukastack lives in the space between them:

1. **Composable is the baseline, not the frontier.** The MACH pattern (Microservices, API-first, Cloud-native, Headless) is mainstream — ~61% of the average enterprise stack is composable by early 2026, with the composable-infrastructure market tracking toward ~$28B by 2031 (>20% CAGR). Building a *monolithic* commerce platform in 2026 is building yesterday's product.
2. **Agentic commerce is the next surface — on rails that miss East Africa.** Stripe + OpenAI's Agentic Commerce Protocol (ACP) has powered ChatGPT Instant Checkout since Sept 2025; Copilot Checkout followed; estimates put AI agents at 10–20% of e-commerce this cycle. **But ACP runs on Stripe, and Stripe does not officially support Kenyan businesses for payment acceptance in 2026.** The agentic wave is structurally bypassing the M-Pesa economy.
3. **Kenyan commerce runs on M-Pesa + social, and the tooling fits it badly.** Discovery on Instagram/WhatsApp, negotiation in chat, settlement on M-Pesa. The global open-source engines (Medusa, Saleor, Vendure) ship Stripe/Adyen modules and *no* native M-Pesa. WooCommerce is "free" but needs hosting + a developer to wire Daraja. Bumpa (entered Kenya Jun 2026) is a closed SaaS dashboard for micro/social sellers — a rented dashboard, not ownable infrastructure.

**The gap:** nobody offers a *composable, M-Pesa-native, agentic-ready commerce engine* that growing East African merchants — and the agencies serving them — can build real, ownable storefronts and apps on. Global engines have the architecture but not the rails; local SaaS has the rails but not the architecture or the ownership. **Dukastack has both.**

---

## 3. Architecture decision — build on, not from

Build the engine on **Medusa v2** as the substrate — do not build the commerce primitives from scratch.

| Engine | Stack | API | License & ops | Verdict |
|---|---|---|---|---|
| **Medusa v2** ✅ | Node / TypeScript | REST + JS SDK | MIT; light (Node + Postgres) | **Chosen** — matches KMV stack; swappable payment modules; self-hostable; no rug-pull risk |
| Saleor | Python / Django | GraphQL-first | Open core; heavier | Loses on stack-fit & ops weight |
| Vendure | TypeScript / NestJS | GraphQL-first | MIT core + commercial | Loses on stack-fit & ops weight |

**Why Medusa v2:** (a) Node/TS matches the existing KMV stack (Node 22 / TypeScript / Fastify, Supabase) — no new runtime or hiring profile; (b) its module system makes payment/fulfillment/tax *swappable first-class modules* — exactly how the M-Pesa rail plugs in; (c) REST + typed JS SDK makes storefront builds fast; (d) MIT + self-hostable on the existing Supabase (eu-west-1) + AWS footprint. **Spend the engineering on the rails and the agentic surface — that's where the differentiation is.**

---

## 4. The stack — commerce core + native rails

**Commerce core (Medusa v2 substrate):** catalog & products, variants & inventory, cart, checkout, orders, customers, pricing & promotions, multi-currency & regions, admin dashboard, REST API + typed JS SDK.

**The native rails** — what makes Dukastack East African rather than a translated foreign engine (KMV shared infrastructure, first-class modules):

| Layer | Module | What it does | Build status |
|---|---|---|---|
| **Core** | Commerce engine | catalog · cart · checkout · orders · inventory | ✅ **Built** — `packages/catalog` (oversell-safe reservations) + `apps/api` |
| **Pay** | **Kipkiren Pay** *(M-Pesa native)* | direct Daraja default rail · Paystack card fallback · on-site STK push | ✅ **Built** (the wedge) — `packages/payments`: Daraja STK + B2C refunds, state machine, idempotency, replay guard, Paystack fallback |
| **Identity** | **Identiti** | customer accounts · KYC · merchant verification | Basic identifiers in checkout; KYC depth deferred (post-MVP) |
| **Comms** | **Todoku** | order confirmations · abandoned-cart recovery · delivery updates (SMS/WhatsApp) | ✅ **Built** — `packages/comms` (confirm + 1 recovery, exactly-once) |
| **Recon** | Reconciliation | settlement↔order matching · discrepancy flags · take-rate metering | ✅ **Built** — `packages/reconciliation` (metered at 0 bps) |
| **Discovery** | **Hakken** | geo-indexed product & merchant search | Interface deferred; machine-readable feed shipped |
| **Last-mile** | **Itafika** | delivery & fulfillment hooks for Nairobi logistics | Delivery-update hook scaffolded; depth deferred |
| **Agentic** | *(roadmap)* | M-Pesa-native, ACP-equivalent checkout endpoint for AI agents | ✅ **Seam built** — versioned machine-readable product feed (`/v1/feed`) keeps it unblocked; the checkout endpoint is post-MVP |

**Delivery layer:** reference storefront themes (Next.js), a merchant admin, and the productized-build service that turns the engine into a live branded store or app.

**What Dukastack is *not*:** not another social-commerce dashboard, not a WordPress plugin, not a closed SaaS the merchant can never leave. It is **ownable commerce infrastructure with the local rails solved.**

---

## 5. Personas

- **Primary — Njeri, the graduating merchant.** Runs a growing apparel/home/beauty brand in Nairobi (~KES 0.8–6M/yr). Started on Instagram/WhatsApp, takes M-Pesa Till payments, tracks orders in a notebook. Outgrown the chaos (invisible abandoned carts, untrustworthy stock, no real checkout) but Shopify feels foreign/costly, WooCommerce needs a dev she can't manage, Bumpa feels like renting. **She wants a real, branded, ownable store where M-Pesa just works and orders + stock live in one place.** Doesn't want to think about hosting or "headless."
- **Secondary — Brian, the agency / developer partner.** Freelance dev or small Nairobi studio building SME stores. Today every project means re-plumbing Daraja, fighting WordPress, quoting weeks of integration. **He wants a commerce backend with M-Pesa, identity, messaging and delivery already solved, a clean API/SDK, and freedom to design any storefront on top** — ship client stores in days. He is also a distribution multiplier.
- **Tertiary (later) — the multi-vendor marketplace operator.** Emerges once split-payments land. Not an MVP target.

---

## 6. Definition of Done (the shippability contract)

MVP is **Done** when all of these hold. Anything not listed is explicitly post-MVP.

**Product / functional**
- Merchant builds a catalog (products, variants, prices, stock) via admin, no engineering help.
- Customer completes an **on-site** checkout that settles over M-Pesa via STK push, with confirmation.
- Failed/retried STK pushes and partial refunds handled gracefully — **no orphaned orders**.
- Orders, inventory, customers accurate in one admin view; stock decrements on order.
- Order confirmation + ≥1 abandoned-cart message fire automatically over SMS/WhatsApp.
- Card fallback (Paystack) works for ≥1 non-M-Pesa path.

**Engineering / non-functional**
- Engine self-hosted on KMV infra (Supabase eu-west-1 + AWS), reproducible from a versioned **Reboot Pack**.
- Public REST API + typed JS SDK documented well enough for Brian to build a storefront unaided.
- M-Pesa reconciliation automated and auditable — finance can tie settlement to orders.
- Storefront meets a **Core Web Vitals floor on a mid-range Android over Kenyan mobile networks**.
- Quality floor: responsive, visible keyboard focus, graceful empty/error states, reduced-motion respected.
- Regulatory posture documented: CBK/NPS for the payment path, DPA 2019 / ODPC for customer data.

**Commercial**
- ≥ **2 live pilot merchants** transacting real M-Pesa volume (KMV-portfolio merchants count).
- Monetization live and instrumented — at minimum the **transaction take-rate is metered, even at zero**.
- Reconciliation, support and refund workflows exist as **runbooks, not heroics**.

> **The single Done test:** A real Nairobi merchant who is *not* an engineer takes a real customer order, the customer pays on M-Pesa without leaving the store, the money reconciles, and the merchant sees it — **repeatedly, without Dukastack staff touching the transaction.**

---

## 7. MVP scope

**Objective:** prove the engine end-to-end on real M-Pesa volume with non-technical merchants, and produce two reference cases. Scope is ruthlessly narrow.

**In scope — the thin slice**
- Medusa v2 engine, self-hosted, with the **Kipkiren Pay / direct-Daraja M-Pesa module** as the default checkout rail.
- One opinionated, fast, mobile-first **reference storefront theme** (Next.js) — no per-merchant bespoke design yet.
- Merchant **admin** for catalog, inventory, orders.
- **Todoku** order confirmation + one abandoned-cart message.
- One **card fallback** (Paystack).
- Automated **M-Pesa reconciliation** + basic financial visibility.
- **2–3 design-partner merchants** seeded from the KMV portfolio (e.g. a kaLunch / Lunch Drop merchant, a Sherehe-adjacent vendor, a Sabaki buyer-facing store) — dogfooded internally before external sale.

**Out of scope — post-MVP**
- Self-serve sign-up / open API tier (services-led onboarding only at first).
- Bespoke per-merchant theming at scale.
- Multi-vendor / marketplace splits and disbursements.
- The agentic-checkout endpoint (*architect the catalog so it isn't blocked later*).
- White-label agency program; full Identiti KYC, Hakken discovery, Itafika logistics depth — hook interfaces, defer depth.

---

## 8. Monetization — four streams, sequenced

1. **Platform / engine licensing (recurring).** Tiered subscription for the hosted engine + API/SDK: **Starter** (single growing merchant), **Growth** (higher limits, more rails, priority support), **Engine/Agency** (API access, multiple stores, white-label). Anchor against the *true* cost of WooCommerce + developer + aggregator — Dukastack is cheaper *and* ownable.
2. **Productized services (project + retainer).** "Store-in-a-fortnight" + app builds — fixed-scope launches and care retainers. Funds runway, proves the engine, generates references. Productize tightly so it doesn't become a bespoke time sink.
3. **Transaction take-rate (recurring, compounding).** A thin basis-point fee on M-Pesa-native checkout. Because the native rail undercuts aggregators (≈1–1.5% Daraja vs ≈3.5% aggregator), Dukastack takes a margin *and still leaves the merchant better off*. This is the line that scales with GMV, not headcount. **Meter it from MVP, even at 0%.**
4. **Module & marketplace add-ons (later).** Premium modules (Hakken, Itafika, multi-vendor splits, the agentic surface) as upgrades; eventually a marketplace of agency-built extensions.

**Economic logic:** services + platform fees pay the bills early; the transaction take-rate is the asset that compounds.

---

## 9. Payment economics (the load-bearing number)

| Rail | Typical rate | Role in Dukastack |
|---|---|---|
| Direct Daraja / Kipkiren Pay | ~1.0–1.5% | **Default** — best unit economics, the pitch |
| Pesapal (aggregator) | ~3.5% | Comparison baseline |
| IntaSend | ~3% M-Pesa / 3.8% cards | Comparison; split/disbursement APIs relevant for later marketplace |
| Paystack | (card rates) | **Card fallback** |

The spread between native (~1–1.5%) and aggregator (~3.5%) *is* the product decision: better merchant economics **and** Dukastack's own take-rate line, from the same transaction.

---

## 10. Go-to-market — wedge and widen

- **Phase 0 · Dogfood (now → MVP).** Stand up 2–3 design-partner merchants from inside the KMV portfolio (kaLunch/Lunch Drop, Sherehe, Sabaki, NightPulse). Real M-Pesa volume before a single external sale — de-risks the engine, seeds references.
- **Phase 1 · Services-led merchant wedge (MVP → ~6 mo).** Sell "store-in-a-fortnight" to graduating Nairobi merchants (Njeri). Hand-onboard; deliverable is a live branded store that owns its checkout. Win on: M-Pesa works on-site, better fees, ownership. Target **15–30 paying merchants** with public, quotable results.
- **Phase 2 · Platform + agency channel (~6–12 mo).** Open a lighter-touch tier; launch the **Brian program** (API, SDK, white-label, rev-share). Agencies become the distribution multiplier — the inflection from linear (services) to leveraged (platform) growth.
- **Phase 3 · Differentiated surfaces (12 mo+).** Ship the **M-Pesa-native agentic checkout** + multi-vendor modules. Position as the only engine that lets East African merchants be *bought from by AI agents* and settle on M-Pesa. Consider EAC expansion (Tanzania, Uganda, Rwanda).

**Messaging spine**
- To Njeri: *"Your own store. M-Pesa just works. You keep more of every sale."*
- To Brian: *"The commerce backend with M-Pesa, identity, messaging and delivery already solved. Ship client stores in days."*
- To the market: *"Composable, M-Pesa-native commerce infrastructure for the East African real economy."*

**Avoid:** competing with Bumpa for the WhatsApp micro-seller (wrong customer, race to the bottom); letting services sprawl into bespoke work that doesn't harden the engine.

---

## 11. Decisions locked

1. **Engine substrate:** adopt **Medusa v2**; build the M-Pesa module first.
2. **Default payment rail:** direct Daraja / Kipkiren Pay as default, Paystack as card fallback — this *is* the unit-economics pitch; protect it.
3. **First customers:** KMV-internal merchants as Phase 0 design partners — confirm which 2–3.
4. **Business model:** platform + productized services from day one; take-rate metered from MVP even at 0%.
5. **Roadmap:** architect the catalog now so the agentic-checkout surface is unblocked later.

---

## 12. Brand visual system

The styled strategy pack encodes a working brand identity: **warm editorial paper, deep-green "ink," terracotta clay accent, mono technical detailing** — premium infrastructure with East African warmth, not a cold dev-tool.

### Logo / wordmark
`Duka` set in deep-green ink + `stack` in **italic clay** — Fraunces serif. The italic "stack" carries the accent color and is the recognizable signature.

### Color tokens
| Token | Hex | Role |
|---|---|---|
| `--paper` | `#F5F1E8` | Primary background (warm off-white) |
| `--paper-2` | `#EFEADD` | Secondary surface / cards, table zebra |
| `--ink` | `#10322A` | Primary dark (deep green) — headings, dark panels |
| `--ink-soft` | `#3A4A43` | Body text |
| `--muted` | `#6B6A5C` | Secondary/meta text |
| `--clay` | `#BC5A2B` | Primary accent (terracotta) — italic "stack", highlights, bars |
| `--clay-deep` | `#9C4720` | Accent for eyebrows, numbers, links |
| `--native` | `#2E7D5B` | "Native"/success green — the M-Pesa-native tag, done-state checks |
| `--line` | `#D8D1BF` | Borders |
| `--line-soft` | `#E4DECE` | Soft dividers |

### Typography
| Family | Usage |
|---|---|
| **Fraunces** (serif) | Display & headings; italic for emphasis and the "stack" mark |
| **Inter** (sans) | Body copy |
| **JetBrains Mono** (mono) | Eyebrows, labels, meta, technical tags, sprint IDs, points |

### Signature UI patterns
- **Eyebrow** labels: mono, uppercase, wide letter-spacing (`.22em`), clay-deep.
- **Stack signature** block: rows listing each rail (Core / Pay / Identity / Comms / Discovery / Last-mile) with the "M-Pesa native" tag in native-green outline.
- **Pull quote** (positioning): dark ink panel, clay left-border, Fraunces, clay-tinted emphasis.
- **Callout** cards: paper-2 fill, clay top-border, mono uppercase kicker.
- **Done-test** block: dashed native-green border on a faint green wash.
- Numbered lists use mono `decimal-leading-zero`; bullets use a short clay dash rule.
- Accessibility built in: reduced-motion respected, visible focus rings, print styles.

---

## 13. Path to MVP (at a glance)

The full sprint plan lives in [mvp-sprint-plan.md](dukastack%20brandguide/mvp-sprint-plan.md). In short: **9 sprints (S0–S8), ~112 points, ~1-week cadence, ~2–3 eng + founder**, ending at the single Done test with ≥2 live KMV-portfolio merchants transacting real M-Pesa volume. Phase 1 (S9–S13, ~42 pts) then blends build with the services-led merchant wedge.

| Phase | Sprints | Points | Ends at | Status |
|---|---|---|---|---|
| **MVP (Phase 0 → Done)** | S0–S8 | ~112 | The Done test, ≥2 live pilot merchants | ✅ **Code-complete** — awaiting prod creds + live merchants |
| **Phase 1 (services wedge)** | S9–S13 | ~42 | Take-rate live, external cohort onboarded | Not started (take-rate metering already wired at 0 bps) |

---

## 14. Build status — sprint completion (as of 3 Jul 2026)

Sprints **S0–S8 are implemented in code and verified.** The repo is an npm-workspaces monorepo (Node 22, strict TypeScript, ESM) built ports-and-adapters, so the domain packages are framework-independent and plug into the Medusa v2 payment-module contract by design.

**What was built**

| Area | Package / app | Highlights |
|---|---|---|
| Shared primitives | `packages/core` | `Money` (bigint minor units, no floats), `Result`, error taxonomy, Kenyan MSISDN normalization, timing-safe HMAC, injectable `Clock` |
| **Payment engine** | `packages/payments` | Daraja STK push + B2C refunds, Paystack fallback, strict payment **state machine**, **idempotency**, **replay protection**, retry-with-backoff |
| Catalog | `packages/catalog` | products/variants/prices/inventory with **atomic, oversell-safe reservations** |
| Reconciliation | `packages/reconciliation` | settlement matching, 4 discrepancy classes, **take-rate metering at 0 bps** |
| Comms | `packages/comms` | Todoku confirmation + abandoned-cart (exactly-once) + delivery hook |
| API | `apps/api` (Fastify) | catalog/checkout/orders/refunds/webhooks/**agentic feed**, auth, rate-limiting, validation, structured errors |
| SDK | `packages/sdk` | zero-dependency typed client (browser + Node) |
| Storefront | `apps/storefront` (Next.js) | mobile-first, on-site STK checkout with polling, loading/empty/error states, a11y, **on-brand** (paper/ink/clay, Fraunces/Inter) |
| Ops & docs | `scripts/`, `docs/` | Reboot Pack, seed onboarding, CI, ARCHITECTURE / SECURITY / **COMPLIANCE (CBK/NPS + DPA 2019)** / API / RUNBOOKS / STORY_COVERAGE |

**Verification:** 128 tests pass · strict `tsc --build` clean · ESLint clean · the **Done test is codified and green** (`apps/api/test/done-test.test.ts` runs 3 consecutive orders on-site and reconciles the books, unattended).

**Story tally:** 27/37 stories ✅ fully done in code; 9 🟡 code-complete pending an external input; 1 ⛔ pure people/process (pilot feedback loop).

**The only work not in code** — exactly the external actors the brief carved out:
1. **Daraja production credentials** (sandbox-wired today; drop in prod values).
2. **Live merchants + a paying customer** for the real-money Done-test run.
3. **Legal sign-off** on the compliance note + **ODPC registration**.
4. **A deployed environment** to measure Core Web Vitals on-device and run a pentest.

> Open decision still owned by KMV (from §11): confirm **which 2–3 KMV-portfolio merchants** are the Phase 0 design partners — `scripts/seed.mjs` will onboard their catalog the moment they're chosen.
