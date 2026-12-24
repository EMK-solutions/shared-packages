import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createExistingTables, installAccounts } from "../testing/install";
import { actingAs, createTestDatabase, createUser, grantNewObjectsAutomatically, type TestDatabase } from "@emk/sql-tools/testing/test-database";

const INSUFFICIENT_PRIVILEGE = "42501";
const TABLES = ["tenants", "tenant_members", "workspaces", "workspace_members"];

interface Account {
  person: string;
  tenant: string;
  workspace: string;
}

/** The person who tries to write is `own.person`: owner and workspace admin there, member and guest in `joined`, nothing in `foreign`. */
interface Accounts {
  own: Account;
  joined: Account;
  foreign: Account;
}

interface Write {
  name: string;
  table: string;
  sql: string;
  values: (accounts: Accounts) => string[];
}

/** Each statement is right and changes one row, so only a missing right can stop it. */
const WRITES: Write[] = [
  { name: "create an organization", table: "tenants", sql: "insert into public.tenants (name) values ('New')", values: () => [] },
  {
    name: "rename the own organization",
    table: "tenants",
    sql: "update public.tenants set name = 'New' where id = $1",
    values: ({ own }) => [own.tenant],
  },
  {
    name: "delete the own organization",
    table: "tenants",
    sql: "delete from public.tenants where id = $1",
    values: ({ own }) => [own.tenant],
  },
  {
    name: "lock the own organization",
    table: "tenants",
    sql: "select * from public.tenants where id = $1 for update",
    values: ({ own }) => [own.tenant],
  },
  {
    name: "add oneself to another organization",
    table: "tenant_members",
    sql: "insert into public.tenant_members (tenant_id, user_id, role) values ($1, $2, 'owner')",
    values: ({ own, foreign }) => [foreign.tenant, own.person],
  },
  {
    name: "raise the own role in an organization",
    table: "tenant_members",
    sql: "update public.tenant_members set role = 'owner' where tenant_id = $1 and user_id = $2",
    values: ({ own, joined }) => [joined.tenant, own.person],
  },
  {
    name: "remove the owner of an organization",
    table: "tenant_members",
    sql: "delete from public.tenant_members where tenant_id = $1 and user_id = $2",
    values: ({ joined }) => [joined.tenant, joined.person],
  },
  {
    name: "lock the own membership of an organization",
    table: "tenant_members",
    sql: "select * from public.tenant_members where tenant_id = $1 and user_id = $2 for update",
    values: ({ own }) => [own.tenant, own.person],
  },
  {
    name: "create a workspace in the own organization",
    table: "workspaces",
    sql: "insert into public.workspaces (tenant_id, name) values ($1, 'New')",
    values: ({ own }) => [own.tenant],
  },
  {
    name: "move a workspace to another organization",
    table: "workspaces",
    sql: "update public.workspaces set tenant_id = $1 where id = $2",
    values: ({ own, foreign }) => [foreign.tenant, own.workspace],
  },
  {
    name: "delete the own workspace",
    table: "workspaces",
    sql: "delete from public.workspaces where id = $1",
    values: ({ own }) => [own.workspace],
  },
  {
    name: "lock the own workspace",
    table: "workspaces",
    sql: "select * from public.workspaces where id = $1 for update",
    values: ({ own }) => [own.workspace],
  },
  {
    name: "add oneself to another workspace",
    table: "workspace_members",
    sql: "insert into public.workspace_members (workspace_id, user_id, role) values ($1, $2, 'admin')",
    values: ({ own, foreign }) => [foreign.workspace, own.person],
  },
  {
    name: "raise the own role in a workspace",
    table: "workspace_members",
    sql: "update public.workspace_members set role = 'admin' where workspace_id = $1 and user_id = $2",
    values: ({ own, joined }) => [joined.workspace, own.person],
  },
  {
    name: "remove the admin of a workspace",
    table: "workspace_members",
    sql: "delete from public.workspace_members where workspace_id = $1 and user_id = $2",
    values: ({ joined }) => [joined.workspace, joined.person],
  },
  {
    name: "lock the own membership of a workspace",
    table: "workspace_members",
    sql: "select * from public.workspace_members where workspace_id = $1 and user_id = $2 for update",
    values: ({ own }) => [own.workspace, own.person],
  },
];

/** Row security does not stop `truncate`, so only the grants do. service_role does not need it. */
const TRUNCATES: Write[] = TABLES.map((table) => ({
  name: `empty ${table}`,
  table,
  sql: `truncate public.${table} cascade`,
  values: () => [],
}));

const DATABASES: { state: string; prepare: (migrator: pg.Client) => Promise<void> }[] = [
  { state: "a new database", prepare: async () => {} },
  {
    state: "existing tables of an app with automatic grants",
    prepare: async (migrator) => {
      await grantNewObjectsAutomatically(migrator);
      await createExistingTables(migrator);
    },
  },
];

describe.each(DATABASES)("on $state", ({ prepare }) => {
  let database: TestDatabase;
  let postgres: pg.Client;
  let migrator: pg.Client;
  let accounts: Accounts;

  async function createAccount(): Promise<Account> {
    const person = await createUser(migrator);
    const { rows } = await migrator.query<{ workspace_id: string; tenant_id: string }>(
      "select * from public.ensure_personal_workspace($1)",
      [person],
    );
    return { person, tenant: rows[0].tenant_id, workspace: rows[0].workspace_id };
  }

  beforeAll(async () => {
    database = await createTestDatabase();
    postgres = await database.connect();
    migrator = await database.connect("migrator");
    await prepare(migrator);
    await installAccounts(migrator);
    accounts = { own: await createAccount(), joined: await createAccount(), foreign: await createAccount() };
    const { own, joined } = accounts;
    await migrator.query("insert into public.tenant_members (tenant_id, user_id, role) values ($1, $2, 'member')", [
      joined.tenant,
      own.person,
    ]);
    await migrator.query("insert into public.workspace_members (workspace_id, user_id, role) values ($1, $2, 'guest')", [
      joined.workspace,
      own.person,
    ]);
  });
  afterAll(async () => {
    await database?.drop();
  });

  async function readRows(): Promise<unknown[][]> {
    const rows: unknown[][] = [];
    for (const table of TABLES) rows.push((await migrator.query(`select * from public.${table} t order by t::text`)).rows);
    return rows;
  }

  /** Runs one statement as this role, for good: nothing rolls it back. */
  async function writeForGood(role: "anon" | "authenticated", write: Write): Promise<void> {
    const claims = role === "anon" ? { role } : { role, sub: accounts.own.person };
    await postgres.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify(claims)]);
    await postgres.query(`set role ${role}`);
    try {
      await postgres.query(write.sql, write.values(accounts));
    } finally {
      await postgres.query("reset role");
      await postgres.query("reset request.jwt.claims");
    }
  }

  describe.each(["authenticated", "anon"] as const)("%s may not", (role) => {
    it.each([...WRITES, ...TRUNCATES])("$name", async (write) => {
      const before = await readRows();
      // The message too: a policy that refuses a row gives the same code, and here the right itself must be missing.
      await expect(writeForGood(role, write)).rejects.toMatchObject({
        code: INSUFFICIENT_PRIVILEGE,
        message: `permission denied for table ${write.table}`,
      });
      expect(await readRows()).toEqual(before);
    });
  });

  it.each(WRITES)("service_role may $name", async ({ sql, values }) => {
    const { rowCount } = await actingAs(postgres, "service_role", null, () => postgres.query(sql, values(accounts)));
    expect(rowCount).toBe(1);
  });
});
