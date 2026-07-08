# Security Posture (REG-3)

Production-grade controls implemented in code, plus the review checklist.

## Payment webhook integrity

| Threat                                         | Control                                                                        | Where                              |
| ---------------------------------------------- | ------------------------------------------------------------------------------ | ---------------------------------- |
| Forged M-Pesa callback                         | High-entropy **path token** compared in **constant time**; unknown token → 401 | `daraja-provider.verifyCallback`   |
| Forged Paystack webhook                        | **HMAC-SHA512** over the exact raw body, constant-time compare                 | `paystack-provider.verifyCallback` |
| Replayed callback (Daraja delivers duplicates) | **Replay guard** keyed on receipt/checkout id; processed at-most-once          | `replay-guard.ts`                  |
| Body tampering after signing                   | Signatures computed over the **raw request bytes** (Fastify raw-body capture)  | `apps/api/src/app.ts`              |

Raw body is preserved by a content-type parser so signatures verify against the
exact bytes received, not a re-serialized object.

## Money-movement safety

- **Idempotency** — every checkout claims an idempotency key (first-writer-wins);
  a duplicate returns the original payment instead of issuing a second STK push
  or charging twice. (`idempotency.ts`)
- **State machine** — illegal transitions are unrepresentable; a settled payment
  can't be re-settled; refunds can't exceed the captured amount. (`state-machine.ts`, `payment.ts`)
- **Retries** are transient-only (network/5xx/timeout) with exponential backoff +
  full jitter; a bank _decline_ fails fast and is never retried. (`retry.ts`)
- **Oversell prevention** — inventory reservations are atomic and all-or-nothing
  across an order. (`catalog/inventory.ts`)

## Secrets & configuration

- Secrets are read from the environment (secrets manager in staging/prod), never
  committed. `.gitignore` blocks `.env`, `*.pem`, `*.key`.
- **Fail-fast config**: the API refuses to boot if a required secret is missing or
  malformed (zod-validated `config.ts`). No half-configured server accepts a payment.
- The Reboot Pack `--verify` gate checks required secrets and the region lock
  before any deploy.

## Transport, authn/authz, and abuse

- **API-key auth** on admin/agency surfaces, constant-time compared; public
  storefront reads and provider webhooks use their own auth (open reads /
  signature+token) and never see the API key.
- **CORS allowlist**, **helmet** security headers, and a global **rate limit**
  with tighter per-route limits on `POST /v1/checkout` and `/retry`.
- **Request IDs** on every response for traceability.
- **Structured error envelopes** never leak internals; unknown errors → body-less 500.

## PII

- Phone numbers masked in logs/receipts; logger redaction paths cover auth
  headers, consumer secrets, passkeys, security credentials, and API keys.
- See [COMPLIANCE.md](COMPLIANCE.md) for DPA-2019/ODPC handling.

## Security review checklist (sign-off gate)

- [x] Webhook signature/token verification on all inbound provider callbacks
- [x] Replay protection on settlement callbacks
- [x] Idempotency on payment initiation
- [x] Constant-time comparison for all secret/signature checks
- [x] Secrets out of code; fail-fast config validation
- [x] Rate limiting on payment mutation endpoints
- [x] PII minimization in logs and error bodies
- [ ] External penetration test (pre-GA, requires a deployed environment)
- [ ] Dependency audit in CI wired to alerting
