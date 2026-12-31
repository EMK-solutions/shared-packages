import type Stripe from "stripe";
import { checkPlans, type Plan } from "../core/plans";
import { idOf } from "./read-stripe-objects";
import { createStripe, type StripeConnection } from "./stripe-client";

export interface PlanToSell extends Plan {
  /** On the payment page and on the invoice. */
  name: string;
  /** The tax code of Stripe for what is sold. Managed Payments needs one that it supports. */
  taxCode: string;
}

export interface PlanSetup {
  key: string;
  product: "created" | "exists";
  price: "created" | "replaced" | "exists";
}

async function setUpProduct(stripe: Stripe, { productId, name, taxCode }: PlanToSell): Promise<PlanSetup["product"]> {
  try {
    await stripe.products.retrieve(productId);
    return "exists";
  } catch (error) {
    if ((error as { code?: unknown }).code !== "resource_missing") throw error;
  }
  await stripe.products.create({ id: productId, name, tax_code: taxCode });
  return "created";
}

function isPriceOf(price: Stripe.Price, plan: PlanToSell): boolean {
  const { interval, interval_count: count } = price.recurring ?? {};
  const isMonthly = interval === "month" && count === 1;
  return isMonthly && idOf(price.product) === plan.productId && price.unit_amount === plan.amount && price.currency === plan.currency;
}

async function setUpPrice(stripe: Stripe, plan: PlanToSell): Promise<PlanSetup["price"]> {
  const { data } = await stripe.prices.list({ lookup_keys: [plan.lookupKey], active: true, limit: 1 });
  const price = data[0];
  if (price && isPriceOf(price, plan)) return "exists";
  await stripe.prices.create({
    product: plan.productId,
    unit_amount: plan.amount,
    currency: plan.currency,
    recurring: { interval: "month" },
    lookup_key: plan.lookupKey,
    transfer_lookup_key: true,
  });
  return price ? "replaced" : "created";
}

/**
 * Makes the products and prices of the plans in Stripe. A script of the app calls it, first with a test key. It can run
 * again: it makes only what is missing. For a new amount it makes a new price, and the customers of today keep the old
 * one. It never changes or deletes anything else. Throws when Stripe refuses a call.
 */
export async function setUpPlans(connection: StripeConnection, plans: readonly PlanToSell[]): Promise<PlanSetup[]> {
  checkPlans(plans);
  const stripe = createStripe(connection);
  const results: PlanSetup[] = [];
  for (const plan of plans) {
    results.push({ key: plan.key, product: await setUpProduct(stripe, plan), price: await setUpPrice(stripe, plan) });
  }
  return results;
}
