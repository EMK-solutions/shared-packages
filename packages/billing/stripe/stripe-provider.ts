import type Stripe from "stripe";
import type { PaidInvoice } from "../core/paid-credits";
import { isRunningStatus, type SubscriptionState } from "../core/subscription-state";
import type { CheckoutRequest, PaymentProvider } from "../server/payment-provider";
import { stripeLocale } from "./stripe-locale";
import { idOf, readPaidInvoice, readSubscription, refundedPayments } from "./read-stripe-objects";
import { createStripe, type StripeConnection } from "./stripe-client";

export interface StripeProviderOptions extends StripeConnection {
  /** Stripe is the seller and handles sales tax and VAT. Turn it on in the Stripe account first. */
  managedPayments: boolean;
}

const PAGE = 100;
/** Stripe tries to collect an invoice for up to two months, and a late payment then buys one more month. */
const INVOICE_DAYS = 100;
/** More than anybody has in that time. */
const MAX_ITEMS = 1000;
const SECONDS_OF_A_DAY = 86_400;

const isPresent = <T>(value: T | null): value is T => value !== null;

function isMissing(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "resource_missing";
}

/** An invoice comes with its first lines only, and the line of the month can be a later one. */
async function withAllLines(stripe: Stripe, invoice: Stripe.Invoice): Promise<Stripe.Invoice> {
  if (!invoice.lines.has_more || !invoice.id) return invoice;
  const data = await stripe.invoices.listLineItems(invoice.id, { limit: PAGE }).autoPagingToArray({ limit: MAX_ITEMS });
  return { ...invoice, lines: { ...invoice.lines, data } };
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
      locale: stripeLocale(locale),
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
      // Without a fixed key against repetition: Stripe would then also repeat a failure for a day.
      const customer = await stripe.customers.create({
        ...(email === null ? {} : { email }),
        metadata: { organization_id: organizationId },
      });
      return customer.id;
    },

    async hasCustomer(customerId): Promise<boolean> {
      try {
        return (await stripe.customers.retrieve(customerId)).deleted !== true;
      } catch (error) {
        if (isMissing(error)) return false;
        throw error;
      }
    },

    async listSubscriptions(customerId): Promise<SubscriptionState[]> {
      const { data } = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: PAGE });
      return data.map(readSubscription).filter(isPresent);
    },

    async listPaidInvoices(customerId, now): Promise<PaidInvoice[]> {
      const since = Math.floor(now.getTime() / 1000) - INVOICE_DAYS * SECONDS_OF_A_DAY;
      const created = { gte: since };
      const [invoices, charges] = await Promise.all([
        stripe.invoices
          .list({ customer: customerId, status: "paid", created, limit: PAGE, expand: ["data.payments"] })
          .autoPagingToArray({ limit: MAX_ITEMS }),
        stripe.charges.list({ customer: customerId, created, limit: PAGE }).autoPagingToArray({ limit: MAX_ITEMS }),
      ]);
      const refunded = refundedPayments(charges);
      const complete = await Promise.all(invoices.map((invoice) => withAllLines(stripe, invoice)));
      return complete.map((invoice) => readPaidInvoice(invoice, refunded)).filter(isPresent);
    },

    async closeOpenCheckouts(customerId): Promise<void> {
      const { data } = await stripe.checkout.sessions.list({ customer: customerId, status: "open", limit: PAGE });
      await Promise.all(data.map(({ id }) => stripe.checkout.sessions.expire(id)));
    },

    createCheckout: checkoutPage(stripe, managedPayments),

    async createPortalSession({ customerId, returnUrl, locale }): Promise<string> {
      return (await stripe.billingPortal.sessions.create({ customer: customerId, return_url: returnUrl, locale: stripeLocale(locale) })).url;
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
