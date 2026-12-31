import type { Plan } from "./plans";

/** An invoice of a subscription that is paid. */
export interface PaidInvoice {
  id: string;
  /** `period`: the first month or a renewal. `change`: the difference after a change of the plan during the month. */
  kind: "period" | "change";
  productId: string;
  /** What the invoice asks for, without tax. 0 or less when nothing had to be paid. */
  amount: number;
  /** ISO time. The end of the time that it pays for. */
  periodEndsAt: string;
}

/** Between the end of a month and the payment of the next one, the payment service needs some hours. */
const GRACE_MS = 24 * 60 * 60 * 1000;

/** Prepaid credits to give, once for each key. */
export interface CreditGrant {
  key: string;
  credits: number;
  /** ISO time. */
  expiresAt: string;
}

/**
 * The credits of a paid invoice, or null. Credits exist only for money: an invoice of 0 gives none. A change of the plan
 * gives the part of the credits that its payment is of the monthly price, so a payment of half the price gives half.
 * `monthlyAmount`: the price of the subscription now.
 */
export function creditsOfInvoice(invoice: PaidInvoice, plan: Plan, monthlyAmount: number): CreditGrant | null {
  if (invoice.amount <= 0) return null;
  const share = invoice.kind === "period" ? 1 : Math.min(1, invoice.amount / monthlyAmount);
  const credits = Number.isFinite(share) ? Math.floor(plan.credits * share) : 0;
  if (credits < 1) return null;
  const expiresAt = new Date(Date.parse(invoice.periodEndsAt) + GRACE_MS).toISOString();
  return { key: `invoice:${invoice.id}`, credits, expiresAt };
}
