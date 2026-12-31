import type { Plan } from "./plans";

/** An invoice of a subscription that is closed as paid. That can also happen without money: see `paid`. */
export interface PaidInvoice {
  id: string;
  /** `period`: the first month or a renewal. `change`: the difference after a change of the plan during the month. */
  kind: "period" | "change";
  productId: string;
  /** What the invoice asks for, without tax and after a discount. */
  amount: number;
  /** The money that came in for it, without tax. Less than `amount` when a balance or a credit note covered a part. */
  paid: number;
  /** ISO times. The time that it pays for. */
  periodStartsAt: string;
  periodEndsAt: string;
  /** ISO time. */
  paidAt: string;
  /** The money went back: a full refund, or a dispute. */
  isRefunded: boolean;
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

/** The key of the credits of an invoice. */
export function invoiceKey(invoice: Pick<PaidInvoice, "id">): string {
  return `invoice:${invoice.id}`;
}

/** ISO time. A late payment buys as much time as one in time, so nobody pays for days that are over. */
export function creditsEndAt({ periodStartsAt, periodEndsAt, paidAt }: PaidInvoice): string {
  const end = Date.parse(periodEndsAt);
  const length = end - Date.parse(periodStartsAt);
  return new Date(Math.max(end, Date.parse(paidAt) + length) + GRACE_MS).toISOString();
}

/**
 * The credits of a paid invoice, or null. Credits exist only for money that came in: an invoice that a balance covered
 * gives none, or an upgrade and a downgrade in turn would give credits for nothing. A month gives the part of its credits
 * that was paid. A change of the plan gives the part that its payment is of the monthly price, so half the price gives
 * half the credits. `monthlyAmount`: the price of the subscription now.
 */
export function creditsOfInvoice(invoice: PaidInvoice, plan: Plan, monthlyAmount: number): CreditGrant | null {
  const price = invoice.kind === "period" ? invoice.amount : monthlyAmount;
  if (invoice.isRefunded || invoice.paid <= 0 || price <= 0) return null;
  const credits = Math.floor(plan.credits * Math.min(1, invoice.paid / price));
  return credits < 1 ? null : { key: invoiceKey(invoice), credits, expiresAt: creditsEndAt(invoice) };
}
