# Deployment — Supabase + Railway

How to take Dukastack from the repo to a live staging environment. The engine
selects persistence automatically: **set `DATABASE_URL` → it uses Postgres;
leave it unset → in-memory** (the default used by tests and local dev).

## 0. Prerequisites

- A GitHub repo (CI runs on push).
- A Supabase project **in `eu-west-1`** (region is locked in config + Reboot Pack).
- A Railway project (hosts the Fastify API; gives you the public HTTPS callback URL).
- Daraja credentials — sandbox is enough to go end-to-end against real Safaricom.

## 1. Supabase (Postgres)

1. Create the project in **eu-west-1**. Copy the connection string
   (Project → Database → Connection string → URI). Use the **pooled** connection
   for the app.
2. Set it locally and run migrations:
   ```bash
   npm run build
   DATABASE_URL="postgresql://…supabase.co:6543/postgres?sslmode=require" \
     npm run migrate -w @dukastack/postgres
   ```
   This applies [`packages/postgres/migrations`](../packages/postgres/migrations)
   and records them in `_migrations` (idempotent — safe to re-run).
3. Verify the API picks it up:
   ```bash
   DATABASE_URL=… DUKASTACK_API_KEYS=dk_dev npm run api:dev
   curl localhost:8080/health/ready    # → "persistence": "postgres"
   ```

The adapter layer is `@dukastack/postgres` — it implements every repository/store
port (products, inventory with the atomic oversell guard, payments, idempotency,
replay, send-once) plus the API's order/fee tables. Swapping in-memory → Postgres
is the single `DATABASE_URL` switch; no domain code changes.

## 2. Railway (API)

1. New service → deploy from the GitHub repo.
2. **Build:** `npm ci && npm run build` · **Start:** `npm run start -w @dukastack/api`
3. Set variables (from `.env.example`) as Railway secrets — at minimum:
   `DATABASE_URL`, `DUKASTACK_API_KEYS`, `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`,
   `MPESA_PASSKEY`, `MPESA_SHORTCODE`, `MPESA_CALLBACK_TOKEN`, `SUPABASE_REGION=eu-west-1`,
   and `MIGRATE_ON_BOOT=true` (runs pending migrations on start) — or run migrations
   as a separate deploy step.
4. Railway gives the service a public HTTPS URL. Set **`MPESA_CALLBACK_URL`** to
   `https://<your-app>.up.railway.app/webhooks/mpesa/stk` — this is the URL Daraja
   calls back on. (The engine appends the secret `MPESA_CALLBACK_TOKEN` as a path
   segment automatically.)
5. Register that callback URL in the Daraja portal for your shortcode.

## 3. Storefront (Vercel or Railway)

The Next.js storefront is deployed **once per merchant**:

```
NEXT_PUBLIC_API_BASE=https://<your-app>.up.railway.app
NEXT_PUBLIC_MERCHANT_ID=mch_njeri
NEXT_PUBLIC_MERCHANT_NAME="Njeri Apparel"
```

Vercel is the natural home for Next.js; Railway also works (`npm run start -w @dukastack/storefront`).

## 4. Onboard a merchant + smoke test

```bash
DUKASTACK_API_BASE=https://<api> DUKASTACK_API_KEY=dk_… MERCHANT_ID=mch_njeri \
  node scripts/seed.mjs                # creates the demo catalog
```

Then run a real checkout from the storefront against **Daraja sandbox** — the STK
prompt hits the test number, the callback settles the order, the confirmation SMS
fires, and reconciliation balances. That is the Done test on live rails.

## 5. Local Daraja callbacks (before Railway)

Daraja must reach your callback URL. For local testing, tunnel it:

```bash
cloudflared tunnel --url http://localhost:8080     # or: ngrok http 8080
# set MPESA_CALLBACK_URL to the tunnel URL + /webhooks/mpesa/stk
```

## Local Postgres (optional, no Supabase needed for dev)

```bash
docker run -e POSTGRES_PASSWORD=dev -p 5432:5432 -d postgres:16
DATABASE_URL="postgres://postgres:dev@localhost:5432/postgres" \
  npm run migrate -w @dukastack/postgres
```

## What still needs a human

Unchanged from [STORY_COVERAGE.md](STORY_COVERAGE.md): **Daraja production
credentials**, a **live merchant + paying customer**, and **legal sign-off /
ODPC registration**. Everything infrastructural above is code + config.
