import type { PaidInvoice } from "../core/paid-credits";
import type { Plan } from "../core/plans";
import type { SubscriptionState } from "../core/subscription-state";

export interface CheckoutRequest {
  customerId: string;
  plan: Plan;
  successUrl: string;
  cancelUrl: string;
  /** Of the person, for example "fr". */
  locale: string;
}

/**
 * What this package needs from a payment service. Every method may throw. An error can hold an address, so nobody logs
 * it: the functions that call this interface turn it into a code.
 */
export interface PaymentProvider {
  /** Two calls at the same time for one organization give the same customer. */
  createCustomer(input: { organizationId: string; email: string | null }): Promise<string>;
  /** All of the customer, also those that are over. */
  listSubscriptions(customerId: string): Promise<SubscriptionState[]>;
  /** The paid ones of subscriptions, whose time is not over at `now`. */
  listPaidInvoices(customerId: string, now: Date): Promise<PaidInvoice[]>;
  /** So that a page that is still open in another tab cannot start a second subscription. */
  closeOpenCheckouts(customerId: string): Promise<void>;
  /** The address of the payment page. */
  createCheckout(request: CheckoutRequest): Promise<string>;
  /** The address of the page to change the plan and the card, and to cancel. */
  createPortalSession(input: { customerId: string; returnUrl: string; locale: string }): Promise<string>;
  /** Also cancels the subscriptions, at once. No error when the customer is gone already. */
  deleteCustomer(customerId: string): Promise<void>;
  /** The customers of every subscription that is not over. */
  runningCustomers(): AsyncIterable<string>;
}

/** The short code of an error of the payment service, for a log line. Never its message. */
export function providerErrorCode(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    const { code, type } = error as { code?: unknown; type?: unknown };
    for (const value of [code, type]) {
      if (typeof value === "string" && /^[\w.-]{1,80}$/.test(value)) return value;
    }
  }
  return "payment_service";
}
