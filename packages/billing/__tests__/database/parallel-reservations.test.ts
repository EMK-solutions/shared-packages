import { errorCode, type TestDatabase } from "@emk/sql-tools/testing/test-database";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { balance, createBillingDatabase, createOrganization, grant, record, release, reserve, settle, type Organization } from "../testing/billing-database";
import { waitForLockWaits } from "../testing/lock-waits";
import { runTogether } from "../testing/parallel-calls";

const LOCK_NOT_AVAILABLE = "55P03";
const UNIQUE_VIOLATION = "23505";
const CONNECTIONS = 20;
const MIXED_MILLISECONDS = 5_000;

let database: TestDatabase;
let postgres: pg.Client;
let migrator: pg.Client;
let clients: pg.Client[];

beforeAll(async () => {
  database = await createBillingDatabase();
  postgres = await database.connect();
  migrator = await database.connect("migrator");
  clients = await Promise.all(Array.from({ length: CONNECTIONS }, () => database.connect("migrator")));
});
afterAll(() => database?.drop());

async function countRows(table: "usage_reservations" | "usage_ledger", organizationId: string): Promise<number> {
  const { rows } = await migrator.query<{ count: number }>(
    `select count(*)::int as count from public.${table} where tenant_id = $1`,
    [organizationId],
  );
  return rows[0].count;
}

describe.each([
  ["an organization that used nothing yet", false],
  ["an organization with a billing row", true],
])("20 connections at once for %s", (_name, hasBillingRow) => {
  async function createForTest(): Promise<Organization> {
    const organization = await createOrganization(migrator);
    if (hasBillingRow) await migrator.query("select public.set_billing_account($1, null, null)", [organization.organizationId]);
    return organization;
  }

  const together = <T>(organization: Organization, call: (client: pg.Client, index: number) => Promise<T>): Promise<T[]> =>
    runTogether({ holder: migrator, observer: postgres, clients }, organization.organizationId, call);

  it("reserve only what fits", async () => {
    const organization = await createForTest();
    const answers = await together(organization, (client, index) => reserve(client, organization, { key: `call-${index}`, credits: 15 }));
    const leftOf = (isReserved: boolean): number[] =>
      answers.filter((answer) => answer.isReserved === isReserved).map(({ creditsLeft }) => creditsLeft);
    expect(leftOf(true).sort((a, b) => b - a)).toEqual([85, 70, 55, 40, 25, 10]);
    expect(leftOf(false)).toEqual(Array.from({ length: CONNECTIONS - 6 }, () => 10));
    expect(await countRows("usage_reservations", organization.organizationId)).toBe(6);
    expect(await balance(migrator, organization.organizationId)).toMatchObject({ reservedCredits: 90, creditsLeft: 10 });
  });

  it("reserve the same key once", async () => {
    const organization = await createForTest();
    const codes = await together(organization, (client) => errorCode(reserve(client, organization, { key: "same", credits: 1 })));
    expect(codes.filter((code) => code === null)).toHaveLength(1);
    expect(codes.filter((code) => code === UNIQUE_VIOLATION)).toHaveLength(CONNECTIONS - 1);
    expect(await balance(migrator, organization.organizationId)).toMatchObject({ reservedCredits: 1 });
  });

  it("release a reservation that is not committed yet", async () => {
    const organization = await createForTest();
    const { organizationId } = organization;
    const [reserving, releasing] = clients;
    await reserving.query("begin");
    await reserve(reserving, organization, { key: "a", credits: 40 });
    const released = release(releasing, organizationId, "a");
    try {
      await waitForLockWaits(postgres, 1);
    } finally {
      await reserving.query("commit");
    }
    await released;
    expect(await countRows("usage_reservations", organizationId)).toBe(0);
  });
});

it("20 connections at once settle one reservation once", async () => {
  const organization = await createOrganization(migrator);
  const { organizationId } = organization;
  await reserve(migrator, organization, { key: "same", credits: 40 });
  const left = await runTogether({ holder: migrator, observer: postgres, clients }, organizationId, (client, index) =>
    settle(client, organizationId, { key: "same", credits: 10 + index }),
  );
  const { usedCredits, reservedCredits } = await balance(migrator, organizationId);
  expect(new Set(left)).toEqual(new Set([100 - usedCredits]));
  expect(usedCredits).toBeGreaterThanOrEqual(10);
  expect(usedCredits).toBeLessThan(10 + CONNECTIONS);
  expect(reservedCredits).toBe(0);
  expect(await countRows("usage_ledger", organizationId)).toBe(1);
});

it("a mix of calls for 5 seconds never uses and reserves more than there is", async () => {
  const organization = await createOrganization(migrator);
  const { organizationId } = organization;
  const end = performance.now() + MIXED_MILLISECONDS;
  const count = { settled: 0, released: 0, refused: 0 };
  let used = 0;

  async function work(client: pg.Client, worker: number): Promise<void> {
    for (let call = 0; performance.now() < end; call += 1) {
      const key = `${worker}-${call}`;
      const credits = 1 + Math.floor(Math.random() * 30);
      const { isReserved } = await reserve(client, organization, { key, credits });
      if (!isReserved) {
        count.refused += 1;
        // A few more credits, so that the work goes on and stays close to the limit.
        await grant(client, organizationId, { key, credits: 2 });
      } else if (Math.random() < 0.5) {
        const usedNow = Math.floor(Math.random() * (credits + 1));
        await settle(client, organizationId, { key, credits: usedNow });
        used += usedNow;
        count.settled += 1;
      } else {
        await release(client, organizationId, key);
        count.released += 1;
      }
    }
  }

  /** One statement sees one moment. Returns the least that was free in any of them. */
  async function watch(): Promise<number> {
    let least = Infinity;
    while (performance.now() < end) {
      const { rows } = await postgres.query<{ free: string }>(
        `select b.monthly_credits + (select coalesce(sum(credits), 0) from public.credit_grants where tenant_id = $1)
            - b.used_credits - b.reserved_credits as free
          from public.billing_balance($1) b`,
        [organizationId],
      );
      least = Math.min(least, Number(rows[0].free));
    }
    return least;
  }

  const [least] = await Promise.all([watch(), ...clients.map(work)]);
  expect(least).toBeGreaterThanOrEqual(0);
  // The limit was reached, and every kind of call took part. How often depends on the speed of the computer.
  expect(least).toBeLessThan(10);
  for (const [kind, calls] of Object.entries(count)) expect(calls, kind).toBeGreaterThan(0);
  expect(await countRows("usage_reservations", organizationId)).toBe(0);
  expect(await countRows("usage_ledger", organizationId)).toBe(count.settled);
  expect(await balance(migrator, organizationId)).toMatchObject({ usedCredits: used, reservedCredits: 0 });
});

it("an organization does not wait for another one, also not for the same person", async () => {
  const organization = await createOrganization(migrator);
  const other = { ...(await createOrganization(migrator)), userId: organization.userId };
  const [holder, client] = clients;
  await client.query("set lock_timeout = '1s'");
  await holder.query("begin");
  try {
    await record(holder, organization, { key: "open", credits: 1 });
    expect(await errorCode(record(client, organization, { key: "a", credits: 1 }))).toBe(LOCK_NOT_AVAILABLE);
    expect(await reserve(client, other, { key: "a", credits: 10 })).toEqual({ isReserved: true, creditsLeft: 90 });
    expect(await settle(client, other.organizationId, { key: "a", credits: 10 })).toBe(90);
    expect(await record(client, other, { key: "b", credits: 10 })).toBe(80);
  } finally {
    await holder.query("rollback");
    await client.query("reset lock_timeout");
  }
});
