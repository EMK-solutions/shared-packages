import type Stripe from "stripe";
import { describe, expect, it } from "vitest";
import { readPaidInvoice, readSubscription } from "./read-stripe-objects";
import { isLiveKey } from "./stripe-client";

const NOW = new Date("2027-01-15T12:00:00Z");
const END = Date.parse("2027-02-10T00:00:00Z") / 1000;

function subscription(values: object = {}): Stripe.Subscription {
  return {
    id: "sub_1", status: "active", cancel_at: null, cancel_at_period_end: false,
    items: { data: [{ current_period_end: END, price: { product: "p_small", unit_amount: 900 } }] }, ...values,
  } as unknown as Stripe.Subscription;
}

function line(product: string, amount: number, options: { proration?: boolean; end?: number } = {}): object {
  return {
    amount, period: { start: 0, end: options.end ?? END }, pricing: { price_details: { price: "price_1", product } },
    parent: { subscription_item_details: { proration: options.proration ?? false } },
  };
}

function invoice(values: object, ...lines: object[]): Stripe.Invoice {
  return {
    id: "in_1", status: "paid", billing_reason: "subscription_cycle", total: 1080, total_excluding_tax: 900,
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
    expect(readPaidInvoice(invoice({}, line("p_small", 900)), NOW)).toEqual({
      id: "in_1", kind: "period", productId: "p_small", amount: 900, periodEndsAt: "2027-02-10T00:00:00.000Z",
    });
  });
  it("takes the new plan of a change", () => {
    const change = invoice({ billing_reason: "subscription_update", total_excluding_tax: 700 }, line("p_small", -500, { proration: true }), line("p_large", 1200, { proration: true }));
    expect(readPaidInvoice(change, NOW)).toMatchObject({ kind: "change", productId: "p_large", amount: 700 });
  });
  it("leaves out the parts of the last month in a renewal", () => {
    const renewal = invoice({}, line("p_large", 9000, { proration: true }), line("p_small", 900));
    expect(readPaidInvoice(renewal, NOW)?.productId).toBe("p_small");
  });
  it.each([
    ["not paid", { status: "open" }, line("p_small", 900)],
    ["made by hand", { billing_reason: "manual" }, line("p_small", 900)],
    ["for a time that is over", {}, line("p_small", 900, { end: Date.parse("2027-01-10T00:00:00Z") / 1000 })],
  ])("skips an invoice that is %s", (_name, values, item) => {
    expect(readPaidInvoice(invoice(values, item), NOW)).toBeNull();
  });
});

describe("isLiveKey", () => {
  it.each([["sk_live_a", true], ["rk_live_a", true], ["sk_test_a", false], ["rk_test_a", false], ["pk_live_a", null], ["", null]])("%s: %s", (key, isLive) => {
    expect(isLiveKey(key)).toBe(isLive);
  });
});
