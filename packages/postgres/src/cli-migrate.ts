import { createDb } from "./db.js";
import { runMigrations } from "./migrate.js";

/**
 * Standalone migration entrypoint (`npm run migrate -w @dukastack/postgres`, or
 * wired into deploy). Reads DATABASE_URL, applies pending migrations, exits.
 */
async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("DATABASE_URL is required to run migrations.");
    process.exit(1);
  }
  const ssl =
    process.env.NODE_ENV === "production" || /supabase|sslmode=require/.test(connectionString);
  const { db, pool } = createDb({ connectionString, ssl });
  try {
    const ran = await runMigrations(db);
    // eslint-disable-next-line no-console -- CLI status output to stdout is intended
    console.log(ran.length ? `Applied migrations: ${ran.join(", ")}` : "No pending migrations.");
  } finally {
    await pool.end();
  }
}

void main();
