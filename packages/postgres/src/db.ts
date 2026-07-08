import pg from "pg";

const { Pool } = pg;

export interface QueryResult<T> {
  readonly rows: T[];
  readonly rowCount: number;
}

/**
 * Thin database port. Adapters depend on this, not on `pg` directly, so they can
 * run against a real pool, a transaction-bound client, or a fake in tests.
 * `bigint` columns are returned as strings (pg default) and re-parsed by the
 * mappers — never as lossy JS numbers.
 */
export interface Db {
  query<T = Record<string, unknown>>(
    sql: string,
    params?: readonly unknown[],
  ): Promise<QueryResult<T>>;
  /** Run `fn` inside a single transaction (BEGIN/COMMIT, ROLLBACK on throw). */
  tx<T>(fn: (db: Db) => Promise<T>): Promise<T>;
}

interface PgQueryResult {
  rows?: unknown[];
  rowCount?: number | null;
}

interface Queryable {
  // pg returns a single result for one statement, or an ARRAY of results when a
  // text query contains multiple statements (e.g. a migration file).
  query(sql: string, params?: readonly unknown[]): Promise<PgQueryResult | PgQueryResult[]>;
}

/** `Db` over a pg Pool or a pooled client (for transactions). */
export class PgDatabase implements Db {
  constructor(
    private readonly queryable: Queryable,
    private readonly pool: pg.Pool | null,
  ) {}

  async query<T>(sql: string, params: readonly unknown[] = []): Promise<QueryResult<T>> {
    const raw = await this.queryable.query(sql, params);
    // A multi-statement text query yields an array of results; take the last.
    const res = Array.isArray(raw) ? (raw[raw.length - 1] ?? {}) : raw;
    const rows = (res.rows ?? []) as T[];
    return { rows, rowCount: res.rowCount ?? rows.length };
  }

  async tx<T>(fn: (db: Db) => Promise<T>): Promise<T> {
    if (!this.pool) {
      // Already inside a transaction — reuse the same client (no nesting).
      return fn(this);
    }
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await fn(new PgDatabase(client, null));
      await client.query("COMMIT");
      return result;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }
}

export interface PoolOptions {
  readonly connectionString: string;
  readonly max?: number;
  readonly ssl?: boolean;
}

/** Build a connection pool. Supabase requires TLS in production. */
export function createDb(options: PoolOptions): { db: Db; pool: pg.Pool } {
  const pool = new Pool({
    connectionString: options.connectionString,
    max: options.max ?? 10,
    ...(options.ssl ? { ssl: { rejectUnauthorized: false } } : {}),
  });
  return { db: new PgDatabase(pool, pool), pool };
}
