import { randomUUID } from "node:crypto";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { installAccounts } from "../testing/install";
import { actingAs, createTestDatabase, createUser, errorCode, type TestDatabase } from "@emk/sql-tools/testing/test-database";

const INSUFFICIENT_PRIVILEGE = "42501";

/** The column of each table that says to which organization or workspace a row belongs. */
const KEYS = { tenants: "id", tenant_members: "tenant_id", workspaces: "id", workspace_members: "workspace_id" } as const;
type Table = keyof typeof KEYS;
const TABLES = Object.keys(KEYS) as Table[];

type AccountRow = Record<string, unknown>;
type Rows = Record<Table, string[]>;
const NOTHING: Rows = { tenants: [], tenant_members: [], workspaces: [], workspace_members: [] };

interface Account {
  person: string;
  tenant: string;
  workspace: string;
}

let database: TestDatabase;
let postgres: pg.Client;
let migrator: pg.Client;
/** A and B have a personal workspace each. */
let a: Account;
let b: Account;
/** C is only a member of A's organization, D only a guest of A's workspace, E neither. */
let c: string;
let d: string;
let e: string;

async function createAccount(): Promise<Account> {
  const person = await createUser(migrator);
  const { rows } = await migrator.query<{ workspace_id: string; tenant_id: string }>(
    "select * from public.ensure_personal_workspace($1)",
    [person],
  );
  return { person, tenant: rows[0].tenant_id, workspace: rows[0].workspace_id };
}

async function joinTenant(tenant: string, person: string): Promise<void> {
  await migrator.query("insert into public.tenant_members (tenant_id, user_id, role) values ($1, $2, 'member')", [tenant, person]);
}

async function joinWorkspace(workspace: string, person: string): Promise<void> {
  await migrator.query("insert into public.workspace_members (workspace_id, user_id, role) values ($1, $2, 'guest')", [
    workspace,
    person,
  ]);
}

beforeAll(async () => {
  database = await createTestDatabase();
  postgres = await database.connect();
  migrator = await database.connect("migrator");
  await installAccounts(migrator);
  a = await createAccount();
  b = await createAccount();
  [c, d, e] = [await createUser(migrator), await createUser(migrator), await createUser(migrator)];
  await joinTenant(a.tenant, c);
  await joinWorkspace(a.workspace, d);
});
afterAll(async () => {
  await database?.drop();
});

function names(table: Table, rows: AccountRow[]): string[] {
  return rows.map((row) => [row[KEYS[table]], row.user_id].filter(Boolean).join(" ")).sort();
}

/** Everything that the current role and person read. Each row as its key, with the person in a member table. */
async function readAll(): Promise<Rows> {
  const found: Rows = { ...NOTHING };
  for (const table of TABLES) found[table] = names(table, (await postgres.query<AccountRow>(`select * from public.${table}`)).rows);
  return found;
}

const readAs = (person: string | null): Promise<Rows> => actingAs(postgres, "authenticated", person, readAll);

/** The rows of A's organization and of A's workspace. */
const tenantOfA = (): Partial<Rows> => ({ tenants: [a.tenant], tenant_members: [`${a.tenant} ${a.person}`, `${a.tenant} ${c}`].sort() });
const workspaceOfA = (): Partial<Rows> => ({
  workspaces: [a.workspace],
  workspace_members: [`${a.workspace} ${a.person}`, `${a.workspace} ${d}`].sort(),
});

describe("a signed-in person reads", () => {
  it("exactly the own organization and workspace", async () => {
    expect(await readAs(a.person)).toEqual({ ...tenantOfA(), ...workspaceOfA() });
    expect(await readAs(b.person)).toEqual({
      tenants: [b.tenant],
      tenant_members: [`${b.tenant} ${b.person}`],
      workspaces: [b.workspace],
      workspace_members: [`${b.workspace} ${b.person}`],
    });
  });

  it.each(TABLES)("no row of %s of another person by its id", async (table) => {
    const id = (account: Account): string => (table.startsWith("tenant") ? account.tenant : account.workspace);
    const query = `select * from public.${table} where ${KEYS[table]} = $1`;
    const countAs = (role: "authenticated" | "service_role", key: string): Promise<number | null> =>
      actingAs(postgres, role, a.person, async () => (await postgres.query(query, [key])).rowCount);
    expect(await countAs("service_role", id(b))).toBe(1);
    expect(await countAs("authenticated", id(b))).toBe(0);
    expect(await countAs("authenticated", id(a))).toBe(table.endsWith("members") ? 2 : 1);
  });

  it("the organization and not the workspace, as a member of the organization only", async () => {
    expect(await readAs(c)).toEqual({ ...NOTHING, ...tenantOfA() });
  });

  it("the workspace and not the organization, as a guest of the workspace only", async () => {
    expect(await readAs(d)).toEqual({ ...NOTHING, ...workspaceOfA() });
  });

  it("nothing without a membership", async () => {
    expect(await readAs(e)).toEqual(NOTHING);
  });

  it("nothing any more in the next statement after the removal", async () => {
    const person = await createUser(migrator);
    await joinTenant(b.tenant, person);
    await joinWorkspace(b.workspace, person);
    await actingAs(postgres, "authenticated", person, async () => {
      expect(await readAll()).toMatchObject({ tenants: [b.tenant], workspaces: [b.workspace] });
      await migrator.query("delete from public.tenant_members where user_id = $1", [person]);
      await migrator.query("delete from public.workspace_members where user_id = $1", [person]);
      expect(await readAll()).toEqual(NOTHING);
    });
  });
});

it("a call without a person reads nothing", async () => {
  expect(await readAs(null)).toEqual(NOTHING);
});

it.each(TABLES)("anon may not read %s", async (table) => {
  const read = actingAs(postgres, "anon", null, () => postgres.query(`select * from public.${table}`));
  expect(await errorCode(read)).toBe(INSUFFICIENT_PRIVILEGE);
});

// The policy of a member table asks about the same table. Without "security definer" that never ends (42P17).
it.each(["tenant_members", "workspace_members"])("the policy of %s does not call itself", async (table) => {
  const read = actingAs(postgres, "authenticated", a.person, () => postgres.query(`select * from public.${table}`));
  expect(await errorCode(read)).toBeNull();
});

describe.each(["is_tenant_member", "is_workspace_member"])("%s", (name) => {
  const id = (account: Account): string => (name === "is_tenant_member" ? account.tenant : account.workspace);

  async function ask(person: string | null, key: string | null): Promise<boolean> {
    return actingAs(postgres, "authenticated", person, async () => {
      const { rows } = await postgres.query<{ answer: boolean }>(`select public.${name}($1) as answer`, [key]);
      return rows[0].answer;
    });
  }

  it("is true only for the own id", async () => {
    expect(await ask(a.person, id(a))).toBe(true);
    expect(await ask(a.person, id(b))).toBe(false);
    expect(await ask(a.person, randomUUID())).toBe(false);
    expect(await ask(a.person, null)).toBe(false);
    expect(await ask(null, id(a))).toBe(false);
  });
});
