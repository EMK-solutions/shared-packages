import { creditsOfInvoice, type CreditGrant, type PaidInvoice } from "../core/paid-credits";
import type { Plan } from "../core/plans";
import { chooseSubscription, type ChosenSubscription } from "../core/subscription-state";
import type { BillingClient, BillingFailure } from "./billing-client";
import { applySubscription, grantCredits, startSync } from "./payment-calls";
import { providerErrorCode, type PaymentProvider } from "./payment-provider";

export interface PaymentDeps {
  /** With the service role. */
  client: BillingClient;
  provider: PaymentProvider;
  plans: readonly Plan[];
}

export type SyncResult =
  /** `hasDuplicates`: the customer pays for more than one subscription. Somebody has to look at it. */
  | { kind: "synced"; hasDuplicates: boolean }
  | { kind: "unknown_customer" }
  | BillingFailure;

/** A plan that is missing is a mistake of the app, so it stops the run: nobody loses a plan or paid credits silently. */
function grantsOf(invoices: readonly PaidInvoice[], chosen: ChosenSubscription, plans: readonly Plan[]): CreditGrant[] | null {
  const grants: CreditGrant[] = [];
  for (const invoice of invoices) {
    const plan = plans.find(({ productId }) => productId === invoice.productId);
    if (!plan) return null;
    const isChosen = chosen.kind === "chosen" && chosen.plan.key === plan.key;
    const grant = creditsOfInvoice(invoice, plan, isChosen ? chosen.subscription.amount : plan.amount);
    if (grant) grants.push(grant);
  }
  return grants;
}

/**
 * Reads the subscriptions and the paid invoices of a customer from the payment service, stores the state and gives the
 * credits. The one way into the database for a webhook, for the return from the payment page and for a daily run, so
 * repeated, late and lost events need no code of their own. Every call may be repeated. Never throws.
 */
export async function syncCustomer({ client, provider, plans }: PaymentDeps, customerId: string, now: Date): Promise<SyncResult> {
  // Before the read: every change sends an event after it, so the run with the highest number has seen the last change.
  const started = await startSync(client, customerId);
  if (started.kind === "failed") return started;
  if (started.run === null) return { kind: "unknown_customer" };
  const { organizationId, sync } = started.run;

  let chosen: ChosenSubscription;
  let invoices: PaidInvoice[];
  try {
    const [subscriptions, paid] = await Promise.all([
      provider.listSubscriptions(customerId),
      provider.listPaidInvoices(customerId, now),
    ]);
    chosen = chooseSubscription(subscriptions, plans);
    invoices = paid;
  } catch (error) {
    return { kind: "failed", code: providerErrorCode(error) };
  }
  if (chosen.kind === "unknown_product") return { kind: "failed", code: "unknown_product" };
  const grants = grantsOf(invoices, chosen, plans);
  if (grants === null) return { kind: "failed", code: "unknown_product" };

  const applied = await applySubscription(client, customerId, sync, chosen);
  if (applied.kind === "failed") return applied;
  if (applied.kind === "unknown_customer") return { kind: "unknown_customer" };
  // Also after an outdated state: a paid invoice stays paid, and its key gives the credits only once.
  for (const grant of grants) {
    const granted = await grantCredits(client, organizationId, { ...grant, reason: "Paid invoice" });
    if (granted.kind === "failed") return granted;
  }
  return { kind: "synced", hasDuplicates: chosen.kind === "chosen" && chosen.hasDuplicates };
}
