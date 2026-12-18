import type { PoolClient } from "pg";
import { pool } from "./pool";
import { TABLES } from "./tables";

// Talking to the database. Everything goes through query, or changeMoney when several changes belong together.

let ready: Promise<void> | null = null;

/** Makes sure the tables exist. Runs once per server; a lock keeps two servers from racing. */
export function ensureTables(): Promise<void> {
  ready ??= (async () => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(724011)");
      await client.query(TABLES);
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  })().catch((e) => {
    ready = null; // try again on the next request
    throw e;
  });
  return ready;
}

/** A query against tables that are known to exist. */
export async function query<T = Record<string, unknown>>(sql: string, args: unknown[] = []): Promise<T[]> {
  await ensureTables();
  return (await pool.query(sql, args)).rows as T[];
}

/**
 * Several changes that all happen or none do. The lock lets one run at a time, so what a
 * change checked first, such as that two bookings don't overlap, is still true when it saves.
 */
export async function changeMoney<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  await ensureTables();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(724014)");
    const out = await work(client);
    await client.query("COMMIT");
    return out;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}
