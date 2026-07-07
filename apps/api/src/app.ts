import Fastify, { type FastifyInstance } from "fastify";
import { createDb, runMigrations } from "@dukastack/postgres";
import type { AppConfig } from "./config.js";
import { buildContainer, type Container, type ContainerOverrides } from "./container.js";
import { PinoLoggerAdapter, buildLoggerOptions } from "./logger.js";
import { registerSecurity } from "./plugins/security.js";
import { registerErrorHandler } from "./plugins/error-handler.js";
import { makeApiKeyGuard, registerRequestId } from "./plugins/auth.js";
import { registerHealthRoutes } from "./routes/health.js";
import { registerCatalogRoutes } from "./routes/catalog.js";
import { registerCheckoutRoutes } from "./routes/checkout.js";
import { registerWebhookRoutes } from "./routes/webhooks.js";
import { registerFeedRoutes } from "./routes/feed.js";

export interface BuildAppResult {
  readonly app: FastifyInstance;
  readonly container: Container;
}

/**
 * Build the fully-wired Fastify app. Pure (no listen) so tests drive it via
 * `app.inject` with in-memory adapters, and `server.ts` drives it for real.
 */
export async function buildApp(
  config: AppConfig,
  overrides: ContainerOverrides = {},
): Promise<BuildAppResult> {
  const app = Fastify({
    logger: buildLoggerOptions(config),
    trustProxy: true,
    bodyLimit: 512 * 1024,
    genReqId: () => `req_${Math.random().toString(36).slice(2, 12)}`,
  });

  // Domain logger is derived from Fastify's logger so packages and HTTP share one sink.
  const logger = new PinoLoggerAdapter(app.log);

  // Choose persistence: an explicit override (tests) wins; else Postgres when
  // DATABASE_URL is set; else in-memory. The pool is closed on shutdown.
  let effectiveOverrides = overrides;
  if (!overrides.db && config.databaseUrl) {
    const ssl =
      config.env === "production" || /supabase|sslmode=require/.test(config.databaseUrl);
    const created = createDb({ connectionString: config.databaseUrl, ssl });
    if (process.env.MIGRATE_ON_BOOT === "true") {
      const ran = await runMigrations(created.db);
      app.log.info({ ran }, "migrations_applied");
    }
    effectiveOverrides = { ...overrides, db: created.db };
    app.addHook("onClose", async () => {
      await created.pool.end();
    });
  }

  const container = buildContainer(config, logger, effectiveOverrides);
  app.log.info({ persistence: container.persistence }, "persistence_selected");

  // Capture the raw body so webhook signatures are verified over exact bytes.
  app.addContentTypeParser("application/json", { parseAs: "string" }, (req, body, done) => {
    (req as { rawBody?: string }).rawBody = body as string;
    try {
      done(null, body === "" ? {} : JSON.parse(body as string));
    } catch (err) {
      done(err as Error, undefined);
    }
  });

  registerRequestId(app);
  await registerSecurity(app, config);
  registerErrorHandler(app);

  const apiKeyGuard = makeApiKeyGuard(config.apiKeys);
  const deps = { container, apiKeyGuard };

  registerHealthRoutes(app, container);
  registerCatalogRoutes(app, deps);
  registerCheckoutRoutes(app, deps);
  registerFeedRoutes(app, container);
  registerWebhookRoutes(app, container);

  return { app, container };
}
