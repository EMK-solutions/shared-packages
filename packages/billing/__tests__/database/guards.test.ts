import { errorCode, type TestDatabase } from "@emk/sql-tools/testing/test-database";
import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { balance, createBillingDatabase, createOrganization, grant, record, release, reserve, settle, type Organization } from "../testing/billing-database";

const ACTIVE_TRANSACTION = "25001";
const UNIQUE_VIOLATION = "23505";
const FOREIGN_KEY_VIOLATION = "23503";
const CHECK_VIOLATION = "23514";
const INVALID_PARAMETER = "22023";
/** The most credits, and the highest cost in micros, of one operation. */
const MOST = 1_000_000_000_000;
const LARGEST_BIGINT = BigInt("9223372036854775807");

let database: TestDatabase;
let postgres: pg.Client;
let migrator: pg.Client;
let organization: Organization;

beforeAll(async () => {
  database = await createBillingDatabase();
  postgres = await database.connect();
  migrator = await database.connect("migrator");
});
afterAll(() => database?.drop());
beforeEach(async () => {
  organization = await createOrganization(migrator);
});

const setAccount = (credits: number | bigint | null, onLimit: "stop" | "warn" | null = null): Promise<unknown> =>
  migrator.query("select public.set_billing_account($1, $2, $3)", [organization.organizationId, credits, onLimit]);

/** Every row of the organization in every table. */
async function readRows(): Promise<unknown[]> {
  const rows: unknown[] = [];
  for (const table of ["billing_accounts", "credit_grants", "usage_reservations", "usage_ledger"]) {
    const result = await migrator.query(`select * from public.${table} t where tenant_id = $1 order by t::text`, [
      organization.organizationId,
    ]);
    rows.push(result.rows);
  }
  return rows;
}

describe.each(["repeatable read", "serializable"])("in a transaction with %s", (isolation) => {
  const CHANGES: [string, () => Promise<unknown>][] = [
    ["reserve_usage", () => reserve(migrator, organization, { key: "new", credits: 1 })],
    ["settle_usage", () => settle(migrator, organization.organizationId, { key: "open", credits: 1 })],
    ["record_usage", () => record(migrator, organization, { key: "new", credits: 1 })],
    ["grant_credits", () => grant(migrator, organization.organizationId, { key: "new", credits: 1 })],
    ["set_billing_account", () => setAccount(1)],
  ];

  it.each(CHANGES)("%s stops and changes nothing", async (_name, change) => {
    await reserve(migrator, organization, { key: "open", credits: 1 });
    const before = await readRows();
    await migrator.query(`begin isolation level ${isolation}`);
    try {
      await expect(change()).rejects.toMatchObject({
        code: ACTIVE_TRANSACTION,
        message: `Usage needs the isolation level read committed, not ${isolation}.`,
      });
    } finally {
      await migrator.query("rollback");
    }
    expect(await readRows()).toEqual(before);
    await expect(change()).resolves.toBeDefined();
  });
});

it("writes the ledger only through functions that take the lock", async () => {
  const { rows } = await postgres.query<{ name: string; takes_lock: boolean }>(`
    select proname as name, prosrc like '%lock_billing_account(%' as takes_lock
    from pg_proc
    where pronamespace = 'public'::regnamespace and prosrc ~ 'public\\.(book_usage\\(|usage_ledger\\s*\\()'
      and proname <> 'billing_schema_differences'
    order by 1
  `);
  // book_usage writes the row. Nobody may call it except these two, which take the lock first.
  expect(rows).toEqual([
    { name: "book_usage", takes_lock: false },
    { name: "record_usage", takes_lock: true },
    { name: "settle_usage", takes_lock: true },
  ]);
});

describe("reserve_usage with a known key", () => {
  it.each([
    ["enough credits are left", 40],
    ["too few credits are left", 80],
  ])("answers 23505 when it is reserved and %s", async (_name, credits) => {
    const operation = { key: "a", credits };
    expect(await reserve(migrator, organization, operation)).toEqual({ isReserved: true, creditsLeft: 100 - credits });
    await expect(reserve(migrator, organization, operation)).rejects.toMatchObject({
      code: UNIQUE_VIOLATION,
      message: "This operation is reserved already.",
    });
    expect(await balance(migrator, organization.organizationId)).toMatchObject({ reservedCredits: credits });
  });

  it.each([40, 80])("answers 23505 when it is in the ledger with %d credits", async (credits) => {
    await record(migrator, organization, { key: "a", credits });
    expect(await errorCode(reserve(migrator, organization, { key: "a", credits }))).toBe(UNIQUE_VIOLATION);
  });

  it("answers 23505 when the workspace is gone", async () => {
    await reserve(migrator, organization, { key: "a", credits: 40 });
    await migrator.query("delete from public.workspaces where id = $1", [organization.workspaceId]);
    expect(await errorCode(reserve(migrator, organization, { key: "a", credits: 40 }))).toBe(UNIQUE_VIOLATION);
  });
});

describe("the most credits and the highest cost", () => {
  const TOO_MANY = { code: INVALID_PARAMETER, message: `Credits must be at most ${MOST}.` };
  const TOO_HIGH = { code: INVALID_PARAMETER, message: `The cost must be at most ${MOST} micros.` };

  it("are accepted by every function", async () => {
    await setAccount(MOST, "stop");
    expect(await grant(migrator, organization.organizationId, { key: "most", credits: MOST })).toBe(true);
    expect(await reserve(migrator, organization, { key: "a", credits: MOST })).toEqual({ isReserved: true, creditsLeft: MOST });
    expect(await settle(migrator, organization.organizationId, { key: "a", credits: MOST, costMicros: MOST })).toBe(MOST);
    expect(await record(migrator, organization, { key: "b", credits: MOST, costMicros: MOST })).toBe(0);
  });

  it.each([MOST + 1, LARGEST_BIGINT])("are refused above it, and %d blocks nothing", async (amount) => {
    const credits = amount as number;
    await setAccount(null, "warn");
    await reserve(migrator, organization, { key: "open", credits: 10 });
    const before = await readRows();
    const { organizationId } = organization;

    await expect(reserve(migrator, organization, { key: "a", credits })).rejects.toMatchObject(TOO_MANY);
    await expect(settle(migrator, organizationId, { key: "open", credits })).rejects.toMatchObject(TOO_MANY);
    await expect(settle(migrator, organizationId, { key: "open", credits: 1, costMicros: credits })).rejects.toMatchObject(TOO_HIGH);
    await expect(record(migrator, organization, { key: "a", credits })).rejects.toMatchObject(TOO_MANY);
    await expect(record(migrator, organization, { key: "a", credits: 1, costMicros: credits })).rejects.toMatchObject(TOO_HIGH);
    await expect(grant(migrator, organizationId, { key: "a", credits })).rejects.toMatchObject(TOO_MANY);
    await expect(setAccount(amount)).rejects.toMatchObject(TOO_MANY);
    await expect(migrator.query("select public.set_billing_defaults($1, 'stop')", [amount])).rejects.toMatchObject(TOO_MANY);

    expect(await readRows()).toEqual(before);
    expect(await balance(migrator, organizationId)).toMatchObject({ monthlyCredits: 100, reservedCredits: 10, creditsLeft: 90 });
    expect(await settle(migrator, organizationId, { key: "open", credits: 5 })).toBe(95);
    expect(await reserve(migrator, organization, { key: "a", credits: 5 })).toEqual({ isReserved: true, creditsLeft: 90 });
    await release(migrator, organizationId, "a");
    expect(await record(migrator, organization, { key: "a", credits: 5 })).toBe(90);
  });

  it.each([
    ["billing_defaults", "update public.billing_defaults set monthly_credits = $1"],
    ["billing_accounts", "update public.billing_accounts set monthly_credits = $1"],
    ["credit_grants", "update public.credit_grants set credits = $1"],
    ["usage_reservations", "update public.usage_reservations set credits = $1"],
    ["usage_ledger", "update public.usage_ledger set credits = $1"],
    ["the cost in usage_ledger", "update public.usage_ledger set cost_micros = $1"],
  ])("are also checked by %s", async (_name, sql) => {
    await grant(migrator, organization.organizationId, { key: "a", credits: 1 });
    await reserve(migrator, organization, { key: "a", credits: 1 });
    await record(migrator, organization, { key: "b", credits: 1 });
    await migrator.query("begin");
    await migrator.query(sql, [MOST]);
    expect(await errorCode(migrator.query(sql, [MOST + 1]))).toBe(CHECK_VIOLATION);
    await migrator.query("rollback");
  });

  it("keep the sums of 10,000 rows of the largest amount far from the end of bigint", async () => {
    // Enough that a sum is above 2^53, where a number that is not a bigint would lose credits.
    const rows = 10_000;
    expect(rows * MOST).toBeGreaterThan(Number.MAX_SAFE_INTEGER);
    const { organizationId } = organization;
    await migrator.query(
      `insert into public.usage_ledger (tenant_id, operation_key, feature, month, credits, prepaid_credits)
        select $1, n::text, 'text', public.billing_month(now()), $2, 0 from generate_series(1, $3::int) n`,
      [organizationId, MOST, rows],
    );
    await migrator.query(
      `insert into public.credit_grants (tenant_id, grant_key, credits, reason)
        select $1, n::text, $2, 'Test' from generate_series(1, $3::int) n`,
      [organizationId, MOST, rows],
    );
    await migrator.query(
      `insert into public.usage_reservations (tenant_id, operation_key, feature, credits, expires_at)
        select $1, 'open-' || n, 'text', $2, now() + interval '1 hour' from generate_series(1, $3::int) n`,
      [organizationId, MOST, rows - 1],
    );
    const sum = BigInt(rows) * BigInt(MOST);
    const { rows: found } = await migrator.query("select * from public.billing_balance($1)", [organizationId]);
    expect(found).toMatchObject([
      { used_credits: String(sum), prepaid_credits_left: String(sum), reserved_credits: String(sum - BigInt(MOST)), credits_left: String(MOST) },
    ]);
    expect(await record(migrator, organization, { key: "next", credits: 7 })).toBe(MOST - 7);
    // More than 9 million rows of one organization, in one month and each of the largest amount, still fit.
    expect(LARGEST_BIGINT / BigInt(MOST)).toBe(BigInt(9_223_372));
  });
});

it("can count on the organization alone what record_usage refuses for a workspace and a person that are gone", async () => {
  await migrator.query("insert into public.workspaces (tenant_id, name) values ($1, 'Second')", [organization.organizationId]);
  await migrator.query("delete from public.workspaces where id = $1", [organization.workspaceId]);
  await migrator.query("delete from auth.users where id = $1", [organization.userId]);
  const operation = { key: "a", credits: 5 };
  expect(await errorCode(record(migrator, organization, { ...operation, userId: null }))).toBe(FOREIGN_KEY_VIOLATION);
  expect(await errorCode(record(migrator, organization, { ...operation, workspaceId: null }))).toBe(FOREIGN_KEY_VIOLATION);
  expect(await record(migrator, organization, { ...operation, userId: null, workspaceId: null })).toBe(95);
});
