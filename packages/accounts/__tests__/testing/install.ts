import { readFileSync } from "node:fs";
import type pg from "pg";

/** One row of `accounts_schema_differences()`. */
export interface SchemaDifference {
  item: string;
  expected: string | null;
  actual: string | null;
}

/** The text of the released file. */
export function readAccountsSql(): string {
  return readFileSync(new URL("../../sql/0001_accounts.sql", import.meta.url), "utf8");
}

/** Runs the released file in one transaction, as the Supabase CLI does. Rolls back on an error and throws it. */
export async function installAccounts(migrator: pg.Client, sql: string = readAccountsSql()): Promise<void> {
  await migrator.query("begin");
  try {
    await migrator.query(sql);
    await migrator.query("commit");
  } catch (error) {
    await migrator.query("rollback");
    throw error;
  }
}

/** The statements of a file. Knows `--` comments and dollar quotes, not other quotes with a semicolon. */
export function splitStatements(sql: string): string[] {
  const statements: string[] = [];
  let start = 0;
  let quote: string | null = null;
  for (const { 0: token, index } of sql.matchAll(/--.*|\$\w*\$|;/g)) {
    if (quote !== null) {
      if (token === quote) quote = null;
    } else if (token.startsWith("$")) {
      quote = token;
    } else if (token === ";") {
      statements.push(sql.slice(start, index + 1).trim());
      start = index + 1;
    }
  }
  return statements;
}

/**
 * Runs the released file as a client does that opens no transaction and goes on after an error.
 * Returns the messages of all errors.
 */
export async function installStatementByStatement(migrator: pg.Client): Promise<string[]> {
  const errors: string[] = [];
  for (const statement of splitStatements(readAccountsSql())) {
    try {
      await migrator.query(statement);
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  return errors;
}

/** Creates the account tables as an app could have written them before this package. */
export async function createExistingTables(migrator: pg.Client): Promise<void> {
  await migrator.query(readFileSync(new URL("./existing-tables.sql", import.meta.url), "utf8"));
}

export async function readDifferences(client: pg.Client): Promise<SchemaDifference[]> {
  return (await client.query<SchemaDifference>("select * from public.accounts_schema_differences()")).rows;
}

/** The rights on every table, column and function of the schema `public`, as Postgres stores them. */
export async function readGrants(client: pg.Client): Promise<{ object: string; rights: string | null }[]> {
  const { rows } = await client.query<{ object: string; rights: string | null }>(`
    select c.oid::regclass::text as object, c.relacl::text as rights
    from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
    union all
    select format('%s.%s', a.attrelid::regclass, a.attname), a.attacl::text
    from pg_attribute a join pg_class c on c.oid = a.attrelid
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and a.attacl is not null
    union all
    select p.oid::regprocedure::text, p.proacl::text
    from pg_proc p where p.pronamespace = 'public'::regnamespace
    order by 1
  `);
  return rows;
}

/** The names of all tables and functions of the schema `public`. */
export async function readObjects(client: pg.Client): Promise<string[]> {
  return (await readGrants(client)).map(({ object }) => object);
}
