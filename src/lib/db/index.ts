import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool, types } = pg;

// int8 and numeric come back as JS numbers (money is integer paise, far below 2^53).
types.setTypeParser(20, (v: string) => Number(v));
types.setTypeParser(1700, (v: string) => Number(v));
// DATE stays a plain 'YYYY-MM-DD' string so business dates never shift with time zones.
types.setTypeParser(1082, (v: string) => v);

type PoolType = InstanceType<typeof Pool>;
const g = globalThis as unknown as { __maPool?: PoolType };

export const pool: PoolType =
  g.__maPool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    max: Number(process.env.DB_POOL_MAX ?? 10),
  });
if (process.env.NODE_ENV !== "production") g.__maPool = pool;

export type Schema = typeof schema;
export type Db = NodePgDatabase<Schema>;

export const db: Db = drizzle({ client: pool, schema, casing: "snake_case" });

export type Queryable = { query: PoolType["query"] };

/** A unit of work: raw SQL helpers plus a Drizzle instance bound to the same connection. */
export type Tx = {
  db: Db;
  q: <R = Record<string, unknown>>(text: string, params?: unknown[]) => Promise<R[]>;
  one: <R = Record<string, unknown>>(text: string, params?: unknown[]) => Promise<R | undefined>;
  inTransaction: boolean;
};

function makeTx(client: Queryable, inTransaction: boolean): Tx {
  const q = async <R,>(text: string, params?: unknown[]) => {
    const res = await client.query(text, params as unknown[]);
    return res.rows as R[];
  };
  return {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    db: drizzle({ client: client as any, schema, casing: "snake_case" }),
    q,
    one: async <R,>(text: string, params?: unknown[]) => (await q<R>(text, params))[0],
    inTransaction,
  };
}

/** Non-transactional helpers on the shared pool. */
export const raw: Tx = makeTx(pool, false);

/** Run fn inside a single database transaction. Rolls back on any error. */
export async function withTx<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(makeTx(client, true));
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

/** Advisory lock keys. Placement and closing share one key so they never interleave. */
export const LOCKS = {
  TREE: 72001,
  PAYOUT: 72002,
  OUTBOX: 72003,
} as const;

export async function lockTree(tx: Tx) {
  await tx.q("select pg_advisory_xact_lock($1)", [LOCKS.TREE]);
}

export { schema };
