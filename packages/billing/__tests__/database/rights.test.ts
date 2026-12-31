import {
  actingAs,
  createTestDatabase,
  errorCode,
  grantNewObjectsAutomatically,
  type TestDatabase,
} from "@emk/sql-tools/testing/test-database";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createOrganization,
  grant,
  installAccounts,
  installBilling,
  record,
  release,
  reserve,
  setDefaults,
  settle,
  type Organization,
} from "../testing/billing-database";

const INSUFFICIENT_PRIVILEGE = "42501";
const ROLES = ["anon", "authenticated", "service_role"] as const;
type Role = (typeof ROLES)[number];

/** A column of each table, for the update. */
const TABLES = {
  billing_defaults: "monthly_credits",
  billing_accounts: "monthly_credits",
  credit_grants: "credits",
  usage_reservations: "credits",
  usage_ledger: "credits",
  billing_customers: "status",
};
const STATEMENTS = Object.entries(TABLES).flatMap(([table, column]) => [
  { table, right: "select", sql: `select * from public.${table}` },
  { table, right: "insert", sql: `insert into public.${table} default values` },
  { table, right: "update", sql: `update public.${table} set ${column} = 1` },
  { table, right: "delete", sql: `delete from public.${table}` },
  { table, right: "truncate", sql: `truncate public.${table}` },
]);

/** All functions of the schema `public` that the role may execute, those of the account tables included. */
const EXECUTABLE: Record<Role, string[]> = {
  anon: [],
  authenticated: ["is_tenant_member", "is_workspace_member", "subscription_summary", "usage_summary"],
  service_role: [
    "accounts_schema_differences",
    "apply_subscription",
    "billing_customers_after",
    "billing_schema_differences",
    "ensure_personal_workspace",
    "find_billing_customer",
    "grant_credits",
    "is_tenant_member",
    "is_workspace_member",
    "record_usage",
    "release_usage",
    "replace_billing_customer",
    "reserve_usage",
    "save_billing_customer",
    "set_billing_account",
    "set_billing_defaults",
    "settle_usage",
    "start_subscription_sync",
    "withdraw_credits",
  ],
};

describe.each([
  ["a database without automatic grants", false],
  ["a database with automatic grants", true],
])("on %s", (_name, hasAutomaticGrants) => {
  let database: TestDatabase;
  let postgres: pg.Client;
  let organization: Organization;

  beforeAll(async () => {
    database = await createTestDatabase();
    postgres = await database.connect();
    const migrator = await database.connect("migrator");
    if (hasAutomaticGrants) await grantNewObjectsAutomatically(migrator);
    await installAccounts(migrator);
    await installBilling(migrator);
    await setDefaults(migrator, 100, "stop");
    organization = await createOrganization(migrator);
    // A row in every table.
    await grant(migrator, organization.organizationId, { key: "gift", credits: 5 });
    await record(migrator, organization, { key: "done", credits: 5 });
    await reserve(migrator, organization, { key: "open", credits: 5 });
    await migrator.query("select public.save_billing_customer($1, 'cus_1')", [organization.organizationId]);
  });
  afterAll(() => database?.drop());

  /** `authenticated` is the owner of the organization. */
  const as = <T>(role: Role, work: () => Promise<T>): Promise<T> =>
    actingAs(postgres, role, role === "authenticated" ? organization.userId : null, work);

  describe.each(ROLES)("%s", (role) => {
    it.each(STATEMENTS)("$right $table", async ({ table, right, sql }) => {
      const run = as(role, () => postgres.query(sql));
      if (role === "service_role" && right === "select") {
        expect((await run).rowCount).toBe(1);
      } else {
        // The message too: a policy that refuses a row gives the same code, and here the right itself must be missing.
        await expect(run).rejects.toMatchObject({
          code: INSUFFICIENT_PRIVILEGE,
          message: `permission denied for table ${table}`,
        });
      }
    });

    it("executes only its functions", async () => {
      const { rows } = await postgres.query<{ name: string }>(
        `select proname as name from pg_proc
          where pronamespace = 'public'::regnamespace and prorettype <> 'trigger'::regtype
            and has_function_privilege($1, oid, 'execute')
          order by proname`,
        [role],
      );
      expect(rows.map(({ name }) => name)).toEqual(EXECUTABLE[role]);
    });
  });

  it("lets service_role do every step of an operation", async () => {
    const { organizationId } = organization;
    await as("service_role", async () => {
      await setDefaults(postgres, 200, "warn");
      await postgres.query("select public.set_billing_account($1, 300, 'stop')", [organizationId]);
      expect(await grant(postgres, organizationId, { key: "more", credits: 10 })).toBe(true);
      expect(await reserve(postgres, organization, { key: "a", credits: 20 })).toEqual({ isReserved: true, creditsLeft: 285 });
      expect(await settle(postgres, organizationId, { key: "a", credits: 15 })).toBe(290);
      await release(postgres, organizationId, "open");
      expect(await record(postgres, organization, { key: "b", credits: 5 })).toBe(290);
      expect((await postgres.query("select * from public.billing_schema_differences()")).rows).toEqual([]);
    });
  });

  it("lets a member read only the summary", async () => {
    const read = (): Promise<pg.QueryResult> => postgres.query("select * from public.usage_summary($1)", [organization.organizationId]);
    expect((await as("authenticated", read)).rows).toMatchObject([{ used_credits: "5", reserved_credits: "5", credits_left: "95" }]);
    expect(await errorCode(as("anon", read))).toBe(INSUFFICIENT_PRIVILEGE);
  });
});
