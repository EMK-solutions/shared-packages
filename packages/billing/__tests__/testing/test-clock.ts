import type pg from "pg";

const SETTING = "emk_billing.test_now";
const TEST_NOW = "public.billing_test_now()";

/**
 * Lets a test choose the time of the billing functions and of new rows, with `setClock`.
 * The functions keep their text. Only `now()` in it is replaced, so `billing_schema_differences` reports them.
 */
export async function installTestClock(migrator: pg.Client): Promise<void> {
  await migrator.query(
    `create function ${TEST_NOW} returns timestamptz language sql stable as $$ select current_setting('${SETTING}')::timestamptz $$`,
  );
  const { rows } = await migrator.query<{ definition: string }>(`
    select pg_get_functiondef(oid) as definition from pg_proc
    where pronamespace = 'public'::regnamespace
      and proname in ('billing_balance', 'reserve_usage', 'record_usage', 'usage_summary') and prosrc like '%now()%'
  `);
  if (rows.length !== 4) throw new Error(`${rows.length} functions read the time, not 4.`);
  for (const { definition } of rows) await migrator.query(definition.replaceAll("now()", TEST_NOW));
  for (const table of ["credit_grants", "usage_reservations", "usage_ledger"]) {
    await migrator.query(`alter table public.${table} alter column created_at set default ${TEST_NOW}`);
  }
}

/** The time for this connection. Needs `installTestClock`. */
export async function setClock(client: pg.Client, time: string): Promise<void> {
  await client.query("select set_config($1, $2, false)", [SETTING, time]);
}
