import type { Plan } from "./plans";

/** A subscription as the payment service describes it now. */
export interface SubscriptionState {
  id: string;
  /** The word of the payment service, for example "past_due". */
  status: string;
  productId: string;
  /** The price of a month that this customer pays, which can be older than the one of the plan. */
  amount: number;
  /** ISO time. */
  periodEndsAt: string;
  /** ISO time, when it is cancelled already. Null: it renews. */
  endsAt: string | null;
}

/** What an organization has, for its members. */
export interface SubscriptionSummary {
  planKey: string;
  status: string;
  isActive: boolean;
  /** ISO time. */
  periodEndsAt: string | null;
  /** ISO time. The end of a subscription that is cancelled already. */
  endsAt: string | null;
}

/** `past_due` too: the payment service still tries to collect. It brings no credits, because no invoice is paid. */
const ACTIVE = new Set(["active", "trialing", "past_due"]);
/** Not over, so a second one would be a double payment. An unfinished first payment is not in it: a person may try again. */
const RUNNING = new Set([...ACTIVE, "unpaid", "paused"]);

/** Whether the organization has the plan with this status. An unknown status gives nothing. */
export function isActiveStatus(status: string): boolean {
  return ACTIVE.has(status);
}

/** Whether the subscription still exists, so that a new one would come on top. */
export function isRunningStatus(status: string): boolean {
  return RUNNING.has(status);
}

export type ChosenSubscription =
  | { kind: "none" }
  | { kind: "chosen"; subscription: SubscriptionState; plan: Plan; hasDuplicates: boolean }
  /** A running subscription for a product that no plan names. */
  | { kind: "unknown_product"; productId: string };

function rank({ status }: SubscriptionState): number {
  if (isActiveStatus(status)) return 2;
  return isRunningStatus(status) ? 1 : 0;
}

const endOf = ({ endsAt, periodEndsAt }: SubscriptionState): number => Date.parse(endsAt ?? periodEndsAt ?? "") || 0;

/**
 * The subscription that counts: an active one before a running one before one that is over. Of two that run, the more expensive one, and of two that
 * are over, the later one.
 */
export function chooseSubscription(subscriptions: readonly SubscriptionState[], plans: readonly Plan[]): ChosenSubscription {
  const planOf = (subscription: SubscriptionState): Plan | undefined =>
    plans.find((plan) => plan.productId === subscription.productId);
  const running = subscriptions.filter((subscription) => isRunningStatus(subscription.status));
  const stranger = running.find((subscription) => planOf(subscription) === undefined);
  if (stranger) return { kind: "unknown_product", productId: stranger.productId };

  const known = subscriptions.filter((subscription) => planOf(subscription) !== undefined);
  // Stable: with equal values, the first of the list stays first.
  const [subscription] = [...known].sort((a, b) => rank(b) - rank(a) || (rank(a) > 0 ? b.amount - a.amount : endOf(b) - endOf(a)));
  const plan = subscription && planOf(subscription);
  if (!plan) return { kind: "none" };
  return { kind: "chosen", subscription, plan, hasDuplicates: running.length > 1 };
}
