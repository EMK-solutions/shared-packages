import { callBilling, isAmount, readRows, type BillingClient, type BillingFailure } from "./billing-client";

/** Foreign key violation. */
const MISSING_REFERENCE = "23503";

export interface UsageRequest {
  organizationId: string;
  /** Chosen by the server, for example a UUID. Unique in the organization and used once. */
  operationKey: string;
  workspaceId: string | null;
  userId: string | null;
  feature: string;
  /** The most that the operation can cost. */
  credits: number;
  /** Longer than the operation can take, at most one day. */
  validSeconds: number;
}

export interface UsageResult {
  organizationId: string;
  operationKey: string;
  credits: number;
  /** Null when it is not known. */
  costMicros: number | null;
  details?: Record<string, string | number>;
}

function readReservation(data: unknown): { kind: "reserved" | "refused"; creditsLeft: number } | null {
  const rows = readRows(data);
  if (rows?.length !== 1) return null;
  const { is_reserved: isReserved, credits_left: creditsLeft } = rows[0];
  if (typeof isReserved !== "boolean" || !isAmount(creditsLeft)) return null;
  return { kind: isReserved ? "reserved" : "refused", creditsLeft };
}

/** Before a paid operation. `refused`: too few credits are left, so do not start it. Needs the service role. Never throws. */
export function reserveUsage(
  client: BillingClient,
  request: UsageRequest,
): Promise<{ kind: "reserved" | "refused"; creditsLeft: number } | BillingFailure> {
  const args = {
    p_tenant_id: request.organizationId,
    p_operation_key: request.operationKey,
    p_workspace_id: request.workspaceId,
    p_user_id: request.userId,
    p_feature: request.feature,
    p_credits: request.credits,
    p_valid_seconds: request.validSeconds,
  };
  return callBilling(client, "reserve_usage", args, readReservation);
}

/**
 * After the operation: books the real credits and cost. A repeated call changes nothing. Needs the service role.
 * Never throws.
 */
export async function settleUsage(
  client: BillingClient,
  result: UsageResult,
): Promise<{ kind: "settled"; creditsLeft: number } | BillingFailure> {
  const args = {
    p_tenant_id: result.organizationId,
    p_operation_key: result.operationKey,
    p_credits: result.credits,
    p_cost_micros: result.costMicros,
    p_details: result.details ?? {},
  };
  const settle = (): Promise<{ kind: "settled"; creditsLeft: number } | BillingFailure> =>
    callBilling(client, "settle_usage", args, (data) =>
      isAmount(data) ? { kind: "settled" as const, creditsLeft: data } : null,
    );
  const answer = await settle();
  // The workspace was deleted at this moment, and nothing was booked. The reservation is without it now, so the second
  // call books the operation. It fails too when the organization is gone.
  return answer.kind === "failed" && answer.code === MISSING_REFERENCE ? settle() : answer;
}

/** When the operation cost nothing: gives the credits back. A repeated call changes nothing. Needs the service role. Never throws. */
export function releaseUsage(
  client: BillingClient,
  operation: { organizationId: string; operationKey: string },
): Promise<{ kind: "released" } | BillingFailure> {
  const args = { p_tenant_id: operation.organizationId, p_operation_key: operation.operationKey };
  // The function returns nothing.
  return callBilling(client, "release_usage", args, () => ({ kind: "released" as const }));
}
