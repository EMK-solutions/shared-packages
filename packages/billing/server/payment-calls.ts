import type { CreditGrant } from "../core/paid-credits";
import { isActiveStatus, type ChosenSubscription, type SubscriptionSummary } from "../core/subscription-state";
import { callBilling, isAmount, readRows, type BillingClient, type BillingFailure, type Row } from "./billing-client";

const isTextOrNull = (value: unknown): value is string | null => value === null || typeof value === "string";

/** The id at the payment service, or null. Needs the service role. Never throws. */
export function findCustomer(client: BillingClient, organizationId: string): Promise<{ kind: "found"; customerId: string | null } | BillingFailure> {
  return callBilling(client, "find_billing_customer", { p_tenant_id: organizationId }, (data) =>
    isTextOrNull(data) ? { kind: "found" as const, customerId: data } : null,
  );
}

/** Stores the first id of an organization and returns the stored one. Needs the service role. Never throws. */
export function saveCustomer(
  client: BillingClient,
  organizationId: string,
  customerId: string,
): Promise<{ kind: "saved"; customerId: string } | BillingFailure> {
  const args = { p_tenant_id: organizationId, p_customer_id: customerId };
  return callBilling(client, "save_billing_customer", args, (data) =>
    typeof data === "string" ? { kind: "saved" as const, customerId: data } : null,
  );
}

/**
 * Stores a new id in place of one that is gone at the payment service, and forgets the state of the old one. Returns the
 * stored id: another one when somebody replaced it before. Needs the service role. Never throws.
 */
export function replaceCustomer(
  client: BillingClient,
  organizationId: string,
  goneId: string,
  customerId: string,
): Promise<{ kind: "saved"; customerId: string } | BillingFailure> {
  const args = { p_tenant_id: organizationId, p_gone_customer_id: goneId, p_customer_id: customerId };
  return callBilling(client, "replace_billing_customer", args, (data) =>
    typeof data === "string" ? { kind: "saved" as const, customerId: data } : null,
  );
}

export interface SyncRun {
  organizationId: string;
  /** The number of this run. */
  sync: number;
}

function readRun(data: unknown): { kind: "started"; run: SyncRun | null } | null {
  const rows = readRows(data);
  if (rows === null || rows.length > 1) return null;
  if (rows.length === 0) return { kind: "started", run: null };
  const { tenant_id: organizationId, sync } = rows[0];
  return typeof organizationId === "string" && isAmount(sync) ? { kind: "started", run: { organizationId, sync } } : null;
}

/** Starts a run, before the payment service is read. Null for an unknown customer. */
export function startSync(client: BillingClient, customerId: string): Promise<{ kind: "started"; run: SyncRun | null } | BillingFailure> {
  return callBilling(client, "start_subscription_sync", { p_customer_id: customerId }, readRun);
}

type AppliedKind = "applied" | "outdated" | "unknown_customer";

/** Stores the state that this run read. */
export function applySubscription(
  client: BillingClient,
  customerId: string,
  sync: number,
  chosen: Exclude<ChosenSubscription, { kind: "unknown_product" }>,
): Promise<{ kind: AppliedKind } | BillingFailure> {
  const subscription = chosen.kind === "chosen" ? chosen.subscription : null;
  const args = {
    p_customer_id: customerId,
    p_sync: sync,
    p_subscription_id: subscription?.id ?? null,
    p_plan_key: chosen.kind === "chosen" ? chosen.plan.key : null,
    p_status: subscription?.status ?? null,
    p_is_active: subscription !== null && isActiveStatus(subscription.status),
    p_period_ends_at: subscription?.periodEndsAt ?? null,
    p_ends_at: subscription?.endsAt ?? null,
  };
  return callBilling(client, "apply_subscription", args, (data) =>
    data === "applied" || data === "outdated" || data === "unknown_customer" ? { kind: data as AppliedKind } : null,
  );
}

/** Gives prepaid credits. `isNew` is false when this key gave them before. Needs the service role. Never throws. */
export function grantCredits(
  client: BillingClient,
  organizationId: string,
  grant: Omit<CreditGrant, "expiresAt"> & { expiresAt: string | null; reason: string },
): Promise<{ kind: "granted"; isNew: boolean } | BillingFailure> {
  const args = {
    p_tenant_id: organizationId,
    p_grant_key: grant.key,
    p_credits: grant.credits,
    p_expires_at: grant.expiresAt,
    p_reason: grant.reason,
  };
  return callBilling(client, "grant_credits", args, (data) =>
    typeof data === "boolean" ? { kind: "granted" as const, isNew: data } : null,
  );
}

/** Ends the credits of a grant that are left. `isDone` is false when there were none. Needs the service role. Never throws. */
export function withdrawCredits(
  client: BillingClient,
  organizationId: string,
  key: string,
): Promise<{ kind: "withdrawn"; isDone: boolean } | BillingFailure> {
  return callBilling(client, "withdraw_credits", { p_tenant_id: organizationId, p_grant_key: key }, (data) =>
    typeof data === "boolean" ? { kind: "withdrawn" as const, isDone: data } : null,
  );
}

/** The next customers after this id, or the first ones after null. Needs the service role. Never throws. */
export function listCustomers(
  client: BillingClient,
  after: string | null,
  limit: number,
): Promise<{ kind: "listed"; customerIds: string[] } | BillingFailure> {
  return callBilling(client, "billing_customers_after", { p_customer_id: after, p_limit: limit }, (data) =>
    Array.isArray(data) && data.every((id) => typeof id === "string") ? { kind: "listed" as const, customerIds: data } : null,
  );
}

function readSubscriptionRow(row: Row): SubscriptionSummary | null {
  const { plan_key: planKey, status, is_active: isActive, period_ends_at: periodEndsAt, ends_at: endsAt } = row;
  if (typeof planKey !== "string" || typeof status !== "string" || typeof isActive !== "boolean") return null;
  if (!isTextOrNull(periodEndsAt) || !isTextOrNull(endsAt)) return null;
  return { planKey, status, isActive, periodEndsAt, endsAt };
}

function readSubscription(data: unknown): { kind: "ready"; subscription: SubscriptionSummary | null } | null {
  const rows = readRows(data);
  if (rows === null || rows.length > 1) return null;
  if (rows.length === 0) return { kind: "ready", subscription: null };
  const subscription = readSubscriptionRow(rows[0]);
  return subscription && { kind: "ready", subscription };
}

/** With the client of the signed-in person. Null without a subscription, and for a person who is not a member. Never throws. */
export function readSubscriptionSummary(
  client: BillingClient,
  organizationId: string,
): Promise<{ kind: "ready"; subscription: SubscriptionSummary | null } | BillingFailure> {
  return callBilling(client, "subscription_summary", { p_tenant_id: organizationId }, readSubscription);
}
