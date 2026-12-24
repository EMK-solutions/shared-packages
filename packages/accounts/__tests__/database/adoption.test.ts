import type pg from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createExistingTables,
  installAccounts,
  installStatementByStatement,
  readDifferences,
  readGrants,
} from "../testing/install";
import { createTestDatabase, createUser, type TestDatabase } from "@emk/sql-tools/testing/test-database";

const TABLES = ["tenants", "tenant_members", "workspaces", "workspace_members"];

let database: TestDatabase;
let migrator: pg.Client;

/** An app that has the four tables, with two organizations in them. */
beforeEach(async () => {
  database = await createTestDatabase();
  migrator = await database.connect("migrator");
  await createExistingTables(migrator);
  for (const name of ["First", "Second"]) {
    const person = await createUser(migrator);
    await migrator.query(
      `with tenant as (insert into public.tenants (name) values ($1) returning id),
        workspace as (insert into public.workspaces (tenant_id, name, color) select id, $1, 'green' from tenant returning id),
        tenant_member as (insert into public.tenant_members (tenant_id, user_id, role) select id, $2, 'owner' from tenant)
      insert into public.workspace_members (workspace_id, user_id, role) select id, $2, 'admin' from workspace`,
      [name, person],
    );
  }
});
afterEach(() => database?.drop());

async function readRows(): Promise<Record<string, unknown[]>> {
  const rows: Record<string, unknown[]> = {};
  for (const table of TABLES) rows[table] = (await migrator.query(`select * from public.${table} t order by t::text`)).rows;
  return rows;
}

/** The oid of each object that the file may only compare. A new oid would mean that it was created again. */
async function readOids(): Promise<{ name: string; oid: number }[]> {
  const { rows } = await migrator.query<{ name: string; oid: number }>(`
    select relname::text as name, oid from pg_class where relnamespace = 'public'::regnamespace
    union all select conname, oid from pg_constraint where connamespace = 'public'::regnamespace
    union all select polname, oid from pg_policy
    union all select tgname, oid from pg_trigger where not tgisinternal
    union all select proname, oid from pg_proc where pronamespace = 'public'::regnamespace
      and proname in ('is_tenant_member', 'is_workspace_member', 'update_updated_at_column')
    order by 1, 2
  `);
  return rows;
}

async function readTableRights(role: string): Promise<string[]> {
  const { rows } = await migrator.query<{ right: string }>(
    `select distinct format('%s %s', table_name, lower(privilege_type)) as right
    from information_schema.role_table_grants where table_schema = 'public' and grantee = $1 order by 1`,
    [role],
  );
  return rows.map((row) => row.right);
}

async function newFunctions(): Promise<string[]> {
  const { rows } = await migrator.query<{ name: string }>(
    `select proname::text as name from pg_proc
    where proname in ('ensure_personal_workspace', 'accounts_schema_differences') order by 1`,
  );
  return rows.map((row) => row.name);
}

/** The items that the error of the file lists. */
async function itemsOfFailedInstall(): Promise<string[]> {
  const error = await installAccounts(migrator).then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(Error);
  const { message } = error as Error;
  expect(message).toContain("The account tables differ from @emk/accounts. Nothing was changed.");
  return [...message.matchAll(/^- (.*)$/gm)].map((match) => match[1]);
}

it("keeps the rows, the column of the app and every object", async () => {
  const [rows, oids] = [await readRows(), await readOids()];
  for (const table of TABLES) expect(rows[table]).toHaveLength(2);
  expect(rows.workspaces[0]).toMatchObject({ color: "green" });

  await installAccounts(migrator);
  expect(await readRows()).toEqual(rows);
  expect(await readOids()).toEqual(oids);
  expect(await newFunctions()).toEqual(["accounts_schema_differences", "ensure_personal_workspace"]);
  expect(await readDifferences(migrator)).toEqual([]);
});

it("takes the rights to write from authenticated", async () => {
  const rights = (...names: string[]): string[] => TABLES.flatMap((table) => names.map((name) => `${table} ${name}`)).sort();
  expect((await readTableRights("authenticated")).sort()).toEqual(rights("select", "insert", "update", "delete"));
  await installAccounts(migrator);
  expect(await readTableRights("authenticated")).toEqual(rights("select"));
  expect(await readDifferences(migrator)).toEqual([]);
});

const IS_TENANT_MEMBER = "create or replace function public.is_tenant_member(check_tenant_id uuid) returns boolean language sql stable security definer set search_path = public as";

describe("a difference stops the file and undoes it", () => {
  it.each<[name: string, change: string, item: string]>([
    ["a missing column", "alter table public.tenants drop column created_at", "column tenants.created_at"],
    ["another type", "alter table public.workspaces alter column name type varchar(80)", "column workspaces.name"],
    ["a missing default", "alter table public.tenants alter column id drop default", "column tenants.id"],
    ["a column that allows null", "alter table public.workspaces alter column tenant_id drop not null", "column workspaces.tenant_id"],
    [
      "a missing check",
      "alter table public.tenant_members drop constraint tenant_members_role_check",
      "constraint tenant_members_role_check on tenant_members",
    ],
    [
      "a changed check",
      `alter table public.workspace_members drop constraint workspace_members_role_check,
        add constraint workspace_members_role_check check (role in ('admin', 'member', 'guest', 'viewer'))`,
      "constraint workspace_members_role_check on workspace_members",
    ],
    [
      "a check that is not valid",
      `alter table public.tenant_members drop constraint tenant_members_role_check,
        add constraint tenant_members_role_check check (role in ('owner', 'admin', 'member')) not valid`,
      "constraint tenant_members_role_check on tenant_members",
    ],
    [
      "a foreign key without cascade",
      `alter table public.workspaces drop constraint workspaces_tenant_id_fkey,
        add constraint workspaces_tenant_id_fkey foreign key (tenant_id) references public.tenants (id)`,
      "constraint workspaces_tenant_id_fkey on workspaces",
    ],
    [
      "a missing index",
      "drop index public.workspace_members_user_id_idx",
      "index workspace_members_user_id_idx on workspace_members",
    ],
    [
      "a disabled trigger",
      "alter table public.tenants disable trigger set_tenants_updated_at",
      "trigger set_tenants_updated_at on tenants",
    ],
    ["row security off", "alter table public.workspaces disable row level security", "row security of workspaces"],
    [
      "a missing policy",
      'drop policy "Workspace members read workspaces" on public.workspaces',
      'policy "Workspace members read workspaces" on workspaces',
    ],
    [
      "a changed policy",
      'alter policy "Tenant members read tenants" on public.tenants using (true)',
      'policy "Tenant members read tenants" on tenants',
    ],
    [
      "an extra policy",
      'create policy "Owners rename" on public.tenants for update to authenticated using (public.is_tenant_member(id))',
      'policy "Owners rename" on tenants',
    ],
    [
      "a unique constraint on a column of the package",
      "alter table public.tenants add constraint tenants_name_key unique (name)",
      "constraint tenants_name_key on tenants",
    ],
    [
      "a unique index on a column of the package",
      "create unique index tenants_name_idx on public.tenants (name)",
      "index tenants_name_idx on tenants",
    ],
    [
      "a unique index on an expression with a column of the package",
      "create unique index tenants_name_idx on public.tenants (lower(name))",
      "index tenants_name_idx on tenants",
    ],
    [
      "a unique index that only includes the primary key",
      "create unique index tenants_name_idx on public.tenants (name) include (id)",
      "index tenants_name_idx on tenants",
    ],
    [
      "a unique constraint that only includes the primary key",
      "alter table public.tenants add constraint tenants_name_key unique (name) include (id)",
      "constraint tenants_name_key on tenants",
    ],
    [
      "a unique index with a column of the package only in its condition",
      "create unique index workspaces_color_idx on public.workspaces (color) where name = 'Workspace'",
      "index workspaces_color_idx on workspaces",
    ],
    [
      "a unique index on a function of the whole row",
      `create function public.label(public.tenants) returns text language sql immutable as 'select $1.name';
      create unique index tenants_label_idx on public.tenants (public.label(tenants))`,
      "index tenants_label_idx on tenants",
    ],
    [
      "a unique index that a foreign key of the same table uses",
      `create unique index tenants_name_idx on public.tenants (name);
      alter table public.tenants add column parent_name text references public.tenants (name)`,
      "index tenants_name_idx on tenants",
    ],
    [
      "an exclusion on a column of the package",
      "alter table public.tenants add constraint tenants_name_excl exclude using btree (name with =)",
      "constraint tenants_name_excl on tenants",
    ],
    [
      "an exclusion on an expression with a column of the package",
      "alter table public.tenants add constraint tenants_name_excl exclude using btree (lower(name) with =)",
      "constraint tenants_name_excl on tenants",
    ],
    [
      "an exclusion with a column of the package only in its condition",
      `alter table public.workspaces add constraint workspaces_color_excl
        exclude using btree (color with =) where (name = 'Workspace')`,
      "constraint workspaces_color_excl on workspaces",
    ],
    [
      "a check on a column of the package",
      "alter table public.tenants add constraint tenants_name_check check (name <> '')",
      "constraint tenants_name_check on tenants",
    ],
    [
      "a check on the whole row",
      "alter table public.tenants add constraint tenants_row_check check (tenants is not null)",
      "constraint tenants_row_check on tenants",
    ],
    [
      "a foreign key with only columns of the package",
      `create table public.names (name text primary key);
      insert into public.names values ('First'), ('Second');
      alter table public.tenants add constraint tenants_name_fkey foreign key (name) references public.names (name)`,
      "constraint tenants_name_fkey on tenants",
    ],
    [
      "a foreign key that matches in full and has a column of the package",
      `create table public.teams (id uuid, workspace_id uuid, primary key (id, workspace_id));
      alter table public.workspaces add column team_id uuid, add constraint workspaces_team_fkey
        foreign key (team_id, id) references public.teams (id, workspace_id) match full not valid`,
      "constraint workspaces_team_fkey on workspaces",
    ],
    [
      "a required column of the app without a default",
      "alter table public.workspaces alter column color drop default",
      "column workspaces.color",
    ],
    ["another body of is_tenant_member", `${IS_TENANT_MEMBER} 'select true'`, "function is_tenant_member(uuid)"],
    [
      "is_tenant_member with the rights of the caller",
      "alter function public.is_tenant_member(uuid) security invoker",
      "function is_tenant_member(uuid)",
    ],
  ])("%s", async (_name, change, item) => {
    await migrator.query(change);
    const grants = await readGrants(migrator);
    expect(await itemsOfFailedInstall()).toEqual([item]);
    expect(await readGrants(migrator)).toEqual(grants);
    expect(await newFunctions()).toEqual([]);
  });
});

it("lists the differences when a helper function is missing", async () => {
  await migrator.query("drop function public.is_tenant_member(uuid) cascade");
  const grants = await readGrants(migrator);
  expect(await itemsOfFailedInstall()).toEqual([
    "execute of is_tenant_member(uuid)",
    "function is_tenant_member(uuid)",
    'policy "Tenant members read tenant members" on tenant_members',
    'policy "Tenant members read tenants" on tenants',
  ]);
  expect(await readGrants(migrator)).toEqual(grants);
});

it("does not say that nothing was changed when it ran without a transaction", async () => {
  await migrator.query("alter table public.tenants drop column created_at");
  const errors = await installStatementByStatement(migrator);
  expect(errors).toHaveLength(2);
  expect(errors[0]).toContain("Run this file in one transaction");
  expect(errors[1]).toContain("- column tenants.created_at\n");
  expect(errors[1]).toContain("The file did not run in one transaction, so what it changed stays.");
  expect(errors[1]).not.toContain("Nothing was changed");
  // It did change something.
  expect(await newFunctions()).toEqual(["accounts_schema_differences", "ensure_personal_workspace"]);
});

describe("an app may add", () => {
  it.each<[name: string, change: string]>([
    [
      "a unique index on its own column with a condition that includes a column of the package",
      `alter table public.tenants add column code text;
      create unique index tenants_code_idx on public.tenants (code) include (id) where code is not null`,
    ],
    [
      "a unique index on an expression of its own column that includes a column of the package",
      `alter table public.tenants add column code text;
      create unique index tenants_code_idx on public.tenants (lower(code)) include (id)`,
    ],
    ["a column that allows null", "alter table public.tenants add column note text"],
    [
      "a column with a default and a check",
      "alter table public.tenants add column size int not null default 1 check (size > 0)",
    ],
    [
      "a foreign key of its own column",
      `create table public.plans (id int primary key);
      alter table public.tenants add column plan_id int references public.plans (id)`,
    ],
    ["an index that is not unique", "create index tenants_name_idx on public.tenants (name)"],
    [
      "a unique rule that contains the primary key",
      "alter table public.workspaces add constraint workspaces_id_tenant_id_key unique (id, tenant_id)",
    ],
    [
      "a foreign key of its own column together with the primary key",
      `create table public.teams (id uuid primary key, workspace_id uuid not null, unique (id, workspace_id));
      alter table public.workspaces add column default_team_id uuid,
        add foreign key (default_team_id, id) references public.teams (id, workspace_id)`,
    ],
    [
      "a unique index on an expression with the primary key",
      "create unique index tenants_name_idx on public.tenants (lower(name), id)",
    ],
    [
      "a unique index on an expression with only its own columns",
      `alter table public.tenants add column code text;
      create unique index tenants_code_idx on public.tenants (lower(code)) where code <> ''`,
    ],
    [
      "unique rules on its own column that include a column of the package",
      `alter table public.tenants add column code text;
      create unique index tenants_code_idx on public.tenants (code) include (name);
      alter table public.tenants add constraint tenants_code_key unique (code) include (name)`,
    ],
    [
      "an exclusion on an expression with only its own columns",
      `alter table public.tenants add column code text,
        add constraint tenants_code_excl exclude using btree (lower(code) with =)`,
    ],
    [
      "a trigger",
      `create trigger app_trigger before insert on public.workspaces
        for each row execute function public.update_updated_at_column()`,
    ],
    [
      "a table that points to a workspace",
      "create table public.notes (workspace_id uuid not null references public.workspaces (id) on delete cascade)",
    ],
  ])("%s", async (_name, change) => {
    await migrator.query(change);
    await installAccounts(migrator);
    expect(await readDifferences(migrator)).toEqual([]);
    for (let person = 0; person < 2; person++) {
      await migrator.query("select * from public.ensure_personal_workspace($1)", [await createUser(migrator)]);
    }
  });
});

describe("after the installation, the difference function finds", () => {
  it.each<[name: string, change: string, item: string, actual: string]>([
    [
      "a right to insert",
      "grant insert on public.tenant_members to authenticated",
      "grants of tenant_members to authenticated",
      "SELECT, INSERT",
    ],
    ["a right to update one column", "grant update (name) on public.tenants to anon", "grants of tenants to anon", "UPDATE"],
    [
      "a right to create a workspace for anybody",
      "grant execute on function public.ensure_personal_workspace(uuid) to authenticated",
      "execute of ensure_personal_workspace(uuid)",
      "authenticated, service_role",
    ],
  ])("%s", async (_name, change, item, actual) => {
    await installAccounts(migrator);
    await migrator.query(change);
    expect(await readDifferences(migrator)).toEqual([expect.objectContaining({ item, actual })]);
  });
});
