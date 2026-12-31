import type Stripe from "stripe";
import { describe, expect, it } from "vitest";
import { readPaidInvoice, readSubscription, refundedPayments } from "./read-stripe-objects";
import { isLiveKey } from "./stripe-client";
import { stripeLocale } from "./stripe-locale";

const NONE = new Set<string>();
const START = Date.parse("2027-01-10T00:00:00Z") / 1000;
const END = Date.parse("2027-02-10T00:00:00Z") / 1000;

function subscription(values: object = {}): Stripe.Subscription {
  return {
    id: "sub_1", status: "active", cancel_at: null, cancel_at_period_end: false,
    items: { data: [{ current_period_end: END, price: { product: "p_small", unit_amount: 900 } }] }, ...values,
  } as unknown as Stripe.Subscription;
}

function line(product: string, amount: number, options: { proration?: boolean } = {}): object {
  return {
    amount, period: { start: START, end: END }, pricing: { price_details: { price: "price_1", product } },
    parent: { subscription_item_details: { proration: options.proration ?? false } },
  };
}

function invoice(values: object, ...lines: object[]): Stripe.Invoice {
  return {
    id: "in_1", status: "paid", billing_reason: "subscription_cycle", total: 1080, total_excluding_tax: 900,
    amount_paid: 1080, created: START, status_transitions: { paid_at: START },
    lines: { data: lines }, ...values,
  } as unknown as Stripe.Invoice;
}

describe("readSubscription", () => {
  it("takes the period from the item", () => {
    expect(readSubscription(subscription())).toEqual({
      id: "sub_1", status: "active", productId: "p_small", amount: 900, periodEndsAt: "2027-02-10T00:00:00.000Z", endsAt: null,
    });
  });
  it.each([{ cancel_at_period_end: true }, { cancel_at: END }])("knows a cancellation: %o", (values) => {
    expect(readSubscription(subscription(values))?.endsAt).toBe("2027-02-10T00:00:00.000Z");
  });
  it("skips one without an item", () => expect(readSubscription(subscription({ items: { data: [] } }))).toBeNull());
});

describe("readPaidInvoice", () => {
  it("reads a paid month, without the tax", () => {
    expect(readPaidInvoice(invoice({}, line("p_small", 900)), NONE)).toEqual({
      id: "in_1", kind: "period", productId: "p_small", amount: 900, paid: 900, isRefunded: false,
      periodStartsAt: "2027-01-10T00:00:00.000Z", periodEndsAt: "2027-02-10T00:00:00.000Z", paidAt: "2027-01-10T00:00:00.000Z",
    });
  });
  it("takes the new plan of a change", () => {
    const change = invoice({ billing_reason: "subscription_update", total: 840, total_excluding_tax: 700, amount_paid: 840 }, line("p_small", -500, { proration: true }), line("p_large", 1200, { proration: true }));
    expect(readPaidInvoice(change, NONE)).toMatchObject({ kind: "change", productId: "p_large", amount: 700, paid: 700 });
  });
  it("leaves out the parts of the last month in a renewal", () => {
    const renewal = invoice({}, line("p_large", 9000, { proration: true }), line("p_small", 900));
    expect(readPaidInvoice(renewal, NONE)?.productId).toBe("p_small");
  });
  it.each([
    ["not paid", { status: "open" }, line("p_small", 900)],
    ["made by hand", { billing_reason: "manual" }, line("p_small", 900)],
    ["paid by a balance", { amount_paid: 0 }, line("p_small", 900)],
    ["of 0", { total: 0, total_excluding_tax: 0, amount_paid: 0 }, line("p_small", 0)],
  ])("skips an invoice that is %s", (_name, values, item) => {
    expect(readPaidInvoice(invoice(values, item), NONE)).toBeNull();
  });
});

describe("money", () => {
  it("counts only what came in, without the tax", () => {
    expect(readPaidInvoice(invoice({ amount_paid: 540 }, line("p_small", 900)), NONE)).toMatchObject({ amount: 900, paid: 450 });
  });
  it("does not lose a payment silently", () => {
    expect(() => readPaidInvoice(invoice({}), NONE)).toThrow("names no plan");
  });
  it("knows the payments that went back, and not a part of one", () => {
    const charges = [
      { payment_intent: "pi_1", refunded: true, disputed: false },
      { payment_intent: { id: "pi_2" }, refunded: false, disputed: true },
      { payment_intent: "pi_3", refunded: false, disputed: false, amount_refunded: 100 },
      { payment_intent: null, refunded: true, disputed: false },
    ] as unknown as Stripe.Charge[];
    expect([...refundedPayments(charges)]).toEqual(["pi_1", "pi_2"]);
    const paidWith = (payment: string): Stripe.Invoice =>
      invoice({ payments: { data: [{ payment: { type: "payment_intent", payment_intent: payment } }] } }, line("p_small", 900));
    expect(readPaidInvoice(paidWith("pi_1"), refundedPayments(charges))?.isRefunded).toBe(true);
    expect(readPaidInvoice(paidWith("pi_3"), refundedPayments(charges))?.isRefunded).toBe(false);
  });
});

describe("stripeLocale", () => {
  it.each([["fr", "fr"], ["fr-CA", "fr-CA"], ["en-US", "en"], ["uk", "auto"], ["", "auto"]])("%s: %s", (locale, expected) => {
    expect(stripeLocale(locale)).toBe(expected);
  });
});

describe("isLiveKey", () => {
  it.each([["sk_live_a", true], ["rk_live_a", true], ["sk_test_a", false], ["rk_test_a", false], ["pk_live_a", null], ["", null]])("%s: %s", (key, isLive) => {
    expect(isLiveKey(key)).toBe(isLive);
  });
});
