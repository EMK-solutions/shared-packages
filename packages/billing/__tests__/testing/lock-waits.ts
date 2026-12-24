import { setTimeout as sleep } from "node:timers/promises";
import type pg from "pg";

const WAIT_MILLISECONDS = 10_000;

/**
 * Waits until this many connections to the database of the client wait for a lock. Throws after 10 seconds.
 * Needs a client of `postgres`: another role does not see what the others wait for.
 */
export async function waitForLockWaits(client: pg.Client, count: number): Promise<void> {
  const end = performance.now() + WAIT_MILLISECONDS;
  for (;;) {
    // Not pg_locks: a wait for a row shows there as a wait for a transaction, which has no database.
    const { rows } = await client.query<{ count: number }>(`
      select count(*)::int as count from pg_stat_activity
      where datname = current_database() and wait_event_type = 'Lock'
    `);
    if (rows[0].count === count) return;
    if (performance.now() > end) throw new Error(`${rows[0].count} connections wait for a lock, not ${count}.`);
    await sleep(10);
  }
}
