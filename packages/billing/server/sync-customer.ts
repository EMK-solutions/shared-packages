import { creditsEndAt, creditsOfInvoice, invoiceKey, type CreditGrant, type PaidInvoice } from "../core/paid-credits";
import type { Plan } from "../core/plans";
import { chooseSubscription, type ChosenSubscription } from "../core/subscription-state";
import type { BillingClient, BillingFailure } from "./billing-client";
import { applySubscription, grantCredits, startSync, withdrawCredits } from "./payment-calls";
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

interface CreditChanges {
  grants: CreditGrant[];
  /** The keys of the invoices whose money went back. */
  withdrawn: string[];
}

/** Null when an invoice names an unknown plan, which is a mistake of the app: nobody loses paid credits silently. */
function creditChanges(invoices: readonly PaidInvoice[], chosen: ChosenSubscription, plans: readonly Plan[], now: Date): CreditChanges | null {
  const changes: CreditChanges = { grants: [], withdrawn: [] };
  for (const invoice of invoices) {
    if (invoice.isRefunded) {
      changes.withdrawn.push(invoiceKey(invoice));
      continue;
    }
    if (Date.parse(creditsEndAt(invoice)) <= now.getTime()) continue;
    const plan = plans.find(({ productId }) => productId === invoice.productId);
    if (!plan) return null;
    const isChosen = chosen.kind === "chosen" && chosen.plan.key === plan.key;
    const grant = creditsOfInvoice(invoice, plan, isChosen ? chosen.subscription.amount : plan.amount);
    if (grant) changes.grants.push(grant);
  }
  return changes;
}

async function applyCredits(client: BillingClient, organizationId: string, { grants, withdrawn }: CreditChanges): Promise<BillingFailure | null> {
  for (const grant of grants) {
    const answer = await grantCredits(client, organizationId, { ...grant, reason: "Paid invoice" });
    if (answer.kind === "failed") return answer;
  }
  for (const key of withdrawn) {
    const answer = await withdrawCredits(client, organizationId, key);
    if (answer.kind === "failed") return answer;
  }
  return null;
}

/**
 * Reads the subscriptions and the paid invoices of a customer from the payment service, stores the state and gives the
 * credits, or ends those of a refund. The one way into the database for a webhook, for the return from the payment page and for a daily run, so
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
    // Without the customer there is nothing to read, and its subscriptions are over.
    const [subscriptions, paid] = (await provider.hasCustomer(customerId))
      ? await Promise.all([provider.listSubscriptions(customerId), provider.listPaidInvoices(customerId, now)])
      : [[], []];
    chosen = chooseSubscription(subscriptions, plans);
    invoices = paid;
  } catch (error) {
    return { kind: "failed", code: providerErrorCode(error) };
  }
  if (chosen.kind === "unknown_product") return { kind: "failed", code: "unknown_product" };
  const changes = creditChanges(invoices, chosen, plans, now);
  if (changes === null) return { kind: "failed", code: "unknown_product" };

  const applied = await applySubscription(client, customerId, sync, chosen);
  if (applied.kind === "failed") return applied;
  if (applied.kind === "unknown_customer") return { kind: "unknown_customer" };
  // Also after an outdated state: a paid invoice stays paid, and its key gives the credits only once.
  const failure = await applyCredits(client, organizationId, changes);
  if (failure) return failure;
  return { kind: "synced", hasDuplicates: chosen.kind === "chosen" && chosen.hasDuplicates };
}
