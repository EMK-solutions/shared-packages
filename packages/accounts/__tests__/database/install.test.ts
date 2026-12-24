import type pg from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ORGANIZATION_ROLES, WORKSPACE_ROLES } from "../../core/roles";
import { installAccounts, readAccountsSql, readDifferences, readGrants, readObjects } from "../testing/install";
import {
  actingAs,
  createTestDatabase,
  createUser,
  errorCode,
  grantNewObjectsAutomatically,
  type TestDatabase,
} from "@emk/sql-tools/testing/test-database";

const DUPLICATE_FUNCTION = "42723";
const INSUFFICIENT_PRIVILEGE = "42501";
const TABLES = ["tenant_members", "tenants", "workspace_members", "workspaces"];
const FUNCTIONS = [
  "accounts_schema_differences()",
  "ensure_personal_workspace(uuid)",
  "is_tenant_member(uuid)",
  "is_workspace_member(uuid)",
  "update_updated_at_column()",
];

let database: TestDatabase;
let migrator: pg.Client;

beforeEach(async () => {
  database = await createTestDatabase();
  migrator = await database.connect("migrator");
});
afterEach(() => database?.drop());

async function functionOid(signature: string): Promise<number | null> {
  const { rows } = await migrator.query<{ oid: number | null }>("select to_regprocedure($1)::oid as oid", [signature]);
  return rows[0].oid;
}

async function expectInstalled(): Promise<void> {
  expect(await readDifferences(migrator)).toEqual([]);
  expect(await readObjects(migrator)).toEqual([...TABLES, ...FUNCTIONS].sort());
}

describe("on an empty database", () => {
  it("creates everything", async () => {
    await installAccounts(migrator);
    await expectInstalled();
  });

  it("takes back the rights that new objects get automatically", async () => {
    await grantNewObjectsAutomatically(migrator);
    await installAccounts(migrator);
    await expectInstalled();
  });

  it("accepts Windows line ends", async () => {
    await installAccounts(migrator, readAccountsSql().replaceAll("\n", "\r\n"));
    await expectInstalled();
  });
});

describe("on a database with a part of the objects", () => {
  it.each([[["tenants"]], [["tenants", "workspaces"]], [["tenants", "tenant_members", "workspace_members"]]])(
    "stops when only %j exist",
    async (tables) => {
      for (const table of tables) await migrator.query(`create table public.${table} (id uuid primary key)`);
      const before = await readGrants(migrator);
      await expect(installAccounts(migrator)).rejects.toThrow(`Only some account tables exist: ${tables.join(", ")}.`);
      expect(await readGrants(migrator)).toEqual(before);
    },
  );

  it("stops when a helper function exists without the tables", async () => {
    await migrator.query("create function public.is_workspace_member(uuid) returns boolean language sql as 'select true'");
    expect(await errorCode(installAccounts(migrator))).toBe(DUPLICATE_FUNCTION);
    expect(await readObjects(migrator)).toEqual(["is_workspace_member(uuid)"]);
  });

  it("keeps an update_updated_at_column that exists", async () => {
    await migrator.query(`create function public.update_updated_at_column() returns trigger language plpgsql
      as $$ BEGIN NEW.updated_at = NOW(); RETURN NEW; END; $$`);
    const before = await functionOid("public.update_updated_at_column()");
    await installAccounts(migrator);
    expect(await functionOid("public.update_updated_at_column()")).toBe(before);
    await expectInstalled();
  });

  it("stops when update_updated_at_column does something else", async () => {
    await migrator.query(`create function public.update_updated_at_column() returns trigger language plpgsql
      as $$ begin return new; end; $$`);
    await expect(installAccounts(migrator)).rejects.toThrow("- function update_updated_at_column()\n");
    expect(await readObjects(migrator)).toEqual(["update_updated_at_column()"]);
  });
});

it("stops outside a transaction", async () => {
  const sql = readAccountsSql();
  const second = sql.indexOf("do $transaction$");
  expect(second).toBeGreaterThan(0);
  await migrator.query(sql.slice(0, second));
  await expect(migrator.query(sql.slice(second))).rejects.toThrow("Run this file in one transaction");
  expect(await readObjects(migrator)).toEqual([]);
});

it("stops at a second run, and the data and the grants stay", async () => {
  await installAccounts(migrator);
  await migrator.query("select * from public.ensure_personal_workspace($1)", [await createUser(migrator)]);
  const readData = async (): Promise<unknown[]> =>
    (
      await migrator.query(`select to_jsonb(t) as tenant, to_jsonb(tm) as tenant_member, to_jsonb(w) as workspace, to_jsonb(wm) as workspace_member
        from public.tenants t, public.tenant_members tm, public.workspaces w, public.workspace_members wm`)
    ).rows;
  const [data, grants] = [await readData(), await readGrants(migrator)];
  expect(data).toHaveLength(1);

  expect(await errorCode(installAccounts(migrator))).toBe(DUPLICATE_FUNCTION);
  expect(await readData()).toEqual(data);
  expect(await readGrants(migrator)).toEqual(grants);
  await expectInstalled();
});

describe("accounts_schema_differences", () => {
  it("runs for service_role", async () => {
    await installAccounts(migrator);
    const postgres = await database.connect();
    expect(await actingAs(postgres, "service_role", null, () => readDifferences(postgres))).toEqual([]);
  });

  it.each(["anon", "authenticated"] as const)("does not run for %s", async (role) => {
    await grantNewObjectsAutomatically(migrator);
    await installAccounts(migrator);
    const postgres = await database.connect();
    expect(await errorCode(actingAs(postgres, role, null, () => readDifferences(postgres)))).toBe(INSUFFICIENT_PRIVILEGE);
  });
});

it.each(["tenants", "workspaces"])("sets updated_at when a row of %s changes", async (table) => {
  await installAccounts(migrator);
  await migrator.query("select * from public.ensure_personal_workspace($1)", [await createUser(migrator)]);
  // The trigger also replaces a time that the update sets, so the old time comes from an insert.
  const values = table === "tenants" ? "select 'Old', $1::timestamptz" : "select 'Old', $1::timestamptz, id from public.tenants";
  await migrator.query(`insert into public.${table} (name, updated_at${table === "tenants" ? "" : ", tenant_id"}) ${values}`, [
    "2000-01-01T00:00:00Z",
  ]);
  await migrator.query(`update public.${table} set name = 'New' where name = 'Old'`);
  const { rows } = await migrator.query(
    `select updated_at > now() - interval '1 minute' as recent from public.${table} where name = 'New'`,
  );
  expect(rows).toEqual([{ recent: true }]);
});

it.each([
  ["tenant_members", ORGANIZATION_ROLES],
  ["workspace_members", WORKSPACE_ROLES],
])("%s allows exactly the roles of the package", async (table, roles) => {
  await installAccounts(migrator);
  const { rows } = await migrator.query<{ definition: string }>(
    "select pg_get_constraintdef(oid) as definition from pg_constraint where conname = $1",
    [`${table}_role_check`],
  );
  expect(rows).toHaveLength(1);
  const allowed = [...rows[0].definition.matchAll(/'([^']*)'/g)].map((match) => match[1]);
  expect(allowed.sort()).toEqual([...roles].sort());
});
