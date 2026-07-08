# Dukastack

**The M-Pesa-native, composable commerce engine for the East African real economy.**

Dukastack is a payments-first commerce engine: a merchant's customer discovers a
product, checks out **on-site**, pays over **M-Pesa STK push without leaving the
store**, the money **reconciles**, and the merchant sees the order — repeatedly,
with no operator in the loop. This repo is the engine, its typed SDK, a reference
storefront, and the ops tooling around them.

> Positioning: a composable backend where payments, messaging, discovery and
> last-mile are first-class **native** modules — cheaper unit economics than
> aggregator-default tooling, and ownable rather than rented.

---

## What's here (monorepo)

```
packages/
  core            Shared primitives: Money (bigint minor units), Result, errors,
                  MSISDN normalization, crypto (HMAC/timing-safe), ids, clock, HTTP port.
  catalog         Products / variants / prices / inventory with oversell-safe reservations.
  payments        THE ENGINE. Payment state machine, provider port, M-Pesa/Daraja
                  provider (STK + B2C refunds), Paystack fallback, idempotency,
                  replay protection, retry-with-backoff.
  reconciliation  Settlement matching + discrepancy flags + take-rate metering.
  comms           Todoku messaging: order confirmation, abandoned-cart, delivery updates.
  postgres        Postgres/Supabase adapters for every repository & store port + migrations.
  sdk             Zero-dependency typed API client (browser + Node).
apps/
  api             Fastify REST API — catalog, checkout, orders, refunds, webhooks,
                  agentic feed. Auth, rate-limiting, validation, structured errors.
  storefront      Next.js reference theme — mobile-first, on-site M-Pesa checkout.
scripts/          reboot-pack (versioned deploy manifest), seed (pilot onboarding),
docs/             Architecture, Security, Compliance (CBK/NPS + DPA), API, Runbooks.
```

Architecture is **ports & adapters**: domain packages have zero framework
dependencies and depend only on interfaces, so the same code runs against
in-memory stores (tests/dev) and Postgres/Supabase adapters (prod), and payment
rails are genuinely swappable modules. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Quickstart

Requires **Node 22+**.

```bash
npm install                 # workspaces install
npm run typecheck           # strict tsc --build across all packages
npm test                    # full test suite (Vitest)
```

> **Sandbox note:** if `npm install` fails on esbuild's native postinstall,
> use `npm install --ignore-scripts` (esbuild's prebuilt binary still works).

Run the API:

```bash
cp .env.example .env        # fill in secrets (M-Pesa, API keys)
npm run api:dev             # http://localhost:8080  (GET /health)
```

**Persistence** is a single switch: set `DATABASE_URL` and the engine uses
Postgres/Supabase (run `npm run migrate -w @dukastack/postgres` first); leave it
unset and it runs in-memory (the default for tests and local dev). Deploying to
Supabase + Railway is covered in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

Seed a pilot merchant and run the storefront:

```bash
DUKASTACK_API_KEY=dk_... MERCHANT_ID=mch_njeri node scripts/seed.mjs
cd apps/storefront && cp .env.example .env.local && npm run dev   # http://localhost:3000
```

---

## The Done test

The MVP's single acceptance test — _"a real order is paid on M-Pesa without
leaving the store, the money reconciles, and the merchant sees it, repeatedly,
with no staff intervention"_ — is **codified and automated** in
[`apps/api/test/done-test.test.ts`](apps/api/test/done-test.test.ts): it runs the
full flow 3× consecutively through the real HTTP surface and reconciles the books.

```bash
npm test -- apps/api/test/done-test.test.ts
```

Everything that can be proven in code is green. The only remaining inputs are
**Daraja production credentials, a live merchant, and a paying customer** — see
[docs/STORY_COVERAGE.md](docs/STORY_COVERAGE.md) for the story-by-story status.

---

## Status

Sprints **S0–S8** implemented to the code-complete boundary. 139 tests, strict
TypeScript throughout. Persistence verified against a live Supabase (eu-west-1):
migrations applied, adapters + atomic oversell guard exercised end-to-end, and the
API boots with `/health/ready` reporting `persistence: postgres`. See
[docs/STORY_COVERAGE.md](docs/STORY_COVERAGE.md) and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
