import { randomUUID } from "node:crypto";
import { errorCode, type TestDatabase } from "@emk/sql-tools/testing/test-database";
import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  balance,
  createBillingDatabase,
  createOrganization,
  grant,
  record,
  release,
  reserve,
  settle,
  type Organization,
} from "../testing/billing-database";

const INVALID_PARAMETER = "22023";
const NOT_NULL_VIOLATION = "23502";
const FOREIGN_KEY_VIOLATION = "23503";
const CHECK_VIOLATION = "23514";
const DAY = 24 * 60 * 60 * 1000;

let database: TestDatabase;
let migrator: pg.Client;
let organization: Organization;
let organizationId: string;

beforeAll(async () => {
  database = await createBillingDatabase();
  migrator = await database.connect("migrator");
});
afterAll(() => database?.drop());

/** 100 credits a month and `stop`. */
beforeEach(async () => {
  organization = await createOrganization(migrator);
  organizationId = organization.organizationId;
});

const inDays = (days: number): Date => new Date(Date.now() + days * DAY);

/** The used credits of every grant, by its key. */
async function readUsed(): Promise<Record<string, number>> {
  const { rows } = await migrator.query<{ grant_key: string; credits_used: string }>(
    "select grant_key, credits_used from public.credit_grants where tenant_id = $1",
    [organizationId],
  );
  return Object.fromEntries(rows.map((row) => [row.grant_key, Number(row.credits_used)]));
}

async function readPrepaidPart(key: string): Promise<number> {
  const { rows } = await migrator.query<{ prepaid_credits: string }>(
    "select prepaid_credits from public.usage_ledger where tenant_id = $1 and operation_key = $2",
    [organizationId, key],
  );
  return Number(rows[0].prepaid_credits);
}

describe("grant_credits", () => {
  it("adds credits to the allowance, and a reservation can hold both", async () => {
    expect(await grant(migrator, organizationId, { key: "gift", credits: 20 })).toBe(true);
    expect(await balance(migrator, organizationId)).toMatchObject({ prepaidCreditsLeft: 20, creditsLeft: 120 });
    expect(await reserve(migrator, organization, { key: "a", credits: 121 })).toEqual({ isReserved: false, creditsLeft: 120 });
    expect(await reserve(migrator, organization, { key: "a", credits: 110 })).toEqual({ isReserved: true, creditsLeft: 10 });
    expect(await readUsed()).toEqual({ gift: 0 });
    expect(await settle(migrator, organizationId, { key: "a", credits: 110 })).toBe(10);
    expect(await balance(migrator, organizationId)).toMatchObject({ usedCredits: 110, usedPrepaidCredits: 10, prepaidCreditsLeft: 10 });
  });

  it("changes nothing for a key that was granted before, also when its credits are used", async () => {
    const readGrants = async (): Promise<unknown[]> =>
      (await migrator.query("select * from public.credit_grants where tenant_id = $1", [organizationId])).rows;
    await grant(migrator, organizationId, { key: "gift", credits: 20, reason: "First" });
    await record(migrator, organization, { key: "a", credits: 120 });
    const before = await readGrants();
    expect(before).toMatchObject([{ credits: "20", credits_used: "20", expires_at: null, reason: "First" }]);
    expect(await grant(migrator, organizationId, { key: "gift", credits: 20 })).toBe(false);
    expect(await grant(migrator, organizationId, { key: "gift", credits: 500, expiresAt: inDays(1), reason: "Second" })).toBe(false);
    expect(await readGrants()).toEqual(before);
  });

  it("keeps the grants of two organizations apart, also with the same key", async () => {
    const other = await createOrganization(migrator);
    expect(await grant(migrator, organizationId, { key: "gift", credits: 20 })).toBe(true);
    expect(await grant(migrator, other.organizationId, { key: "gift", credits: 5 })).toBe(true);
    expect(await record(migrator, other, { key: "a", credits: 200 })).toBe(0);
    expect(await readUsed()).toEqual({ gift: 0 });
    expect(await balance(migrator, organizationId)).toMatchObject({ creditsLeft: 120 });
  });

  it("refuses wrong values", async () => {
    const call = (id: string, key: string | null, credits: number | null, reason: string | null): Promise<string | null> =>
      errorCode(migrator.query("select public.grant_credits($1, $2, $3, null, $4)", [id, key, credits, reason]));
    expect(await call(organizationId, "a", 0, "Test")).toBe(CHECK_VIOLATION);
    expect(await call(organizationId, "a", -1, "Test")).toBe(CHECK_VIOLATION);
    expect(await call(organizationId, "a", null, "Test")).toBe(NOT_NULL_VIOLATION);
    expect(await call(organizationId, null, 1, "Test")).toBe(NOT_NULL_VIOLATION);
    expect(await call(organizationId, "a", 1, null)).toBe(NOT_NULL_VIOLATION);
    expect(await call(randomUUID(), "a", 1, "Test")).toBe(FOREIGN_KEY_VIOLATION);
    expect(await readUsed()).toEqual({});
  });
});

it.each(["infinity", "-infinity"])("grant_credits refuses %s as the end", async (end) => {
  const call = migrator.query("select public.grant_credits($1, 'a', 1, $2, 'Test')", [organizationId, end]);
  await expect(call).rejects.toMatchObject({
    code: INVALID_PARAMETER,
    message: "The end of the credits must be a date, or null for never.",
  });
  expect(await readUsed()).toEqual({});
});

describe("the order", () => {
  /** Not in the order in which they are used. */
  beforeEach(async () => {
    await grant(migrator, organizationId, { key: "never", credits: 10 });
    await grant(migrator, organizationId, { key: "late", credits: 10, expiresAt: inDays(60) });
    await grant(migrator, organizationId, { key: "early", credits: 10, expiresAt: inDays(30) });
  });

  it("is the allowance, then the grant that expires first, and the one without an end last", async () => {
    const steps: [number, Record<string, number>, number][] = [
      [95, { early: 0, late: 0, never: 0 }, 0],
      [12, { early: 7, late: 0, never: 0 }, 7],
      [8, { early: 10, late: 5, never: 0 }, 8],
      [5, { early: 10, late: 10, never: 0 }, 5],
      [4, { early: 10, late: 10, never: 4 }, 4],
      [9, { early: 10, late: 10, never: 10 }, 6],
    ];
    for (const [index, [credits, used, prepaid]] of steps.entries()) {
      const key = `call-${index}`;
      await record(migrator, organization, { key, credits });
      expect(await readUsed()).toEqual(used);
      expect(await readPrepaidPart(key)).toBe(prepaid);
    }
  });

  it("is the same when one operation uses three grants", async () => {
    expect(await record(migrator, organization, { key: "a", credits: 125 })).toBe(5);
    expect(await readUsed()).toEqual({ early: 10, late: 10, never: 5 });
    expect(await readPrepaidPart("a")).toBe(25);
  });
});

it.each([
  ["the same end", inDays(30)],
  ["no end", null],
])("uses the older of the grants with %s first", async (_name, expiresAt) => {
  // The age is not the order of the rows, so that no other order passes by accident.
  const ages = { c: 3, a: 5, e: 1, b: 4, d: 2 };
  for (const [key, days] of Object.entries(ages)) {
    await grant(migrator, organizationId, { key, credits: 10, expiresAt });
    await migrator.query(
      "update public.credit_grants set created_at = now() - make_interval(days => $3) where tenant_id = $1 and grant_key = $2",
      [organizationId, key, days],
    );
  }
  await record(migrator, organization, { key: "a", credits: 125 });
  expect(await readUsed()).toEqual({ a: 10, b: 10, c: 5, d: 0, e: 0 });
});

describe("a grant that expired", () => {
  it("counts for nothing", async () => {
    expect(await grant(migrator, organizationId, { key: "old", credits: 50, expiresAt: inDays(-1) })).toBe(true);
    expect(await balance(migrator, organizationId)).toMatchObject({ prepaidCreditsLeft: 0, creditsLeft: 100 });
    expect(await reserve(migrator, organization, { key: "a", credits: 101 })).toEqual({ isReserved: false, creditsLeft: 100 });
    await record(migrator, organization, { key: "b", credits: 120 });
    expect(await readUsed()).toEqual({ old: 0 });
    expect(await readPrepaidPart("b")).toBe(0);
  });

  it("counts for nothing from the moment of its end", async () => {
    await grant(migrator, organizationId, { key: "gift", credits: 50 });
    // now() stands still in a transaction, so the end is exactly now.
    await migrator.query("begin");
    await migrator.query("update public.credit_grants set expires_at = now() where tenant_id = $1", [organizationId]);
    const atTheEnd = await balance(migrator, organizationId);
    await migrator.query("rollback");
    expect(atTheEnd).toMatchObject({ prepaidCreditsLeft: 0, creditsLeft: 100 });
  });

  it.each([
    ["pays for an operation that was reserved before its end", "1 microsecond", 20],
    ["does not pay for an operation that was reserved at its end", "0", 0],
  ])("%s", async (_name, after, used) => {
    await grant(migrator, organizationId, { key: "gift", credits: 50 });
    await reserve(migrator, organization, { key: "a", credits: 120 });
    // The reservation is the past already, and so is this end.
    await migrator.query(
      `update public.credit_grants set expires_at = (select created_at from public.usage_reservations where tenant_id = $1) + $2::interval
        where tenant_id = $1`,
      [organizationId, after],
    );
    expect(await balance(migrator, organizationId)).toMatchObject({ prepaidCreditsLeft: 0 });
    expect(await settle(migrator, organizationId, { key: "a", credits: 120 })).toBe(0);
    expect(await readUsed()).toEqual({ gift: used });
    expect(await readPrepaidPart("a")).toBe(used);
  });
});

it("gives all credits of a new grant after more was used than allowed", async () => {
  await grant(migrator, organizationId, { key: "first", credits: 10 });
  expect(await record(migrator, organization, { key: "a", credits: 150 })).toBe(0);
  await grant(migrator, organizationId, { key: "second", credits: 30 });
  expect(await balance(migrator, organizationId)).toMatchObject({ prepaidCreditsLeft: 30, creditsLeft: 30 });
  expect(await reserve(migrator, organization, { key: "b", credits: 30 })).toEqual({ isReserved: true, creditsLeft: 0 });
  await settle(migrator, organizationId, { key: "b", credits: 30 });
  expect(await readUsed()).toEqual({ first: 10, second: 30 });
});

/** Numbers from 0 to below 1 that are the same in every run, so that a failure can be repeated. */
function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 48_271) % 2_147_483_647;
    return state / 2_147_483_647;
  };
}

it.each([1, 2, 3])("the ledger and the grants agree after 200 random operations (%d)", async (seed) => {
  const random = createRandom(seed);
  const upTo = (most: number): number => 1 + Math.floor(random() * most);
  await migrator.query("select public.set_billing_account($1, null, 'warn')", [organizationId]);
  const open: string[] = [];
  let used = 0;
  let granted = 0;

  for (let index = 0; index < 200; index += 1) {
    const key = `call-${index}`;
    const kind = random();
    if (kind < 0.2) {
      const credits = upTo(80);
      // Some without an end, some in the future, some that expired already.
      const expiresAt = random() < 0.3 ? null : inDays(upTo(40) - 10);
      await grant(migrator, organizationId, { key, credits, expiresAt });
      granted += credits;
    } else if (kind < 0.5) {
      await reserve(migrator, organization, { key, credits: upTo(40) });
      open.push(key);
    } else if (kind < 0.8 && open.length > 0) {
      const settled = open.splice(Math.floor(random() * open.length), 1)[0];
      const credits = upTo(50) - 1;
      await settle(migrator, organizationId, { key: settled, credits });
      used += credits;
    } else if (kind < 0.85 && open.length > 0) {
      await release(migrator, organizationId, open.splice(0, 1)[0]);
    } else {
      const credits = upTo(50) - 1;
      await record(migrator, organization, { key, credits });
      used += credits;
    }
  }

  const { rows } = await migrator.query<Record<string, string>>(
    `select l.used, l.prepaid, g.credits, g.credits_used, g.is_within, r.open
      from (select sum(credits) as used, sum(prepaid_credits) as prepaid from public.usage_ledger where tenant_id = $1) l,
        (select sum(credits) as credits, sum(credits_used) as credits_used, bool_and(credits_used between 0 and credits) as is_within
          from public.credit_grants where tenant_id = $1) g,
        (select count(*) as open from public.usage_reservations where tenant_id = $1) r`,
    [organizationId],
  );
  expect(rows).toEqual([
    { used: String(used), prepaid: rows[0].credits_used, credits: String(granted), credits_used: rows[0].credits_used, is_within: true, open: String(open.length) },
  ]);
  expect(Number(rows[0].prepaid)).toBeGreaterThan(100);
});
