import Stripe from "stripe";
import { idOf } from "./read-stripe-objects";

/** The events to choose for the webhook in Stripe. All of them mean the same here: read this customer again. */
export const STRIPE_EVENTS = [
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "invoice.paid",
  "charge.refunded",
] as const;

export type StripeWebhook =
  /** Call `syncCustomer`. Answer 200 after `synced` and `unknown_customer`, and 500 after `failed`: Stripe then calls again. */
  | { kind: "changed"; customerId: string }
  /** Answer 200. */
  | { kind: "ignored" }
  /** Not from Stripe, too old, or changed on the way. Answer 400. */
  | { kind: "refused" };

function customerOf(object: object): string | null {
  const { customer } = object as { customer?: unknown };
  if (typeof customer === "string") return customer;
  return typeof customer === "object" && customer !== null && "id" in customer ? idOf(customer as { id: string }) : null;
}

/**
 * Checks a call of Stripe. `body` is the text of the request as it came: a parsed and written one has another signature.
 * `isLive` is the mode of the own key. An event of the other mode is ignored, so a test payment never counts as real.
 */
export function readStripeWebhook(
  request: { body: string; signature: string | null },
  options: { webhookSecret: string; isLive: boolean },
): StripeWebhook {
  if (request.signature === null || options.webhookSecret === "") return { kind: "refused" };
  let event: Stripe.Event;
  try {
    event = Stripe.webhooks.constructEvent(request.body, request.signature, options.webhookSecret);
  } catch {
    return { kind: "refused" };
  }
  if (event.livemode !== options.isLive || !STRIPE_EVENTS.some((type) => type === event.type)) return { kind: "ignored" };
  const customerId = customerOf(event.data.object);
  return customerId === null ? { kind: "ignored" } : { kind: "changed", customerId };
}
