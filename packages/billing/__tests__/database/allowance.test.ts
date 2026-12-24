import type { TestDatabase } from "@emk/sql-tools/testing/test-database";
import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  balance,
  createBillingDatabase,
  createOrganization,
  grant,
  record,
  reserve,
  setDefaults,
  settle,
  type Organization,
} from "../testing/billing-database";
import { installTestClock, setClock } from "../testing/test-clock";

let database: TestDatabase;
let migrator: pg.Client;
let organization: Organization;
let organizationId: string;

beforeAll(async () => {
  database = await createBillingDatabase();
  migrator = await database.connect("migrator");
});
afterAll(() => database?.drop());
beforeEach(async () => {
  organization = await createOrganization(migrator);
  organizationId = organization.organizationId;
});

const setAccount = (id: string, credits: number | null, onLimit: "stop" | "warn" | null): Promise<unknown> =>
  migrator.query("select public.set_billing_account($1, $2, $3)", [id, credits, onLimit]);

async function readLedger(client: pg.Client, id: string): Promise<unknown[]> {
  const { rows } = await client.query(
    "select operation_key, month::text, credits, prepaid_credits from public.usage_ledger where tenant_id = $1 order by operation_key",
    [id],
  );
  return rows;
}

describe.each(["UTC", "Pacific/Kiritimati", "America/Los_Angeles"])("billing_month on a connection in %s", (timeZone) => {
  beforeAll(() => migrator.query("select set_config('timezone', $1, false)", [timeZone]));
  afterAll(() => migrator.query("reset timezone"));

  it.each([
    ["the last moment of a year", "2026-12-31T23:59:59.999999Z", "2026-12-01"],
    ["the first moment of a year", "2027-01-01T00:00:00Z", "2027-01-01"],
    ["a time that is still the old month in UTC", "2027-01-01T01:30:00+02:00", "2026-12-01"],
    ["a time that is already the new month in UTC", "2026-12-31T20:00:00-05:00", "2027-01-01"],
    ["29 February", "2028-02-29T12:00:00Z", "2028-02-01"],
  ])("%s", async (_name, time, month) => {
    const { rows } = await migrator.query("select public.billing_month($1)::text as month", [time]);
    expect(rows).toEqual([{ month }]);
  });
});

it("starts a new month with the full allowance, and what was left is gone", async () => {
  const withClock = await createBillingDatabase();
  try {
    const client = await withClock.connect("migrator");
    await installTestClock(client);
    const customer = await createOrganization(client);
    const id = customer.organizationId;

    await setClock(client, "2026-12-31T23:59:59Z");
    expect(await record(client, customer, { key: "december", credits: 30 })).toBe(70);
    expect(await reserve(client, customer, { key: "midnight", credits: 20 })).toEqual({ isReserved: true, creditsLeft: 50 });

    await setClock(client, "2027-01-01T00:00:00Z");
    // The open reservation of December also holds credits of January, until it is settled.
    expect(await balance(client, id)).toMatchObject({ usedCredits: 0, reservedCredits: 20, creditsLeft: 80 });
    expect(await settle(client, id, { key: "midnight", credits: 20 })).toBe(100);
    expect(await record(client, customer, { key: "january", credits: 10 })).toBe(90);
    expect(await readLedger(client, id)).toEqual([
      { operation_key: "december", month: "2026-12-01", credits: "30", prepaid_credits: "0" },
      { operation_key: "january", month: "2027-01-01", credits: "10", prepaid_credits: "0" },
      { operation_key: "midnight", month: "2026-12-01", credits: "20", prepaid_credits: "0" },
    ]);

    // Credits above the allowance are no debt in the next month.
    await record(client, customer, { key: "too much", credits: 500 });
    await setClock(client, "2027-02-01T00:00:00Z");
    expect(await balance(client, id)).toMatchObject({ usedCredits: 0, creditsLeft: 100 });
  } finally {
    await withClock.drop();
  }
});

it("counts a reservation of last month for last month, with the allowance that was left then", async () => {
  await grant(migrator, organizationId, { key: "gift", credits: 50 });
  await record(migrator, organization, { key: "before", credits: 80 });
  await reserve(migrator, organization, { key: "open", credits: 60 });
  const lastMonth = "date_trunc('month', now() at time zone 'UTC') - interval '1 month'";
  await migrator.query(`update public.usage_ledger set month = ${lastMonth} where tenant_id = $1`, [organizationId]);
  await migrator.query(
    `update public.usage_reservations set created_at = (date_trunc('month', now() at time zone 'UTC') - interval '1 second') at time zone 'UTC'
      where tenant_id = $1`,
    [organizationId],
  );
  await record(migrator, organization, { key: "now", credits: 70 });

  // 20 from the allowance of last month, the rest prepaid. This month has used 70 of 100, and 10 prepaid credits are left.
  expect(await settle(migrator, organizationId, { key: "open", credits: 60 })).toBe(40);
  const { rows } = await migrator.query<{ last: string; current: string }>(
    `select (${lastMonth})::date::text as last, date_trunc('month', now() at time zone 'UTC')::date::text as current`,
  );
  const { last, current } = rows[0];
  expect(await readLedger(migrator, organizationId)).toEqual([
    { operation_key: "before", month: last, credits: "80", prepaid_credits: "0" },
    { operation_key: "now", month: current, credits: "70", prepaid_credits: "0" },
    { operation_key: "open", month: last, credits: "60", prepaid_credits: "40" },
  ]);
});

describe("a change of the allowance during a month", () => {
  it("works at once, and what was used stays used", async () => {
    await record(migrator, organization, { key: "a", credits: 60 });
    const steps: [number | null, number, number][] = [
      [150, 150, 90],
      [50, 50, 0],
      [0, 0, 0],
      [null, 100, 40],
    ];
    for (const [credits, monthlyCredits, creditsLeft] of steps) {
      await setAccount(organizationId, credits, null);
      expect(await balance(migrator, organizationId)).toMatchObject({ monthlyCredits, usedCredits: 60, creditsLeft });
      expect(await reserve(migrator, organization, { key: "b", credits: creditsLeft + 1 })).toEqual({ isReserved: false, creditsLeft });
    }
  });

  it("gives back only what is above the use, also after more was used than allowed", async () => {
    await record(migrator, organization, { key: "a", credits: 130 });
    await setAccount(organizationId, 150, null);
    expect(await balance(migrator, organizationId)).toMatchObject({ usedCredits: 130, creditsLeft: 20 });
  });

  it("does not take back prepaid credits that an operation used", async () => {
    await grant(migrator, organizationId, { key: "gift", credits: 50 });
    await record(migrator, organization, { key: "a", credits: 130 });
    await setAccount(organizationId, 150, null);
    // 100 came from the allowance, so 50 of the new one are left, and 20 prepaid credits.
    expect(await balance(migrator, organizationId)).toMatchObject({ usedPrepaidCredits: 30, prepaidCreditsLeft: 20, creditsLeft: 70 });
  });
});

it("applies new defaults to every organization that has no value of its own", async () => {
  const [ownCredits, ownLimit, ownBoth] = [
    await createOrganization(migrator),
    await createOrganization(migrator),
    await createOrganization(migrator),
  ];
  await setAccount(ownCredits.organizationId, 30, null);
  await setAccount(ownLimit.organizationId, null, "stop");
  await setAccount(ownBoth.organizationId, 0, "stop");
  await setDefaults(migrator, 200, "warn");
  try {
    expect(await balance(migrator, organizationId)).toMatchObject({ monthlyCredits: 200, onLimit: "warn" });
    expect(await balance(migrator, ownCredits.organizationId)).toMatchObject({ monthlyCredits: 30, onLimit: "warn" });
    expect(await balance(migrator, ownLimit.organizationId)).toMatchObject({ monthlyCredits: 200, onLimit: "stop" });
    expect(await balance(migrator, ownBoth.organizationId)).toMatchObject({ monthlyCredits: 0, onLimit: "stop" });
    // The first use makes the billing row, which must not fix the defaults of today.
    await record(migrator, organization, { key: "a", credits: 1 });
  } finally {
    await setDefaults(migrator, 100, "stop");
  }
  expect(await balance(migrator, organizationId)).toMatchObject({ monthlyCredits: 100, onLimit: "stop" });
});
