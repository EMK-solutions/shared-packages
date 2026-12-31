import type Stripe from "stripe";
import type { PaidInvoice } from "../core/paid-credits";
import { isRunningStatus, type SubscriptionState } from "../core/subscription-state";
import type { CheckoutRequest, PaymentProvider } from "../server/payment-provider";
import { idOf, readPaidInvoice, readSubscription } from "./read-stripe-objects";
import { createStripe, type StripeConnection } from "./stripe-client";

export interface StripeProviderOptions extends StripeConnection {
  /** Stripe is the seller and handles sales tax and VAT. Turn it on in the Stripe account first. */
  managedPayments: boolean;
}

const PAGE = 100;
/** Longer than a month, so an older invoice pays for nothing that still runs. */
const INVOICE_DAYS = 40;
const SECONDS_OF_A_DAY = 86_400;

const isPresent = <T>(value: T | null): value is T => value !== null;

function isMissing(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "resource_missing";
}

async function currentPrice(stripe: Stripe, lookupKey: string): Promise<string> {
  const { data } = await stripe.prices.list({ lookup_keys: [lookupKey], active: true, limit: 1 });
  if (!data[0]) throw Object.assign(new Error("Stripe has no active price with this lookup key."), { code: "price_missing" });
  return data[0].id;
}

function checkoutPage(stripe: Stripe, managedPayments: boolean) {
  return async ({ customerId, plan, successUrl, cancelUrl, locale }: CheckoutRequest): Promise<string> => {
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      line_items: [{ price: await currentPrice(stripe, plan.lookupKey), quantity: 1 }],
      success_url: successUrl,
      cancel_url: cancelUrl,
      locale,
      ...(managedPayments ? { managed_payments: { enabled: true } } : {}),
    });
    if (!session.url) throw Object.assign(new Error("Stripe gave no address."), { code: "no_checkout_url" });
    return session.url;
  };
}

/** The only code that asks Stripe while the app runs. Needs the package `stripe`. */
export function createStripeProvider({ managedPayments, ...connection }: StripeProviderOptions): PaymentProvider {
  const stripe = createStripe(connection);
  return {
    async createCustomer({ organizationId, email }): Promise<string> {
      const customer = await stripe.customers.create(
        { ...(email === null ? {} : { email }), metadata: { organization_id: organizationId } },
        { idempotencyKey: `customer:${organizationId}` },
      );
      return customer.id;
    },

    async listSubscriptions(customerId): Promise<SubscriptionState[]> {
      const { data } = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: PAGE });
      return data.map(readSubscription).filter(isPresent);
    },

    async listPaidInvoices(customerId, now): Promise<PaidInvoice[]> {
      const since = Math.floor(now.getTime() / 1000) - INVOICE_DAYS * SECONDS_OF_A_DAY;
      const { data } = await stripe.invoices.list({ customer: customerId, status: "paid", created: { gte: since }, limit: PAGE });
      return data.map((invoice) => readPaidInvoice(invoice, now)).filter(isPresent);
    },

    async closeOpenCheckouts(customerId): Promise<void> {
      const { data } = await stripe.checkout.sessions.list({ customer: customerId, status: "open", limit: PAGE });
      await Promise.all(data.map(({ id }) => stripe.checkout.sessions.expire(id)));
    },

    createCheckout: checkoutPage(stripe, managedPayments),

    async createPortalSession({ customerId, returnUrl, locale }): Promise<string> {
      return (await stripe.billingPortal.sessions.create({ customer: customerId, return_url: returnUrl, locale })).url;
    },

    async deleteCustomer(customerId): Promise<void> {
      try {
        await stripe.customers.del(customerId);
      } catch (error) {
        if (!isMissing(error)) throw error;
      }
    },

    async *runningCustomers(): AsyncIterable<string> {
      // Without a status, Stripe leaves out only the cancelled ones.
      for await (const subscription of stripe.subscriptions.list({ limit: PAGE })) {
        if (isRunningStatus(subscription.status)) yield idOf(subscription.customer);
      }
    },
  };
}
