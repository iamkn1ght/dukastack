import { loadConfig } from "./config.js";
import { buildApp } from "./app.js";

/**
 * Production entrypoint. Loads + validates config (fail-fast), builds the app,
 * and starts listening. Handles graceful shutdown so in-flight payments drain.
 */
async function main(): Promise<void> {
  const config = loadConfig();
  const { app } = await buildApp(config);

  const close = async (signal: string): Promise<void> => {
    app.log.info({ signal }, "shutting_down");
    await app.close();
    process.exit(0);
  };
  process.on("SIGTERM", () => void close("SIGTERM"));
  process.on("SIGINT", () => void close("SIGINT"));

  await app.listen({ port: config.port, host: config.host });
  app.log.info({ port: config.port, env: config.env }, "dukastack_api_listening");
}

// One clean error line on any boot failure (bad config, DB unreachable, port in use)
// instead of an unhandled-rejection stack trace.
main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  process.stderr.write(`dukastack_api failed to start: ${message}\n`);
  process.exit(1);
});
