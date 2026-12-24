import { setTimeout as sleep } from "node:timers/promises";
import type pg from "pg";
import { afterEach, beforeEach, expect, it } from "vitest";
import { installAccounts } from "../testing/install";
import { createTestDatabase, createUser, errorCode, type TestDatabase } from "@emk/sql-tools/testing/test-database";

const FOREIGN_KEY_VIOLATION = "23503";
const LOG_INS = 20;
const WAIT_MILLISECONDS = 10_000;
/** The key is part of the contract: an app takes the same lock before it deletes an account. */
const LOCK_PERSON = "select pg_advisory_xact_lock(hashtext($1::text))";

interface PersonalWorkspace {
  workspace_id: string;
  tenant_id: string;
  is_new: boolean;
}

let database: TestDatabase;
let migrator: pg.Client;

beforeEach(async () => {
  database = await createTestDatabase();
  migrator = await database.connect("migrator");
  await installAccounts(migrator);
});
afterEach(() => database?.drop());

function connectMany(count: number, role?: "postgres" | "migrator"): Promise<pg.Client[]> {
  return Promise.all(Array.from({ length: count }, () => database.connect(role)));
}

async function ensureWorkspace(client: pg.Client, person: string): Promise<PersonalWorkspace> {
  return (await client.query<PersonalWorkspace>("select * from public.ensure_personal_workspace($1)", [person])).rows[0];
}

async function countRows(table: string): Promise<number> {
  return (await migrator.query<{ count: number }>(`select count(*)::int as count from public.${table}`)).rows[0].count;
}

/** The kinds of lock that the connections to this database wait for. */
async function readWaits(): Promise<string[]> {
  const { rows } = await migrator.query<{ locktype: string }>(`
    select locktype from pg_locks
    where not granted and database = (select oid from pg_database where datname = current_database())
    order by 1
  `);
  return rows.map((row) => row.locktype);
}

async function waitForWaits(count: number): Promise<string[]> {
  const end = performance.now() + WAIT_MILLISECONDS;
  for (;;) {
    const waits = await readWaits();
    if (waits.length === count) return waits;
    if (performance.now() > end) throw new Error(`${waits.length} connections wait for a lock, not ${count}.`);
    await sleep(10);
  }
}

/**
 * Runs all calls while nobody can write `table`, and lets them go on when every one waits. So all of them have started
 * before the first one ends, and without the lock on the person each would create a workspace.
 */
async function runTogether<T>(table: string, calls: (() => Promise<T>)[]): Promise<T[]> {
  await migrator.query("begin");
  await migrator.query(`lock table public.${table} in share mode`);
  const results = Promise.all(calls.map((call) => call()));
  await waitForWaits(calls.length);
  await migrator.query("commit");
  return results;
}

it("many log-ins of a new person create one workspace", async () => {
  const person = await createUser(migrator);
  const clients = await connectMany(LOG_INS, "migrator");
  const results = await runTogether("tenants", clients.map((client) => () => ensureWorkspace(client, person)));

  expect(results.filter((result) => result.is_new)).toHaveLength(1);
  expect(new Set(results.map((result) => `${result.tenant_id} ${result.workspace_id}`)).size).toBe(1);
  for (const table of ["tenants", "tenant_members", "workspaces", "workspace_members"]) expect(await countRows(table)).toBe(1);
});

it("the setup of a wrapper runs once, and every other log-in sees it at once", async () => {
  await migrator.query(`
    create table public.app_settings (workspace_id uuid not null references public.workspaces (id) on delete cascade);
    create function public.ensure_personal_access() returns table (workspace_id uuid, settings int)
    language plpgsql
    security definer
    set search_path = ''
    as $$
    declare
      v_access record;
    begin
      select * into v_access from public.ensure_personal_workspace(auth.uid());
      if v_access.is_new then
        insert into public.app_settings (workspace_id) values (v_access.workspace_id);
      end if;
      return query
        select v_access.workspace_id, count(*)::int from public.app_settings s where s.workspace_id = v_access.workspace_id;
    end;
    $$;
    revoke all on function public.ensure_personal_access() from public, anon;
    grant execute on function public.ensure_personal_access() to authenticated;
  `);
  const person = await createUser(migrator);
  const clients = await connectMany(LOG_INS);
  for (const client of clients) {
    await client.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: person })]);
    await client.query("set role authenticated");
  }
  const signIn = async (client: pg.Client): Promise<{ workspace_id: string; settings: number }> =>
    (await client.query<{ workspace_id: string; settings: number }>("select * from public.ensure_personal_access()")).rows[0];
  // The first log-in has created the workspace when it waits, so this also shows that the lock lasts until its end.
  const results = await runTogether("app_settings", clients.map((client) => () => signIn(client)));

  expect(new Set(results.map((result) => result.workspace_id)).size).toBe(1);
  expect(results.map((result) => result.settings)).toEqual(Array.from({ length: LOG_INS }, () => 1));
  expect(await countRows("app_settings")).toBe(1);
  expect(await countRows("tenants")).toBe(1);
});

it("a log-in waits for whoever holds the lock on the person, and another person does not", async () => {
  const [person, other] = [await createUser(migrator), await createUser(migrator)];
  const [holder, first, second] = await connectMany(3, "migrator");
  await holder.query("begin");
  await holder.query(LOCK_PERSON, [person]);
  const waiting = ensureWorkspace(first, person);
  expect(await waitForWaits(1)).toEqual(["advisory"]);

  expect((await ensureWorkspace(second, other)).is_new).toBe(true);
  expect(await readWaits()).toEqual(["advisory"]);

  await holder.query("commit");
  expect((await waiting).is_new).toBe(true);
});

it("the second log-in creates the workspace when the first one rolls back", async () => {
  const person = await createUser(migrator);
  const [first, second] = await connectMany(2, "migrator");
  await first.query("begin");
  const undone = await ensureWorkspace(first, person);
  expect(undone.is_new).toBe(true);
  const waiting = ensureWorkspace(second, person);
  expect(await waitForWaits(1)).toEqual(["advisory"]);

  await first.query("rollback");
  const created = await waiting;
  expect(created.is_new).toBe(true);
  expect(created.workspace_id).not.toBe(undone.workspace_id);
  expect(await countRows("tenants")).toBe(1);
});

it("a log-in fails and leaves nothing when the person is deleted meanwhile", async () => {
  const person = await createUser(migrator);
  const [deletion, logIn] = await connectMany(2, "migrator");
  await deletion.query("begin");
  await deletion.query(LOCK_PERSON, [person]);
  await deletion.query("delete from auth.users where id = $1", [person]);
  const refused = errorCode(ensureWorkspace(logIn, person));
  expect(await waitForWaits(1)).toEqual(["advisory"]);

  await deletion.query("commit");
  expect(await refused).toBe(FOREIGN_KEY_VIOLATION);
  expect(await countRows("tenants")).toBe(0);
});
