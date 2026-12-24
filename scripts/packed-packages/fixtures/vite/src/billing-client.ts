// The build checks here that a Supabase client fits the server functions, with and without generated types.
import type { BillingClient } from "@emk/billing/server/billing-client";
import { settleUsage } from "@emk/billing/server/operations";
import { readUsageSummary } from "@emk/billing/server/read-summary";
import type { SupabaseClient } from "@supabase/supabase-js";

type None = { [_ in never]: never };

/** Written as the Supabase CLI generates it. `NoParameters` is what a function without parameters has. */
type Database<NoParameters> = {
  __InternalSupabase: { PostgrestVersion: "13.0.5" };
  public: {
    Tables: {
      billing_defaults: {
        Row: { monthly_credits: number };
        Insert: { monthly_credits: number };
        Update: { monthly_credits?: number };
        Relationships: [];
      };
    };
    Views: None;
    Functions: {
      billing_schema_differences: { Args: NoParameters; Returns: { item: string }[] };
      settle_usage: {
        Args: { p_cost_micros: number; p_credits: number; p_details: string; p_operation_key: string; p_tenant_id: string };
        Returns: number;
      };
      usage_summary: { Args: { p_tenant_id: string }; Returns: { credits_left: number; on_limit: string }[] };
    };
    Enums: None;
    CompositeTypes: None;
  };
};

/** Generators write "no parameters" in both ways. */
type TypedClient = SupabaseClient<Database<Record<PropertyKey, never>>>;
type OtherTypedClient = SupabaseClient<Database<never>>;

/** Does not compile when one of them is no `BillingClient`. */
export const asBillingClients = (clients: [SupabaseClient, TypedClient, OtherTypedClient]): BillingClient[] => clients;

export async function settleAndRead(client: TypedClient): Promise<string[]> {
  const operation = { organizationId: "a", operationKey: "b" };
  const answers = [await settleUsage(client, { ...operation, credits: 1, costMicros: null }), await readUsageSummary(client, "a")];
  return answers.map(({ kind }) => kind);
}

/** Shows that the client knows the types above. Without them, the credits would be `any`. */
export async function readCredits(client: TypedClient): Promise<number | undefined> {
  const { data } = await client.rpc("usage_summary", { p_tenant_id: "a" });
  // @ts-expect-error There is no such column.
  void data?.[0]?.no_column;
  return data?.[0]?.credits_left;
}
