import type { UsageSummary } from "../core/usage-summary";
import { callBilling, isAmount, readRows, type BillingClient, type BillingFailure, type Row } from "./billing-client";

interface ReadySummary {
  kind: "ready";
  summary: UsageSummary | null;
}

function isTime(value: unknown): value is string {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}

function readSummaryRow(row: Row): UsageSummary | null {
  const {
    on_limit: onLimit,
    monthly_credits: monthlyCredits,
    used_credits: usedCredits,
    used_prepaid_credits: usedPrepaidCredits,
    reserved_credits: reservedCredits,
    prepaid_credits_left: prepaidCreditsLeft,
    credits_left: creditsLeft,
    resets_at: resetsAt,
    prepaid_expires_at: prepaidExpiresAt,
  } = row;
  if (onLimit !== "stop" && onLimit !== "warn") return null;
  if (!isAmount(monthlyCredits) || !isAmount(usedCredits) || !isAmount(usedPrepaidCredits)) return null;
  if (!isAmount(reservedCredits) || !isAmount(prepaidCreditsLeft) || !isAmount(creditsLeft)) return null;
  if (!isTime(resetsAt) || !(prepaidExpiresAt === null || isTime(prepaidExpiresAt))) return null;
  return {
    onLimit,
    monthlyCredits,
    usedCredits,
    usedPrepaidCredits,
    reservedCredits,
    prepaidCreditsLeft,
    creditsLeft,
    resetsAt,
    prepaidExpiresAt,
  };
}

function readSummary(data: unknown): ReadySummary | null {
  const rows = readRows(data);
  if (rows === null || rows.length > 1) return null;
  if (rows.length === 0) return { kind: "ready", summary: null };
  const summary = readSummaryRow(rows[0]);
  return summary && { kind: "ready", summary };
}

/**
 * With the client of the signed-in person. Never throws.
 * `summary` is null for a person who is not a member of the organization, and before the billing defaults are set.
 */
export function readUsageSummary(client: BillingClient, organizationId: string): Promise<ReadySummary | BillingFailure> {
  return callBilling(client, "usage_summary", { p_tenant_id: organizationId }, readSummary);
}
