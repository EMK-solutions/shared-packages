import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  actingAs,
  createTestDatabase,
  createUser,
  errorCode,
  grantNewObjectsAutomatically,
  type TestDatabase,
} from "@emk/sql-tools/testing/test-database";

const INSUFFICIENT_PRIVILEGE = "42501";
const UNDEFINED_TABLE = "42P01";

let database: TestDatabase;
let other: TestDatabase;
let postgres: pg.Client;
let migrator: pg.Client;

beforeAll(async () => {
  [database, other] = await Promise.all([createTestDatabase(), createTestDatabase()]);
  postgres = await database.connect();
  migrator = await database.connect("migrator");
});

afterAll(async () => {
  await Promise.all([database?.drop(), other?.drop()]);
});

async function currentPerson(): Promise<string | null> {
  const { rows } = await postgres.query<{ uid: string | null }>("select auth.uid() as uid");
  return rows[0].uid;
}

describe("migrator", () => {
  it("is no superuser, bypasses row security and creates roles", async () => {
    const { rows } = await migrator.query(
      "select current_user as name, rolsuper, rolbypassrls, rolcreaterole from pg_roles where rolname = current_user",
    );
    expect(rows).toEqual([{ name: "migrator", rolsuper: false, rolbypassrls: true, rolcreaterole: true }]);
  });

  it("cannot read as a superuser", async () => {
    expect(await errorCode(migrator.query("select * from pg_authid"))).toBe(INSUFFICIENT_PRIVILEGE);
    expect(await errorCode(postgres.query("select * from pg_authid"))).toBeNull();
  });

  it("creates tables that reference a person", async () => {
    await migrator.query("create table public.notes (user_id uuid references auth.users (id))");
    await migrator.query("insert into public.notes values ($1)", [await createUser(migrator)]);
    await migrator.query("drop table public.notes");
  });
});

describe("actingAs", () => {
  it("sets the role and the person, and only for its own work", async () => {
    const person = await createUser(postgres);
    expect(await actingAs(postgres, "authenticated", person, currentPerson)).toBe(person);
    expect(await actingAs(postgres, "anon", null, currentPerson)).toBeNull();
    expect(await currentPerson()).toBeNull();

    const { rows } = await actingAs(postgres, "service_role", null, () => postgres.query("select current_user as name"));
    expect(rows).toEqual([{ name: "service_role" }]);
  });

  it("leaves no row behind, also after an error", async () => {
    await postgres.query("create table public.kept (id int)");
    await postgres.query("grant select, insert on public.kept to authenticated");
    const insert = (): Promise<pg.QueryResult> => postgres.query("insert into public.kept values (1) returning id");

    expect((await actingAs(postgres, "authenticated", null, insert)).rows).toEqual([{ id: 1 }]);
    const failing = actingAs(postgres, "authenticated", null, async () => {
      await insert();
      throw new Error("stopped");
    });
    await expect(failing).rejects.toThrow("stopped");

    expect((await postgres.query("select * from public.kept")).rows).toEqual([]);
    expect((await postgres.query("select current_user as name")).rows).toEqual([{ name: "postgres" }]);
  });
});

it("reads the person from both forms of the claims", async () => {
  const person = await createUser(postgres);
  await postgres.query("begin");
  await postgres.query("select set_config('request.jwt.claim.sub', $1, true)", [person]);
  expect(await currentPerson()).toBe(person);
  await postgres.query("rollback");
  expect(await currentPerson()).toBeNull();
});

it("keeps the tables of two databases apart", async () => {
  await migrator.query("create table public.only_here (id int)");
  const elsewhere = await other.connect("migrator");
  expect(await errorCode(migrator.query("select * from public.only_here"))).toBeNull();
  expect(await errorCode(elsewhere.query("select * from public.only_here"))).toBe(UNDEFINED_TABLE);
});

it("grants new tables and functions automatically only after grantNewObjectsAutomatically", async () => {
  const owner = await other.connect("migrator");
  const superuser = await other.connect();
  const read = (table: string): Promise<string | null> =>
    errorCode(actingAs(superuser, "anon", null, () => superuser.query(`select * from public.${table}`)));

  await owner.query("create table public.before_grants (id int)");
  await grantNewObjectsAutomatically(owner);
  await owner.query("create table public.after_grants (id int)");
  await owner.query("create function public.answer() returns int language sql as 'select 42'");
  await owner.query("revoke execute on function public.answer() from public");

  expect(await read("before_grants")).toBe(INSUFFICIENT_PRIVILEGE);
  expect(await read("after_grants")).toBeNull();
  const { rows } = await actingAs(superuser, "anon", null, () => superuser.query("select public.answer() as answer"));
  expect(rows).toEqual([{ answer: 42 }]);
});

it("errorCode throws an error again that is not from Postgres", async () => {
  await expect(errorCode(Promise.reject(new Error("no database")))).rejects.toThrow("no database");
});
