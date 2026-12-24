/** The part of a Supabase client that is needed. A client with the generated types of a database fits too. */
export interface BillingClient {
  rpc(
    name: string,
    // Optional, because it is so in a client with generated types, which otherwise would not fit.
    args?: Record<string, unknown>,
  ): PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>;
}

/**
 * `code`: the SQLSTATE, or a code of the Supabase API, which starts with PGRST. Null when no answer came or the
 * answer had another shape.
 */
export interface BillingFailure {
  kind: "failed";
  code: string | null;
}

export type Row = Record<string, unknown>;

function failed(code: string | null): BillingFailure {
  return { kind: "failed", code };
}

/** Calls a function of the database. `read` gives null for an answer with another shape. Never throws. */
export async function callBilling<T>(
  client: BillingClient,
  name: string,
  args: Record<string, unknown>,
  read: (data: unknown) => T | null,
): Promise<T | BillingFailure> {
  try {
    const { data, error } = await client.rpc(name, args);
    // Supabase gives an empty code when the request did not reach the server.
    if (error) return failed(error.code || null);
    return read(data) ?? failed(null);
  } catch {
    return failed(null);
  }
}

/** The rows of a function that returns a table, or null. */
export function readRows(data: unknown): Row[] | null {
  const isRow = (row: unknown): row is Row => typeof row === "object" && row !== null;
  return Array.isArray(data) && data.every(isRow) ? data : null;
}

export function isAmount(value: unknown): value is number {
  return Number.isSafeInteger(value);
}
