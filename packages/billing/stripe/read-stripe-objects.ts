import type Stripe from "stripe";
import type { PaidInvoice } from "../core/paid-credits";
import type { SubscriptionState } from "../core/subscription-state";

/** Stripe counts in seconds. */
function isoTime(seconds: number): string {
  return new Date(seconds * 1000).toISOString();
}

export function idOf(value: string | { id: string }): string {
  return typeof value === "string" ? value : value.id;
}

/** Null for a subscription without a single priced item, which this package never makes. */
export function readSubscription(subscription: Stripe.Subscription): SubscriptionState | null {
  const [item] = subscription.items.data;
  if (!item) return null;
  // Both ways to cancel: a day, or the end of the period.
  const endsAt = subscription.cancel_at ?? (subscription.cancel_at_period_end ? item.current_period_end : null);
  return {
    id: subscription.id,
    status: subscription.status,
    productId: idOf(item.price.product),
    amount: item.price.unit_amount ?? 0,
    periodEndsAt: isoTime(item.current_period_end),
    endsAt: endsAt === null ? null : isoTime(endsAt),
  };
}

const KINDS: Record<string, PaidInvoice["kind"] | undefined> = {
  subscription_create: "period",
  subscription_cycle: "period",
  subscription_update: "change",
};

function isProration(line: Stripe.InvoiceLineItem): boolean {
  return line.parent?.subscription_item_details?.proration === true || line.parent?.invoice_item_details?.proration === true;
}

/** The line that says what was bought. A change of the plan has one line for the old plan, below 0, and one for the new. */
function boughtLine(lines: readonly Stripe.InvoiceLineItem[], kind: PaidInvoice["kind"]): Stripe.InvoiceLineItem | undefined {
  const wanted = lines.filter((line) => line.pricing?.price_details && (kind === "change" ? line.amount > 0 : !isProration(line)));
  return wanted.sort((a, b) => b.amount - a.amount)[0];
}

/** Null for an invoice that is not paid, that belongs to no subscription, or whose time is over. */
export function readPaidInvoice(invoice: Stripe.Invoice, now: Date): PaidInvoice | null {
  const kind = KINDS[invoice.billing_reason ?? ""];
  if (kind === undefined || invoice.status !== "paid" || !invoice.id) return null;
  const line = boughtLine(invoice.lines.data, kind);
  const productId = line?.pricing?.price_details?.product;
  if (!line || productId === undefined || line.period.end * 1000 <= now.getTime()) return null;
  return {
    id: invoice.id,
    kind,
    productId: idOf(productId),
    amount: invoice.total_excluding_tax ?? invoice.total,
    periodEndsAt: isoTime(line.period.end),
  };
}
