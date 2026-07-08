import { describe, it, expect } from "vitest";
import { PgDatabase } from "../src/db.js";

/** Minimal queryable stub mimicking node-postgres return shapes. */
function queryable(result: unknown) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { query: async () => result } as any;
}

describe("PgDatabase.query result normalization", () => {
  it("handles a single result object", async () => {
    const db = new PgDatabase(queryable({ rows: [{ a: 1 }], rowCount: 1 }), null);
    const res = await db.query("select 1");
    expect(res.rows).toEqual([{ a: 1 }]);
    expect(res.rowCount).toBe(1);
  });

  it("handles an ARRAY of results from a multi-statement query (migration files)", async () => {
    // node-postgres returns one result per statement; we take the last.
    const db = new PgDatabase(
      queryable([
        { rows: [], rowCount: null },
        { rows: [{ name: "0001_init.sql" }], rowCount: 1 },
      ]),
      null,
    );
    const res = await db.query("create table ...; insert ...");
    expect(res.rows).toEqual([{ name: "0001_init.sql" }]);
  });

  it("never throws when rows is undefined (DDL results)", async () => {
    const db = new PgDatabase(queryable({ rowCount: null }), null);
    const res = await db.query("create table x ()");
    expect(res.rows).toEqual([]);
    expect(res.rowCount).toBe(0);
  });
});
