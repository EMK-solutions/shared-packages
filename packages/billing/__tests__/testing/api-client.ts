import pg from "pg";
import type { BillingClient } from "../../server/billing-client";

/**
 * Calls a function by its name and the names of its parameters, as the Supabase API does. The values go to the
 * database and come back as JSON, so a bigint is a number. A function that returns a table answers a list.
 */
export function apiClient(client: pg.Client): BillingClient {
  return {
    async rpc(name, args = {}) {
      const names = Object.keys(args);
      const parameters = names.map((parameter, index) => `${pg.escapeIdentifier(parameter)} => $${index + 1}`).join(", ");
      const call = `public.${pg.escapeIdentifier(name)}(${parameters})`;
      try {
        const { rows } = await client.query<{ value: unknown }>(
          `select to_json(answer) as value from ${call} answer`,
          Object.values(args),
        );
        const { rows: functions } = await client.query<{ is_list: boolean }>(
          "select proretset as is_list from pg_proc where pronamespace = 'public'::regnamespace and proname = $1",
          [name],
        );
        const values = rows.map((row) => row.value);
        return { data: functions[0].is_list ? values : values[0], error: null };
      } catch (error) {
        if (error instanceof pg.DatabaseError) return { data: null, error: { code: error.code, message: error.message } };
        throw error;
      }
    },
  };
}
