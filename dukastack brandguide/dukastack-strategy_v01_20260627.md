# Dukastack — Strategy Pack

**Domains:** dukastack.com · dukastack.co.ke
**Prepared for:** Kirimon Market Ventures (KMV)
**Date:** 27 June 2026
**Scope:** Positioning · Persona · Product · Definition of Done · MVP · Monetization · Go-to-Market
**Research basis:** State-of-the-art scan (June 2026) — composable/MACH commerce, open-source engine landscape, agentic commerce, Kenyan commerce & payments context.

---

## 1. The thesis (why Dukastack, why now)

Three facts collide in mid-2026, and the space between them is where Dukastack lives.

**One — composable commerce is no longer the frontier; it's the baseline.** The MACH pattern (Microservices, API-first, Cloud-native, Headless) has crossed into the mainstream: the MACH Alliance's 2025 reporting puts the average enterprise stack at roughly 61% MACH/composable by the start of 2026, with the overwhelming majority of large retailers having implemented at least one composable component. The composable-infrastructure market is tracking toward ~$28B by 2031 at a >20% CAGR (Swell, commercetools). The architectural argument — best-of-breed, swappable components over a monolith — is settled. Building a *monolithic* commerce platform in 2026 would be building yesterday's product.

**Two — agentic commerce is the next disruptive surface, and it is being built on rails that don't reach the East African merchant.** Since September 2025, Stripe and OpenAI's Agentic Commerce Protocol (ACP) has powered Instant Checkout in ChatGPT; Microsoft Copilot Checkout followed; Stripe shipped a Machine Payments Protocol and an Agentic Commerce Suite. Morgan Stanley/Forrester-class estimates put AI agents at 10–20% of e-commerce within this cycle. But here is the load-bearing detail: **ACP runs on Stripe, and Stripe does not officially support Kenyan businesses for payment acceptance in 2026.** The agentic wave is real, and it is structurally bypassing the M-Pesa economy.

**Three — Kenyan commerce runs on M-Pesa and social, and the available tooling fits it badly.** The dominant transaction pattern is discovery on Instagram/Facebook/WhatsApp, negotiation in chat, settlement on M-Pesa — Jumia-style marketplaces command only a fraction of digital retail. Yet the global open-source engines (Medusa, Saleor, Vendure) ship with Stripe/Adyen modules and *no* native M-Pesa. WooCommerce is "free" to download but needs real hosting plus a developer to wire Daraja or an aggregator — the true setup cost runs into six figures (KES) before maintenance. Bumpa, which entered Kenya in June 2026 as the Nigerian "King of Social Commerce," is a closed SaaS business-management dashboard for micro and social-commerce merchants — useful, but a rented dashboard, not an ownable engine, and not infrastructure others can build on.

**The gap:** nobody is offering a *composable, M-Pesa-native, agentic-ready commerce engine* that growing East African merchants — and the agencies and developers who serve them — can build real, ownable storefronts and apps on. The global engines have the architecture but not the rails. The local SaaS tools have the rails but not the architecture or the ownership. Dukastack is the engine that has both.

> **Positioning, one line:** Dukastack is the M-Pesa-native commerce engine for the East African real economy — a composable backend where payments, identity, messaging, discovery and last-mile are first-class native modules, licensed as APIs and delivered as productized storefront and app builds.

This is a deliberate "build where others have not" play, consistent with the KMV portfolio thesis: take a settled global architecture (composable commerce) and make it native to the rails East Africa actually runs on.

---

## 2. State of the art (the evidence behind the recommendation)

**Composable / MACH.** Monoliths (Magento, SAP Commerce, Salesforce Commerce Cloud) lock the whole stack — frontend, logic, data, payments — into one upgrade cycle. Composable assembles best-of-breed services behind stable APIs, so payments can be swapped without touching the catalog, and a storefront can be rebuilt without re-platforming. The trade-off is orchestration complexity: composable rewards teams with engineering capacity. KMV has that capacity (Node 22 / TypeScript / Fastify, Supabase, six documented shared rails), which makes the composable path an advantage rather than a tax.

**The engine landscape (what to build on, not from).**

| Engine | Stack | API | License & ops | Best fit |
|---|---|---|---|---|
| **Medusa v2** | Node.js / TypeScript | REST + JS SDK | MIT; light (Node + Postgres) | JS/TS-native teams, custom checkout & marketplace flows, swappable payment modules |
| **Saleor** | Python / Django | GraphQL-first | Open core; heavier (Python, Redis, Celery) | Enterprise, multi-channel retail, marketing-heavy promotions |
| **Vendure** | TypeScript / NestJS | GraphQL-first | MIT core + commercial platform | TS purists, B2B/multi-vendor with strict typing |

**Recommendation — build Dukastack's engine on Medusa v2 as the substrate.** Rationale: (a) it is Node/TypeScript, matching the existing KMV stack exactly — no new runtime, no new hiring profile; (b) Medusa v2's module system makes payment, fulfillment and tax *swappable first-class modules*, which is precisely how Kipkiren Pay, LipaStack and direct Daraja should plug in; (c) REST + a typed JS SDK makes storefront and app builds fast for the services arm; (d) MIT-licensed and self-hostable on the existing Supabase (eu-west-1) + AWS footprint — no SaaS rug-pull risk. That last point is not theoretical: the open-source community's hard lesson in this category has been hosted vendors pivoting pricing toward enterprise and stranding small merchants. Owning the substrate is the moat. Saleor and Vendure were considered and are credible; they lose on stack-fit and operational weight for this team. **Do not build the commerce primitives from scratch — compose them, and spend the engineering on the rails and the agentic surface, which is where the differentiation actually is.**

**Agentic commerce.** The strategic implication is not "add a chatbot." It is that product catalogs are becoming machine-readable surfaces that agents transact against, and the protocols (ACP, MPP, MCP transport) assume Stripe-class rails. Because those rails don't serve Kenyan merchants, there is a clean, defensible position: **the M-Pesa-native agentic checkout** — an ACP-equivalent endpoint where an agent can complete a purchase that settles over M-Pesa. This is a genuinely novel surface in this market and a credible 18-month differentiator, not a day-one feature.

**Kenyan payments reality (the economics that matter).** Direct Daraja (Lipa na M-Pesa) sits at roughly 1.0–1.5% per transaction. Aggregators — Pesapal (~3.5%), IntaSend (~3% M-Pesa / 3.8% cards), Flutterwave, DPO — layer 2.5–3.5% on top in exchange for convenience and card acceptance. This spread is a product decision: Dukastack routing M-Pesa natively through Kipkiren Pay / direct Daraja, with an aggregator/Paystack fallback for cards, gives merchants better unit economics than the aggregator-default tooling *and* creates Dukastack's own transaction-take-rate line. Note also that IntaSend-style disbursement/split APIs are what marketplaces need — relevant once Dukastack supports multi-vendor.

**Competitive read.**
- *Bumpa* — closest in audience (Kenyan MSMEs, M-Pesa, social). Differs in kind: closed SaaS dashboard for micro/social sellers, not an ownable, composable engine, and not infrastructure for builders. Dukastack does not win the WhatsApp-vendor; it wins the *graduating* merchant and the agency.
- *Shopify (via Pesapal/IntaSend M-Pesa)* — strong product, but a foreign-priced, foreign-hosted SaaS with M-Pesa bolted on through an aggregator; weak on local ownership and unit economics.
- *WooCommerce* — ubiquitous and ownable, but a WordPress-centric, plugin-wired build with no native M-Pesa and real developer cost. Dukastack is the API-native, M-Pesa-native answer to the same "I want to own my store" instinct.
- *Global engines (Medusa/Saleor/Vendure)* — the substrate, not the competitor. Dukastack's value is the rails, the localization, and the delivered builds on top.

---

## 3. Persona

### Primary — Njeri, the graduating merchant
Runs a growing apparel/home/beauty brand in Nairobi, ~KES 0.8–6M/year. Started on Instagram and WhatsApp, takes payment by M-Pesa Till, tracks orders in a notebook and DMs. She has outgrown the chaos — abandoned carts she can't see, stock she can't trust, no real checkout — but Shopify feels foreign and expensive, WooCommerce needs a developer she can't manage, and Bumpa feels like renting someone else's dashboard. **She wants a real, branded, ownable store where M-Pesa just works, customers check out without leaving, and she can see her orders and stock in one place.** She measures success in fewer lost sales and time back. She does not want to think about hosting, APIs, or "headless."

### Secondary — Brian, the agency / developer partner
Freelance dev or small Nairobi digital studio building stores for SME clients. Today every project means re-plumbing Daraja or an aggregator, fighting WordPress, and quoting weeks of integration. **He wants a commerce backend with M-Pesa, identity, messaging and delivery already solved, a clean API and SDK, and the freedom to design any storefront on top** — so he can ship client stores in days, white-label them, and stop maintaining payment plumbing. He is also a distribution channel: every agency on Dukastack multiplies merchant reach.

*(A third, later persona — the multi-vendor marketplace operator — emerges once split-payments and vendor onboarding land. Not an MVP target.)*

---

## 4. Product description

Dukastack is a **composable commerce engine delivered two ways**: as licensable APIs/SDK (platform) and as productized storefront-and-app builds on top of that engine (services). The engine is the moat; services prove it and fund the early runway.

**The commerce core** (built on Medusa v2 substrate): catalog & products, variants & inventory, cart, checkout, orders, customers, pricing/promotions, multi-currency and regions, admin dashboard, REST API + typed JS SDK.

**The native rails** — what makes Dukastack East African rather than a translated foreign engine. These plug in as first-class modules, drawing on KMV's shared infrastructure:
- **Payments — M-Pesa native.** Direct Daraja / Kipkiren Pay as the default rail (best unit economics), LipaStack and Paystack as card/fallback options. STK-push checkout that never leaves the store; retries and partial-refund edge cases handled. *No aggregator markup as the default path.*
- **Identity (Identiti).** Customer accounts, KYC where needed, merchant verification.
- **Messaging (Todoku).** Order confirmations, abandoned-cart recovery, delivery updates over SMS/WhatsApp — conversational commerce as a native capability, not a bolt-on.
- **Discovery (Hakken).** Geo-indexed product/merchant discovery for storefronts and future marketplace surfaces.
- **Last-mile (Itafika).** Delivery and fulfillment hooks for the realities of Nairobi logistics.
- **Agentic surface (roadmap).** An M-Pesa-native, ACP-equivalent checkout endpoint so AI agents can transact against Dukastack catalogs — the forward differentiator.

**The delivery layer:** reference storefront themes (Next.js), a merchant admin, and the productized-build service that turns the engine into a live, branded store or app for a client.

**What Dukastack is not:** not another social-commerce dashboard, not a WordPress plugin, not a closed SaaS the merchant can never leave. It is ownable commerce infrastructure with the local rails solved.

---

## 5. Definition of Done

Dukastack's MVP is **Done** when all of the following are true. (DoD is the shippability contract, not a wish list — anything not listed is explicitly post-MVP.)

**Product / functional**
- A merchant can create a catalog (products, variants, prices, stock) via admin without engineering help.
- A customer can browse a branded storefront and complete a checkout that settles over M-Pesa via STK push, on-site, with confirmation.
- Failed/retried STK pushes and partial refunds are handled gracefully (no orphaned orders).
- Orders, inventory and customers are visible and accurate in one admin view; stock decrements correctly on order.
- Order confirmation + at least one abandoned-cart recovery message fire automatically over SMS/WhatsApp.
- Card fallback (Paystack or aggregator) works for at least one non-M-Pesa path.

**Engineering / non-functional**
- Engine self-hosted on KMV infrastructure (Supabase eu-west-1 + AWS), reproducible from a versioned Reboot Pack.
- Public REST API + typed JS SDK documented well enough for Brian (secondary persona) to build a storefront without hand-holding.
- M-Pesa reconciliation is automated and auditable; a finance person can tie settlement to orders.
- Storefront meets a performance/Core-Web-Vitals floor on a mid-range Android over Kenyan mobile networks (the real device/network reality, not desktop fiber).
- Quality floor: responsive to mobile, visible keyboard focus, graceful empty/error states, reduced-motion respected.
- Regulatory posture documented: CBK/NPS alignment for the payment path, DPA 2019 / ODPC handling for customer data.

**Commercial**
- At least **two live pilot merchants** transacting real M-Pesa volume (KMV-portfolio merchants count and are encouraged as design partners).
- A monetization mechanism is live and instrumented: at minimum the transaction take-rate is metered, even if introductory pricing is zero.
- Reconciliation, support and refund workflows exist as runbooks, not heroics.

**The single Done test:** a real Nairobi merchant who is *not* an engineer takes a real customer order, the customer pays on M-Pesa without leaving the store, the money reconciles, and the merchant sees it — repeatedly, without Dukastack staff intervening in the transaction.

---

## 6. MVP description

**MVP objective:** prove the engine end-to-end on real M-Pesa volume with non-technical merchants, and produce two reference cases. Scope is ruthlessly narrow.

**In scope (the thin slice):**
- Medusa v2 engine, self-hosted, with the **Kipkiren Pay / direct-Daraja M-Pesa module** as the default checkout rail.
- One opinionated, fast, mobile-first **reference storefront theme** (Next.js) that a merchant's catalog drops into — no per-merchant bespoke design yet.
- Merchant **admin** for catalog, inventory, orders.
- **Todoku** order-confirmation + one abandoned-cart message.
- One **card fallback** (Paystack).
- Automated **M-Pesa reconciliation** + basic financial visibility.
- **2–3 design-partner merchants**, ideally seeded from the KMV portfolio (e.g. a kaLunch / Lunch Drop merchant, a Sherehe-adjacent vendor, a Sabaki Hortifresh buyer-facing store) so the engine is dogfooded internally before it's sold externally.

**Explicitly out of scope (post-MVP):**
- Self-serve sign-up / open API tier (services-led onboarding only at first).
- Bespoke per-merchant theming at scale (productized service comes after the engine is hard).
- Multi-vendor / marketplace splits and disbursements.
- The agentic-checkout endpoint (roadmap, not MVP — but architect the catalog so it's not blocked later).
- White-label agency program.
- Identiti KYC beyond basic accounts; Hakken discovery; full Itafika logistics — hook the interfaces, defer the depth.

**Why this slice:** it is the smallest thing that tests the only assumptions that can kill the company — *can a non-technical merchant run real M-Pesa commerce on this, and does the native-rail economic story hold up under real volume?* Everything else is sequencing.

**Build posture:** sprint-based, versioned Reboot Packs, Supabase eu-west-1, regulatory discipline (CBK/NPS, DPA 2019) treated as a differentiator from day one rather than a later clean-up.

---

## 7. Monetization

Four streams, deliberately sequenced so the compounding one (transaction take-rate) is instrumented from the start even while it's free.

1. **Platform / engine licensing (recurring).** Tiered subscription for the hosted engine + API/SDK access. Indicative shape (to be priced against willingness-to-pay, not cost): a **Starter** tier for a single growing merchant (low monthly KES, generous transaction cap), a **Growth** tier (higher limits, more rails, priority support), and an **Engine/Agency** tier (API access, multiple stores, white-label rights). Anchor the value against the *true* cost of WooCommerce + developer + aggregator, where Dukastack is cheaper *and* ownable.

2. **Productized services (project + retainer).** "Store-in-a-fortnight" and app builds on the engine — fixed-scope storefront launches and ongoing care retainers. This funds early runway, proves the engine, and generates the reference cases. Margin discipline matters: productize tightly so services don't become a bespoke-agency time sink.

3. **Transaction take-rate (recurring, compounding).** A thin basis-point fee on M-Pesa-native checkout settled through Kipkiren Pay / LipaStack. Because the native rail undercuts aggregator pricing (≈1–1.5% Daraja vs ≈3.5% aggregator), Dukastack can take a margin *and still leave the merchant better off than their status-quo aggregator*. This is the line that scales with GMV rather than headcount — the reason the platform tier matters more than services long-term. Meter it from MVP even at an introductory zero rate.

4. **Module & marketplace add-ons (later).** Premium modules (advanced discovery via Hakken, logistics via Itafika, multi-vendor splits, the agentic-checkout surface) sold as upgrades, and eventually a marketplace of third-party/agency-built extensions.

**The economic logic:** services and platform fees pay the bills early; the transaction take-rate is the asset that compounds. Pricing should always be legible to Njeri ("cheaper and you own it") and to Brian ("the plumbing is solved").

---

## 8. Go-to-market

A wedge-and-widen motion. Lead with the two things the research says are uncontested: **M-Pesa-native economics** and **ownership**.

**Phase 0 — Dogfood (now → MVP).** Stand up 2–3 design-partner merchants from inside the KMV portfolio. This is a structural advantage few competitors have: KMV already operates consumer products (kaLunch / Lunch Drop, Sherehe, Sabaki Hortifresh, NightPulse) that need a commerce layer. Dukastack becomes that layer, on real M-Pesa volume, before a single external sale — de-risking the engine and seeding reference cases. *Internal-first, exactly as the KMV talent-factory and rails playbook already work.*

**Phase 1 — Services-led, merchant wedge (MVP → ~6 months).** Sell "store-in-a-fortnight" to graduating Nairobi merchants (Njeri) — apparel, home, beauty, specialty food. Hand-onboard; the engine is underneath, the deliverable is a live branded store that owns its checkout. Win on: M-Pesa just works on-site, better fees than their aggregator, and they own it. Source through the social-commerce channels merchants already live in (Instagram/WhatsApp communities) and through founder networks. Target a tight reference set of 15–30 paying merchants with public, quotable results (recovered carts, conversion, fee savings).

**Phase 2 — Platform + agency channel (~6–12 months).** Open a self-serve/lighter-touch tier and launch the **agency/developer (Brian) program**: API, SDK, white-label rights, revenue share. Agencies become a distribution multiplier — each one carries Dukastack to a portfolio of merchants Dukastack never has to sell to directly. This is the inflection from linear (services) to leveraged (platform) growth.

**Phase 3 — Differentiated surfaces (12 months+).** Ship the **M-Pesa-native agentic checkout** and marketplace/multi-vendor modules. Position Dukastack as the only commerce engine that lets East African merchants be *bought from by AI agents* and settle on M-Pesa — a story no incumbent can tell while Stripe-class rails exclude Kenyan acceptance. Consider EAC expansion (Tanzania, Uganda, Rwanda) where mobile-money-native, ownable commerce infrastructure is equally absent.

**Messaging spine (consistent across phases):**
- To Njeri: *"Your own store. M-Pesa just works. You keep more of every sale."*
- To Brian: *"The commerce backend with M-Pesa, identity, messaging and delivery already solved. Ship client stores in days."*
- To the market: *"Composable, M-Pesa-native commerce infrastructure for the East African real economy."*

**What to avoid:** competing with Bumpa for the WhatsApp micro-seller (wrong customer, race to the bottom), and letting the services arm sprawl into bespoke agency work that doesn't harden the engine.

---

## 9. Decisions to lock

1. **Engine substrate:** adopt **Medusa v2**; build the M-Pesa module first. (Reconsider only if a hard requirement forces GraphQL-first or Python — unlikely given the stack.)
2. **Default payment rail:** direct Daraja / Kipkiren Pay as default; Paystack/aggregator as card fallback. This *is* the unit-economics pitch — protect it.
3. **First customers:** KMV-internal merchants as Phase 0 design partners. Confirm which 2–3.
4. **Business model emphasis confirmed:** platform + productized services from day one; transaction take-rate metered from MVP even at zero.
5. **Roadmap commitment:** architect the catalog now so the agentic-checkout surface is unblocked later, even though it's out of MVP scope.

---

*Prepared as a state-of-the-art-informed strategy pack. Figures attributed to MACH Alliance (2025 Enterprise Technology Report), commercetools, Swell, Stripe, Statista (via Pesapal), and Kenyan payments/market reporting current to June 2026. Vendor and market specifics shift quickly — treat quantitative claims as directional.*
