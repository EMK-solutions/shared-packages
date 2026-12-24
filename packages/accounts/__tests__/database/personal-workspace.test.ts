import { randomUUID } from "node:crypto";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { installAccounts, readDifferences } from "../testing/install";
import { actingAs, createTestDatabase, createUser, errorCode, type TestDatabase } from "@emk/sql-tools/testing/test-database";

const INSUFFICIENT_PRIVILEGE = "42501";
const NULL_NOT_ALLOWED = "22004";
const FOREIGN_KEY_VIOLATION = "23503";

interface PersonalWorkspace {
  workspace_id: string;
  tenant_id: string;
  is_new: boolean;
}

let database: TestDatabase;
let postgres: pg.Client;
let migrator: pg.Client;

beforeAll(async () => {
  database = await createTestDatabase();
  postgres = await database.connect();
  migrator = await database.connect("migrator");
  await installAccounts(migrator);
});
afterAll(async () => {
  await database?.drop();
});

async function ensureWorkspace(userId: string | null, client: pg.Client = migrator): Promise<PersonalWorkspace> {
  const { rows } = await client.query<PersonalWorkspace>("select * from public.ensure_personal_workspace($1)", [userId]);
  expect(rows).toHaveLength(1);
  return rows[0];
}

async function countOf(table: "tenants" | "workspaces"): Promise<number> {
  return (await migrator.query<{ count: number }>(`select count(*)::int as count from public.${table}`)).rows[0].count;
}

async function createTenant(): Promise<string> {
  return (await migrator.query<{ id: string }>("insert into public.tenants (name) values ('Example') returning id")).rows[0].id;
}

/** A workspace with this person as a member. */
async function createWorkspace(tenantId: string, userId: string, createdAt: string, id: string = randomUUID()): Promise<string> {
  await migrator.query("insert into public.workspaces (id, tenant_id, name, created_at) values ($1, $2, 'Example', $3)", [
    id,
    tenantId,
    createdAt,
  ]);
  await migrator.query("insert into public.workspace_members (workspace_id, user_id, role) values ($1, $2, 'member')", [id, userId]);
  return id;
}

describe("ensure_personal_workspace", () => {
  it("creates one organization and one workspace for a new person, and finds them again", async () => {
    const person = await createUser(migrator);
    const created = await ensureWorkspace(person);
    expect(created.is_new).toBe(true);

    const { rows } = await migrator.query(
      `select t.id as tenant_id, t.name as tenant, tm.role as tenant_role, w.id as workspace_id, w.name as workspace, wm.role as workspace_role
      from public.tenant_members tm
      join public.tenants t on t.id = tm.tenant_id
      join public.workspaces w on w.tenant_id = t.id
      join public.workspace_members wm on wm.workspace_id = w.id and wm.user_id = tm.user_id
      where tm.user_id = $1`,
      [person],
    );
    expect(rows).toEqual([
      {
        tenant_id: created.tenant_id,
        tenant: "Personal",
        tenant_role: "owner",
        workspace_id: created.workspace_id,
        workspace: "Workspace",
        workspace_role: "admin",
      },
    ]);

    const before = [await countOf("tenants"), await countOf("workspaces")];
    expect(await ensureWorkspace(person)).toEqual({ ...created, is_new: false });
    expect([await countOf("tenants"), await countOf("workspaces")]).toEqual(before);
  });

  it("returns the oldest of several workspaces", async () => {
    const [person, tenant] = [await createUser(migrator), await createTenant()];
    await createWorkspace(tenant, person, "2002-01-01T00:00:00Z");
    const oldest = await createWorkspace(tenant, person, "2001-01-01T00:00:00Z");
    await createWorkspace(tenant, person, "2003-01-01T00:00:00Z");
    expect(await ensureWorkspace(person)).toEqual({ workspace_id: oldest, tenant_id: tenant, is_new: false });
  });

  it("returns the smaller id when two workspaces are equally old", async () => {
    const [person, tenant] = [await createUser(migrator), await createTenant()];
    const [smaller, larger] = [randomUUID(), randomUUID()].sort();
    await createWorkspace(tenant, person, "2001-01-01T00:00:00Z", larger);
    await createWorkspace(tenant, person, "2001-01-01T00:00:00Z", smaller);
    expect((await ensureWorkspace(person)).workspace_id).toBe(smaller);
  });

  it("returns the workspace of another person to its guest, and creates nothing", async () => {
    const own = await ensureWorkspace(await createUser(migrator));
    const guest = await createUser(migrator);
    await migrator.query("insert into public.workspace_members (workspace_id, user_id, role) values ($1, $2, 'guest')", [
      own.workspace_id,
      guest,
    ]);
    const before = await countOf("tenants");
    expect(await ensureWorkspace(guest)).toEqual({ ...own, is_new: false });
    expect(await countOf("tenants")).toBe(before);
  });

  it("creates a new organization for a member of an organization who has no workspace", async () => {
    const [person, tenant] = [await createUser(migrator), await createTenant()];
    await migrator.query("insert into public.tenant_members (tenant_id, user_id, role) values ($1, $2, 'member')", [tenant, person]);
    const created = await ensureWorkspace(person);
    expect(created.is_new).toBe(true);
    expect(created.tenant_id).not.toBe(tenant);
  });

  it("refuses null and an unknown person, and creates nothing", async () => {
    const before = await countOf("tenants");
    expect(await errorCode(ensureWorkspace(null))).toBe(NULL_NOT_ALLOWED);
    expect(await errorCode(ensureWorkspace(randomUUID()))).toBe(FOREIGN_KEY_VIOLATION);
    expect(await countOf("tenants")).toBe(before);
  });

  it("can be called by service_role, and not by anon or authenticated", async () => {
    const person = await createUser(migrator);
    const callAs = (role: "anon" | "authenticated" | "service_role"): Promise<PersonalWorkspace> =>
      actingAs(postgres, role, role === "authenticated" ? person : null, () => ensureWorkspace(person, postgres));
    expect(await errorCode(callAs("anon"))).toBe(INSUFFICIENT_PRIVILEGE);
    expect(await errorCode(callAs("authenticated"))).toBe(INSUFFICIENT_PRIVILEGE);
    expect((await callAs("service_role")).is_new).toBe(true);
  });
});

describe("a wrapper of an app", () => {
  beforeAll(async () => {
    await migrator.query(`
      create table public.app_settings (
        workspace_id uuid not null references public.workspaces (id) on delete cascade,
        theme text not null check (theme <> 'broken')
      );
      create function public.ensure_personal_access(p_theme text) returns uuid
      language plpgsql
      security definer
      set search_path = ''
      as $$
      declare
        v_access record;
      begin
        if auth.uid() is null then
          raise exception 'not authenticated';
        end if;
        select * into v_access from public.ensure_personal_workspace(auth.uid());
        if v_access.is_new then
          insert into public.app_settings (workspace_id, theme) values (v_access.workspace_id, p_theme);
        end if;
        return v_access.workspace_id;
      end;
      $$;
      revoke all on function public.ensure_personal_access(text) from public, anon;
      grant execute on function public.ensure_personal_access(text) to authenticated, service_role;
    `);
  });

  /** Calls the wrapper as this signed-in person and commits. */
  async function signIn(person: string, theme: string): Promise<string> {
    await postgres.query("begin");
    try {
      await postgres.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: person })]);
      await postgres.query("set local role authenticated");
      const { rows } = await postgres.query<{ id: string }>("select public.ensure_personal_access($1) as id", [theme]);
      await postgres.query("commit");
      return rows[0].id;
    } catch (error) {
      await postgres.query("rollback");
      throw error;
    }
  }

  it("runs its setup once", async () => {
    const person = await createUser(migrator);
    const workspace = await signIn(person, "light");
    expect(await signIn(person, "dark")).toBe(workspace);
    const { rows } = await migrator.query("select theme from public.app_settings where workspace_id = $1", [workspace]);
    expect(rows).toEqual([{ theme: "light" }]);
  });

  it("undoes the organization and the workspace when its setup fails", async () => {
    const person = await createUser(migrator);
    const before = [await countOf("tenants"), await countOf("workspaces")];
    await expect(signIn(person, "broken")).rejects.toThrow("app_settings_theme_check");
    expect([await countOf("tenants"), await countOf("workspaces")]).toEqual(before);
    expect((await ensureWorkspace(person)).is_new).toBe(true);
  });
});

it("leaves no difference in the account tables", async () => {
  expect(await readDifferences(migrator)).toEqual([]);
});
