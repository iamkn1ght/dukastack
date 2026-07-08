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

## 2. Railway (both services)

The repo ships **two Dockerfiles** at the root — [`Dockerfile`](../Dockerfile) (API)
and [`Dockerfile.storefront`](../Dockerfile.storefront) (Next.js storefront). Both
services are added from the same repo (a shared/npm-workspaces monorepo), so each
one is told which Dockerfile to use with the `RAILWAY_DOCKERFILE_PATH` variable.
The build context is the repo root for both, so the storefront can compile against
the workspace's `@dukastack/sdk`.

> There is intentionally **no** `railway.json` — a single root config would be
> shared by both services and force them to the same build.

### 2a. API service (`@dukastack/api`)

1. On the api service, set variable **`RAILWAY_DOCKERFILE_PATH=Dockerfile`**
   (Railway also auto-detects the root `Dockerfile`, but set it explicitly).
2. **Variables** — add these (from `.env.example`):

   | Variable                                                         | Value                                             |
   | ---------------------------------------------------------------- | ------------------------------------------------- |
   | `DATABASE_URL`                                                   | your Supabase pooled connection string            |
   | `DUKASTACK_API_KEYS`                                             | one or more admin keys, comma-separated           |
   | `MPESA_ENVIRONMENT`                                              | `sandbox` (then `production`)                     |
   | `MPESA_CONSUMER_KEY` / `MPESA_CONSUMER_SECRET` / `MPESA_PASSKEY` | Daraja creds                                      |
   | `MPESA_SHORTCODE`                                                | your Lipa na M-Pesa shortcode/till                |
   | `MPESA_CALLBACK_TOKEN`                                           | a long random string (≥32 chars)                  |
   | `MPESA_CALLBACK_URL`                                             | `https://<app>.up.railway.app/webhooks/mpesa/stk` |
   | `SUPABASE_REGION`                                                | `eu-west-1`                                       |
   | `MIGRATE_ON_BOOT`                                                | `true` (applies pending migrations on start)      |
   | `NODE_ENV`                                                       | `production`                                      |

   You do **not** set `PORT` — Railway injects it and the app reads it automatically.

   > **Paste real values, not the `<placeholders>`.** Only `DATABASE_URL` and
   > `DUKASTACK_API_KEYS` are strictly required to boot. `MPESA_CALLBACK_URL` is
   > best left **unset** until you have both the domain and Daraja creds — it then
   > defaults harmlessly and won't block startup.

3. Under **Settings → Networking**, generate a domain. Deploy, then
   `GET https://<api>.up.railway.app/health/ready` should return `"persistence":"postgres"`.
4. Register the `MPESA_CALLBACK_URL` in the Daraja portal for your shortcode. (The
   engine appends the secret `MPESA_CALLBACK_TOKEN` as a path segment automatically,
   so the public URL Daraja calls is `…/webhooks/mpesa/stk/<token>`.)

### 2b. Storefront service (`@dukastack/storefront`)

Deploy this **after** the API has a domain (it's baked into the build).

1. On the storefront service, set variable **`RAILWAY_DOCKERFILE_PATH=Dockerfile.storefront`**.
2. **Variables** (these are inlined at build time, so set them before deploying):

   | Variable                    | Value                                                       |
   | --------------------------- | ----------------------------------------------------------- |
   | `NEXT_PUBLIC_API_BASE`      | your API's Railway URL, e.g. `https://<api>.up.railway.app` |
   | `NEXT_PUBLIC_MERCHANT_ID`   | the merchant this storefront serves, e.g. `mch_njeri`       |
   | `NEXT_PUBLIC_MERCHANT_NAME` | display name, e.g. `Njeri Apparel`                          |
   | `NODE_ENV`                  | `production`                                                |

3. Generate a domain (Settings → Networking) and deploy. Because `NEXT_PUBLIC_*`
   is compiled in, **changing the merchant later requires a redeploy**. One
   storefront service per merchant.

**Auto-deploy on push:** Railway's GitHub integration redeploys both services on
every push to `main`. The GitHub Actions **`deploy-staging`** job additionally
applies DB migrations to staging — enable it by setting repo **variable**
`STAGING_ENABLED=true` and repo **secret** `STAGING_DATABASE_URL`. Until then it's
skipped and CI stays green.

## 3. Onboard a merchant + smoke test

```bash
DUKASTACK_API_BASE=https://<api> DUKASTACK_API_KEY=dk_… MERCHANT_ID=mch_njeri \
  node scripts/seed.mjs                # creates the demo catalog
```

Then run a real checkout from the storefront against **Daraja sandbox** — the STK
prompt hits the test number, the callback settles the order, the confirmation SMS
fires, and reconciliation balances. That is the Done test on live rails.

## 4. Local Daraja callbacks (before Railway)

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
