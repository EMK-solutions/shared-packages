import type { PaidInvoice } from "../../core/paid-credits";
import type { Plan } from "../../core/plans";
import type { SubscriptionState } from "../../core/subscription-state";

export const PLANS: Plan[] = [
  { key: "small", productId: "app_small", lookupKey: "app_small_month", amount: 900, currency: "usd", credits: 40_000 },
  { key: "large", productId: "app_large", lookupKey: "app_large_month", amount: 1900, currency: "usd", credits: 100_000 },
  { key: "plain", productId: "app_plain", lookupKey: "app_plain_month", amount: 500, currency: "usd", credits: 0 },
];

export const NOW = new Date("2027-01-15T12:00:00Z");
export const PERIOD_END = "2027-02-10T00:00:00.000Z";

export function subscriptionWith(values: Partial<SubscriptionState> = {}): SubscriptionState {
  return { id: "sub_1", status: "active", productId: "app_small", amount: 900, periodEndsAt: PERIOD_END, endsAt: null, ...values };
}

export function invoiceWith(values: Partial<PaidInvoice> = {}): PaidInvoice {
  return {
    id: "in_1", kind: "period", productId: "app_small", amount: 900, paid: values.amount ?? 900,
    periodStartsAt: "2027-01-10T00:00:00.000Z", periodEndsAt: PERIOD_END, paidAt: "2027-01-10T00:00:00.000Z", isRefunded: false, ...values,
  };
}

/** Fits `PaymentProvider`: a payment service in memory. `calls` holds the names of the calls. `failing` names the calls that throw. */
export class FakeProvider {
  calls: string[] = [];
  failing = new Set<string>();
  subscriptions = new Map<string, SubscriptionState[]>();
  invoices = new Map<string, PaidInvoice[]>();

  /** Deleted at the payment service. */
  gone = new Set<string>();

  private called(name: string): void {
    this.calls.push(name);
    if (this.failing.has(name)) throw Object.assign(new Error("Not for a log: pat@example.com"), { code: "api_down" });
  }
  async createCustomer({ organizationId }: { organizationId: string }): Promise<string> {
    this.called("createCustomer");
    return `cus_${organizationId}`;
  }
  async hasCustomer(customerId: string): Promise<boolean> {
    this.called("hasCustomer");
    return !this.gone.has(customerId);
  }
  async listSubscriptions(customerId: string): Promise<SubscriptionState[]> {
    this.called("listSubscriptions");
    return this.subscriptions.get(customerId) ?? [];
  }
  async listPaidInvoices(customerId: string): Promise<PaidInvoice[]> {
    this.called("listPaidInvoices");
    return this.invoices.get(customerId) ?? [];
  }
  async closeOpenCheckouts(): Promise<void> {
    this.called("closeOpenCheckouts");
  }
  async createCheckout({ plan }: { plan: Plan }): Promise<string> {
    this.called("createCheckout");
    return `https://pay.example/${plan.key}`;
  }
  async createPortalSession(): Promise<string> {
    this.called("createPortalSession");
    return "https://pay.example/portal";
  }
  async deleteCustomer(): Promise<void> {
    this.called("deleteCustomer");
  }
  async *runningCustomers(): AsyncIterable<string> {
    this.called("runningCustomers");
    yield* this.subscriptions.keys();
  }
}
