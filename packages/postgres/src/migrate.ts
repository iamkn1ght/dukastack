import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import type { Db } from "./db.js";

/**
 * Minimal forward-only migration runner. Applies any `*.sql` file in the
 * migrations directory that hasn't been recorded in `_migrations`, each inside
 * its own transaction, in lexical order. Idempotent — safe to run on every boot.
 */
export async function runMigrations(db: Db, dir?: string): Promise<string[]> {
  const migrationsDir = dir ?? fileURLToPath(new URL("../migrations", import.meta.url));

  await db.query(
    `CREATE TABLE IF NOT EXISTS _migrations (
       name text PRIMARY KEY,
       applied_at timestamptz NOT NULL DEFAULT now()
     )`,
  );

  const appliedRows = await db.query<{ name: string }>(`SELECT name FROM _migrations`);
  const applied = new Set(appliedRows.rows.map((r) => r.name));

  const files = readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  const ran: string[] = [];
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = readFileSync(join(migrationsDir, file), "utf8");
    await db.tx(async (tx) => {
      await tx.query(sql);
      await tx.query(`INSERT INTO _migrations (name) VALUES ($1)`, [file]);
    });
    ran.push(file);
  }
  return ran;
}
