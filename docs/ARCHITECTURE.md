# Architecture

## Principles

1. **Ports & adapters (hexagonal).** Domain packages depend on interfaces, never
   on frameworks or infrastructure. `PaymentProvider`, `PaymentRepository`,
   `HttpClient`, `MessageSender`, `IdempotencyStore`, `ReplayGuard`, catalog
   repositories — all are ports. Concrete adapters (Daraja, Paystack, Postgres,
   Todoku, Fastify) are chosen once, in the API's composition root
   ([`apps/api/src/container.ts`](../apps/api/src/container.ts)).
2. **Errors are values.** Expected failures return `Result<T, DomainError>`;
   throwing is reserved for programmer error. Every error carries a stable
   machine-readable `code` mapped to HTTP at the edge.
3. **Money is never a float.** `Money` holds a `bigint` of minor units. No
   overflow ceiling, no float drift, currency-checked arithmetic.
4. **Time and randomness are injected.** Domain code takes a `Clock`; state
   machines, retries and abandoned-cart windows are deterministically testable.

## Package dependency graph (acyclic)

```
core  ←  catalog
core  ←  payments  ←  reconciliation
core  ←  comms
core  ←  sdk (types only)
        catalog, payments, reconciliation, comms  ←  apps/api  →  sdk contract
```

`core` has zero runtime dependencies. `payments`, `catalog`, `reconciliation`
and `comms` depend only on `core` (and `reconciliation` on `payments` types).
The Fastify app is the only place with framework/infra dependencies.

## Why "Medusa-v2-compatible by contract" rather than forked

The strategy names Medusa v2 as the substrate. We implement the commerce domain
as **framework-independent packages** with a `PaymentProvider` port shaped to
Medusa v2's swappable payment-module contract. This is a deliberate, stronger
version of "build on Medusa": the differentiated logic (the M-Pesa rail, the
state machine, reconciliation, metering) lives in testable domain code that the
Medusa runtime consumes via a thin adapter — so a Medusa upgrade can never break
the payment core, and the same core can back the API directly. The engineering is
spent on the rails and the agentic surface, exactly where the differentiation is.

## Payment lifecycle (the load-bearing flow)

```
initiateCheckout
  ├─ idempotency.claim(key)          first writer wins; dupes return the same payment
  ├─ create Payment (pending)        persisted immediately — never an orphan
  ├─ reserve inventory (all-or-nothing, oversell-safe)
  └─ provider.initiate() w/ retry    transient-only backoff; STK push
        └─ markProcessing → providerRef bound

handleCallback (webhook)
  ├─ provider.verifyCallback()       Daraja: path-token; Paystack: HMAC-SHA512
  ├─ provider.parseCallback()        normalize to provider-agnostic event
  ├─ replayGuard.firstSight(dedupe)  exactly-once under at-least-once delivery
  ├─ find payment by providerRef
  ├─ if already resolved → no-op     idempotent settlement
  └─ success → markPaid  → listener: commit inventory · meter fee · send SMS
     failure → markFailed → listener: release inventory
```

The `PaymentStatus` state machine
([`state-machine.ts`](../packages/payments/src/state-machine.ts)) makes illegal
moves *unrepresentable*: `paid → pending`, re-failing a settled payment, or
refunding beyond the captured amount cannot happen. That is what turns
"double-charge / orphaned order" from a hoped-against bug into an impossibility.

## Data & persistence

In-memory adapters ship for dev/test and are **production-shaped**: they honour
the same atomic contracts the Postgres adapters implement (e.g. `tryReserve` is a
single conditional UPDATE: `SET reserved = reserved + n WHERE on_hand - reserved >= n`).
Swapping to Supabase/Postgres is a change to `container.ts` plus adapter classes —
no domain code changes. Region is pinned to **eu-west-1** (config + Reboot Pack).

## Scaling posture

- **bigint money** and prefixed k-sortable ids keep index locality as GMV grows.
- **Keyset pagination** on catalog (no `OFFSET` cliffs).
- **Idempotency + replay** stores map to `INSERT … ON CONFLICT` / `SET NX PX`.
- **Take-rate metered from day one at 0 bps** so turning pricing on is config only.
- **Stateless API** behind a rate limiter; horizontal scale is trivial.

## The agentic seam

The machine-readable product feed (`/v1/feed/:merchantId/products`,
[`feed.ts`](../apps/api/src/routes/feed.ts)) is the forward-compatible surface an
AI agent / ACP-equivalent endpoint reads to discover buyable items and the
affordance to transact. It's versioned (`dukastack.feed.v1`) and provider-neutral
so the M-Pesa-native agentic checkout can be layered on without a catalog change.
