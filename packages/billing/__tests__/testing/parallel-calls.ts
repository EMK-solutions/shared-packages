import type pg from "pg";
import { waitForLockWaits } from "./lock-waits";

export interface ParallelCalls {
  /** Holds the organization in an open transaction. */
  holder: pg.Client;
  /** A client of `postgres`, which sees who waits for a lock. */
  observer: pg.Client;
  /** Each makes one call. */
  clients: pg.Client[];
}

/** Holds the organization until every call waits for it, so that all of them go on in the same moment. */
export async function runTogether<T>(
  { holder, observer, clients }: ParallelCalls,
  organizationId: string,
  call: (client: pg.Client, index: number) => Promise<T>,
): Promise<T[]> {
  await holder.query("begin");
  await holder.query("select 1 from public.tenants where id = $1 for update", [organizationId]);
  const calls = Promise.all(clients.map(call));
  try {
    await waitForLockWaits(observer, clients.length);
  } finally {
    await holder.query("commit");
  }
  return calls;
}
