/** What an organization has used and what it has left. All credits are whole numbers. */
export interface UsageSummary {
  /** Whether the app stops at the limit or only warns. */
  onLimit: "stop" | "warn";
  monthlyCredits: number;
  /** This month, prepaid part included. Can be above the allowance. */
  usedCredits: number;
  usedPrepaidCredits: number;
  reservedCredits: number;
  prepaidCreditsLeft: number;
  /** After the reservations. */
  creditsLeft: number;
  /** ISO time. The start of the next month in UTC. */
  resetsAt: string;
  /** ISO time. The next end of prepaid credits that are left, or null. */
  prepaidExpiresAt: string | null;
}

export type UsageLevel = "normal" | "near" | "reached";

/** `near` starts when one part in this many is left: 20%. */
const NEAR_PARTS = 5;

/** What counts against the monthly allowance. Can be above it. */
export function allowanceUsed(summary: UsageSummary): number {
  return summary.usedCredits - summary.usedPrepaidCredits;
}

/**
 * How close the organization is to its limit. Without the reservations, which come and go.
 * `reached`: nothing is left. `near`: at most 20% of the allowance and the prepaid credits together. An organization with
 * only prepaid credits is never `near`, because the summary does not say how many it once had.
 */
export function usageLevel(summary: UsageSummary): UsageLevel {
  const { monthlyCredits, prepaidCreditsLeft } = summary;
  const left = Math.max(0, monthlyCredits - allowanceUsed(summary)) + prepaidCreditsLeft;
  if (left === 0) return "reached";
  return left * NEAR_PARTS <= monthlyCredits + prepaidCreditsLeft ? "near" : "normal";
}
