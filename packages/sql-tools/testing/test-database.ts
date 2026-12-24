import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";

const TEMPLATE = "account_template";
const NAME_PREFIX = "emk_test_";
/** The same as in scripts/database/roles.sql. */
const MIGRATOR = "migrator";

export interface TestDatabase {
  /** `migrator` runs migrations. `postgres` is the superuser and can act as every role. Closed by `drop`. */
  connect(role?: "postgres" | "migrator"): Promise<pg.Client>;
  drop(): Promise<void>;
}

function serverUrl(): URL {
  const url = process.env.EMK_TEST_DATABASE_URL;
  if (!url) throw new Error("Run pnpm test:db");
  return new URL(url);
}

async function runAsSuperuser(statement: string): Promise<void> {
  const client = new pg.Client({ connectionString: serverUrl().href });
  await client.connect();
  try {
    await client.query(statement);
  } finally {
    await client.end();
  }
}

/** A new database `emk_test_<random>` from the template. Throws without EMK_TEST_DATABASE_URL: "Run pnpm test:db". */
export async function createTestDatabase(): Promise<TestDatabase> {
  const name = `${NAME_PREFIX}${randomUUID().replaceAll("-", "")}`;
  const clients: pg.Client[] = [];
  await runAsSuperuser(`create database ${name} template ${TEMPLATE}`);

  return {
    async connect(role: "postgres" | "migrator" = "postgres"): Promise<pg.Client> {
      const url = serverUrl();
      url.pathname = `/${name}`;
      if (role === "migrator") {
        url.username = MIGRATOR;
        url.password = MIGRATOR;
      }
      const client = new pg.Client({ connectionString: url.href });
      await client.connect();
      clients.push(client);
      return client;
    },
    async drop(): Promise<void> {
      await Promise.all(clients.map((client) => client.end()));
      await runAsSuperuser(`drop database ${name} with (force)`);
    },
  };
}

/** The texts of the released SQL files in `packages/<name>/sql/`, sorted by file name. */
export function readReleasedSql(name: string): string[] {
  const folder = new URL(`../../${name}/sql/`, import.meta.url);
  const files = readdirSync(folder).filter((file) => file.endsWith(".sql"));
  return files.sort().map((file) => readFileSync(new URL(file, folder), "utf8"));
}

/** Runs a file in one transaction, as the Supabase CLI does. Rolls back on an error and throws it. */
export async function installSql(migrator: pg.Client, sql: string): Promise<void> {
  await migrator.query("begin");
  try {
    await migrator.query(sql);
    await migrator.query("commit");
  } catch (error) {
    await migrator.query("rollback");
    throw error;
  }
}

/** Grants every new table and function to anon, authenticated and service_role, as many Supabase projects do. */
export async function grantNewObjectsAutomatically(migrator: pg.Client): Promise<void> {
  for (const objects of ["tables", "functions"]) {
    await migrator.query(
      `alter default privileges in schema public grant all on ${objects} to anon, authenticated, service_role`,
    );
  }
}

/**
 * Runs `work` in a transaction as this role and person, and rolls back.
 * Needs a client of `postgres` without an open transaction.
 */
export async function actingAs<T>(
  client: pg.Client,
  role: "anon" | "authenticated" | "service_role",
  userId: string | null,
  work: () => Promise<T>,
): Promise<T> {
  await client.query("begin");
  try {
    const claims = userId === null ? { role } : { role, sub: userId };
    await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
    await client.query(`set local role ${role}`);
    return await work();
  } finally {
    await client.query("rollback");
  }
}

/** A new person. Returns the id. */
export async function createUser(client: pg.Client): Promise<string> {
  const id = randomUUID();
  await client.query("insert into auth.users (id, email) values ($1, $2)", [id, `${id}@example.com`]);
  return id;
}

/** The SQLSTATE of the error, or null when `work` succeeds. Any error that is not from Postgres is thrown again. */
export async function errorCode(work: Promise<unknown>): Promise<string | null> {
  try {
    await work;
    return null;
  } catch (error) {
    if (error instanceof pg.DatabaseError && error.code !== undefined) return error.code;
    throw error;
  }
}
