import {
  createTestDatabase,
  errorCode,
  grantNewObjectsAutomatically,
  installSql,
  readReleasedSql,
  type TestDatabase,
} from "@emk/sql-tools/testing/test-database";
import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createBillingDatabase, createOrganization, grant, installAccounts, installBilling, record, reserve } from "../testing/billing-database";

const DUPLICATE_TABLE = "42P07";
const [BILLING_SQL, PAYMENTS_SQL] = readReleasedSql("billing");
const OBJECTS = [
  "apply_subscription(text,bigint,text,text,text,boolean,timestamp with time zone,timestamp with time zone)",
  "billing_accounts",
  "billing_balance(uuid)",
  "billing_customers",
  "billing_customers_after(text,integer)",
  "billing_defaults",
  "billing_month(timestamp with time zone)",
  "billing_schema_differences()",
  "book_usage(uuid,text,uuid,uuid,text,bigint,bigint,jsonb,timestamp with time zone)",
  "credit_grants",
  "find_billing_customer(uuid)",
  "grant_credits(uuid,text,bigint,timestamp with time zone,text)",
  "lock_billing_account(uuid,uuid)",
  "record_usage(uuid,text,uuid,uuid,text,bigint,bigint,jsonb)",
  "release_usage(uuid,text)",
  "replace_billing_customer(uuid,text,text)",
  "require_billing_amounts(bigint,bigint)",
  "require_tenant_workspace(uuid,uuid)",
  "reserve_usage(uuid,text,uuid,uuid,text,bigint,integer)",
  "save_billing_customer(uuid,text)",
  "set_billing_account(uuid,bigint,text)",
  "set_billing_defaults(bigint,text)",
  "settle_usage(uuid,text,bigint,bigint,jsonb)",
  "start_subscription_sync(text)",
  "subscription_summary(uuid)",
  "usage_ledger",
  "usage_reservations",
  "usage_summary(uuid)",
  "withdraw_credits(uuid,text)",
];

interface SchemaDifference {
  item: string;
  expected: string | null;
  actual: string | null;
}

async function readDifferences(client: pg.Client): Promise<SchemaDifference[]> {
  return (await client.query<SchemaDifference>("select * from public.billing_schema_differences()")).rows;
}

/** The names of all tables and functions of the schema `public`. */
async function readObjects(client: pg.Client): Promise<string[]> {
  const { rows } = await client.query<{ name: string }>(`
    select oid::regclass::text as name from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'
    union all
    select oid::regprocedure::text from pg_proc where pronamespace = 'public'::regnamespace
  `);
  return rows.map(({ name }) => name).sort();
}

describe("the installation", () => {
  let database: TestDatabase;
  let migrator: pg.Client;

  beforeEach(async () => {
    database = await createTestDatabase();
    migrator = await database.connect("migrator");
  });
  afterEach(() => database?.drop());

  async function expectInstalled(before: string[]): Promise<void> {
    expect(await readDifferences(migrator)).toEqual([]);
    expect(await readObjects(migrator)).toEqual([...before, ...OBJECTS].sort());
  }

  it("creates everything on an empty database", async () => {
    await installAccounts(migrator);
    const before = await readObjects(migrator);
    await installBilling(migrator);
    await expectInstalled(before);
  });

  it("takes back the rights that new objects get automatically", async () => {
    await grantNewObjectsAutomatically(migrator);
    await installAccounts(migrator);
    const before = await readObjects(migrator);
    await installBilling(migrator);
    await expectInstalled(before);
  });

  it("accepts Windows line ends", async () => {
    await installAccounts(migrator);
    const before = await readObjects(migrator);
    for (const sql of [BILLING_SQL, PAYMENTS_SQL]) await installSql(migrator, sql.replaceAll("\n", "\r\n"));
    await expectInstalled(before);
  });

  it.each([[[]], [["tenants"]], [["tenants", "workspaces"]]])("stops when only the account tables %j exist", async (tables) => {
    for (const table of tables) await migrator.query(`create table public.${table} (id uuid primary key)`);
    await expect(installBilling(migrator)).rejects.toThrow("The account tables are missing. Run the SQL of @emk/accounts first.");
    expect(await readObjects(migrator)).toEqual(tables);
  });

  it("stops when one of its tables exists already, and leaves it alone", async () => {
    await installAccounts(migrator);
    await migrator.query("create table public.usage_ledger (id uuid primary key)");
    const before = await readObjects(migrator);
    expect(await errorCode(installBilling(migrator))).toBe(DUPLICATE_TABLE);
    expect(await readObjects(migrator)).toEqual(before);
  });

  it("stops outside a transaction", async () => {
    await installAccounts(migrator);
    const before = await readObjects(migrator);
    const second = BILLING_SQL.indexOf("do $start$");
    expect(second).toBeGreaterThan(0);
    await migrator.query(BILLING_SQL.slice(0, second));
    await expect(migrator.query(BILLING_SQL.slice(second))).rejects.toThrow("Run this file in one transaction");
    expect(await readObjects(migrator)).toEqual(before);
  });

  it("adds the payments to a database that is in use, and the data stays", async () => {
    await installAccounts(migrator);
    const before = await readObjects(migrator);
    await installSql(migrator, BILLING_SQL);
    await migrator.query("select public.set_billing_defaults(100, 'stop')");
    const organization = await createOrganization(migrator);
    await record(migrator, organization, { key: "done", credits: 5 });
    await installSql(migrator, PAYMENTS_SQL);
    await expectInstalled(before);
    expect((await migrator.query("select credits from public.usage_ledger")).rows).toEqual([{ credits: "5" }]);
    expect(await errorCode(installSql(migrator, PAYMENTS_SQL))).toBe(DUPLICATE_TABLE);
  });

  it("stops without the first file", async () => {
    await installAccounts(migrator);
    await expect(installSql(migrator, PAYMENTS_SQL)).rejects.toThrow("The billing tables are missing.");
  });

  it("stops at a second run, and the data stays", async () => {
    await installAccounts(migrator);
    const before = await readObjects(migrator);
    await installBilling(migrator);
    await migrator.query("select public.set_billing_defaults(100, 'stop')");
    const organization = await createOrganization(migrator);
    await grant(migrator, organization.organizationId, { key: "gift", credits: 5 });
    await reserve(migrator, organization, { key: "open", credits: 5 });
    await record(migrator, organization, { key: "done", credits: 5 });
    const readData = async (): Promise<unknown[]> =>
      (
        await migrator.query(`select to_jsonb(d) as defaults, to_jsonb(a) as account, to_jsonb(g) as grant, to_jsonb(r) as reservation, to_jsonb(l) as ledger
          from public.billing_defaults d, public.billing_accounts a, public.credit_grants g, public.usage_reservations r, public.usage_ledger l`)
      ).rows;
    const data = await readData();
    expect(data).toHaveLength(1);

    expect(await errorCode(installBilling(migrator))).toBe(DUPLICATE_TABLE);
    expect(await readData()).toEqual(data);
    await expectInstalled(before);
  });
});

describe("billing_schema_differences", () => {
  let database: TestDatabase;
  /** The superuser, because only it may give an object to another role. */
  let postgres: pg.Client;

  beforeAll(async () => {
    database = await createBillingDatabase();
    postgres = await database.connect();
  });
  afterAll(() => database?.drop());

  /** The differences after this change, which is undone again. */
  async function differencesAfter(change: string): Promise<SchemaDifference[]> {
    await postgres.query("begin");
    try {
      await postgres.query(change);
      return await readDifferences(postgres);
    } finally {
      await postgres.query("rollback");
    }
  }

  it.each([
    ["an added column", "alter table public.usage_ledger add column note text", "column usage_ledger.note"],
    ["a changed column", "alter table public.credit_grants alter column reason drop not null", "column credit_grants.reason"],
    [
      "a policy",
      "create policy members on public.usage_ledger for select to authenticated using (true)",
      "policy members on usage_ledger",
    ],
    ["a right to read a column", "grant select (credits) on public.usage_ledger to authenticated", "grants of usage_ledger to authenticated"],
    ["a right to write", "grant insert on public.usage_ledger to service_role", "grants of usage_ledger to service_role"],
    [
      "a changed function",
      `create or replace function public.release_usage(p_tenant_id uuid, p_operation_key text) returns void
        language sql security definer set search_path = '' as 'delete from public.usage_reservations'`,
      "function release_usage(uuid,text)",
    ],
    [
      "a function without its search path",
      "alter function public.release_usage(uuid, text) reset search_path",
      "function release_usage(uuid,text)",
    ],
    ["a strict function", "alter function public.release_usage(uuid, text) strict", "function release_usage(uuid,text)"],
    [
      "a default of a parameter",
      `create or replace function public.release_usage(p_tenant_id uuid, p_operation_key text default 'a') returns void
        language sql security definer set search_path = '' as $$
          delete from public.usage_reservations o where o.tenant_id = p_tenant_id and o.operation_key = p_operation_key;
        $$`,
      "function release_usage(uuid,text)",
    ],
    [
      "another function with the name of one of the package",
      "create function public.release_usage(p_tenant_id uuid) returns void language sql as ''",
      "function release_usage(uuid)",
    ],
    [
      "another function with the name of the check itself",
      "create function public.billing_schema_differences(p_all boolean) returns void language sql as ''",
      "function billing_schema_differences(boolean)",
    ],
    [
      "a function of another owner",
      "alter function public.settle_usage(uuid, text, bigint, bigint, jsonb) owner to postgres",
      "owner of the tables and functions",
    ],
    ["a table of another owner", "alter table public.usage_ledger owner to postgres", "owner of the tables and functions"],
    [
      "a function that a person may call",
      "grant execute on function public.settle_usage(uuid, text, bigint, bigint, jsonb) to authenticated",
      "execute of settle_usage(uuid,text,bigint,bigint,jsonb)",
    ],
    [
      "a dropped check",
      "alter table public.usage_ledger drop constraint usage_ledger_credits_check",
      "constraint usage_ledger_credits_check on usage_ledger",
    ],
    [
      "a payment function that a person may call",
      "grant execute on function public.apply_subscription(text, bigint, text, text, text, boolean, timestamptz, timestamptz) to authenticated",
      "execute of apply_subscription(text,bigint,text,text,text,boolean,timestamptz,timestamptz)",
    ],
    ["a right to read the customers", "grant select on public.billing_customers to authenticated", "grants of billing_customers to authenticated"],
    ["row security off", "alter table public.credit_grants disable row level security", "row security of credit_grants"],
    [
      "a trigger",
      `create trigger skip before update on public.credit_grants
        for each row execute function suppress_redundant_updates_trigger()`,
      "trigger skip on credit_grants",
    ],
    [
      "a unique index",
      "create unique index one_feature on public.usage_ledger (tenant_id, feature)",
      "index one_feature on usage_ledger",
    ],
    [
      "a rule",
      "create rule lose_usage as on insert to public.usage_ledger do instead nothing",
      "rule lose_usage on usage_ledger",
    ],
    ["row security for the owner too", "alter table public.usage_ledger force row level security", "row security of usage_ledger"],
    ["a table that is empty after a crash", "alter table public.usage_ledger set unlogged", "table usage_ledger"],
    [
      "a table that inherits",
      "create table public.old_usage () inherits (public.usage_ledger)",
      "table public.old_usage inherits from usage_ledger",
    ],
    [
      "foreign keys that are off",
      "alter table public.billing_accounts disable trigger all",
      "constraint billing_accounts_tenant_id_fkey on billing_accounts",
    ],
    [
      "a check that a person may call",
      "grant execute on function public.billing_schema_differences() to authenticated",
      "execute of billing_schema_differences()",
    ],
    [
      "a check that the server may not call",
      "revoke execute on function public.billing_schema_differences() from service_role",
      "execute of billing_schema_differences()",
    ],
    ["a right to maintain", "grant maintain on public.usage_ledger to service_role", "grants of usage_ledger to service_role"],
    ["a dropped index", "drop index public.usage_ledger_user_id_idx", "index usage_ledger_user_id_idx on usage_ledger"],
  ])("finds %s", async (_name, change, item) => {
    expect((await differencesAfter(change)).map((difference) => difference.item)).toEqual([item]);
    expect(await readDifferences(postgres)).toEqual([]);
  });

  it("finds foreign keys that are off in the table of the organizations", async () => {
    const items = (await differencesAfter("alter table public.tenants disable trigger all")).map(({ item }) => item);
    expect(items).toEqual(
      ["billing_accounts", "billing_customers", "credit_grants", "usage_ledger", "usage_reservations"].map(
        (table) => `constraint ${table}_tenant_id_fkey on ${table}`,
      ),
    );
  });

  it("accepts any owner, when it is the same for everything", async () => {
    const { rows } = await postgres.query<{ change: string }>(`
      select format('alter %s owner to postgres', object) as change
      from (
        select 'table ' || oid::regclass as object from pg_class
          where relnamespace = 'public'::regnamespace and relkind = 'r' and relname ~ '^(billing|usage|credit)_'
        union all
        select 'function ' || oid::regprocedure from pg_proc
          where pronamespace = 'public'::regnamespace and proname ~ '(billing|usage|credits|subscription|require_tenant_workspace)'
      ) o
    `);
    expect(rows).toHaveLength(OBJECTS.length);
    expect(await differencesAfter(rows.map(({ change }) => change).join(";"))).toEqual([]);
  });

  it("allows an index that is not unique", async () => {
    expect(await differencesAfter("create index by_feature on public.usage_ledger (tenant_id, feature)")).toEqual([]);
  });
});
