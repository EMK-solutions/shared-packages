import Stripe from "stripe";
import { describe, expect, it } from "vitest";
import { readStripeWebhook } from "./read-webhook";

const SECRET = "whsec_test";
const event = (values: object = {}): string =>
  JSON.stringify({ id: "evt_1", object: "event", type: "invoice.paid", livemode: false, data: { object: { id: "in_1", customer: "cus_1" } }, ...values });

function call(body: string, options: { sent?: string; secret?: string; timestamp?: number; isLive?: boolean } = {}): ReturnType<typeof readStripeWebhook> {
  const { sent = body, secret = SECRET, timestamp, isLive = false } = options;
  const signature = Stripe.webhooks.generateTestHeaderString({ payload: body, secret, ...(timestamp === undefined ? {} : { timestamp }) });
  return readStripeWebhook({ body: sent, signature }, { webhookSecret: SECRET, isLive });
}

describe("readStripeWebhook", () => {
  it.each(["invoice.paid", "customer.subscription.updated", "customer.subscription.deleted", "charge.refunded"])("names the customer of %s", (type) => {
    expect(call(event({ type }))).toEqual({ kind: "changed", customerId: "cus_1" });
  });

  it("reads a customer that is an object", () => {
    expect(call(event({ data: { object: { customer: { id: "cus_2" } } } }))).toEqual({ kind: "changed", customerId: "cus_2" });
  });

  it("refuses what Stripe did not sign", () => {
    expect(call(event(), { secret: "whsec_other" })).toEqual({ kind: "refused" });
    expect(call(event(), { sent: event({ id: "evt_2" }) })).toEqual({ kind: "refused" });
    expect(call(event(), { timestamp: Math.floor(Date.now() / 1000) - 3600 })).toEqual({ kind: "refused" });
    expect(readStripeWebhook({ body: event(), signature: null }, { webhookSecret: SECRET, isLive: false })).toEqual({ kind: "refused" });
    expect(readStripeWebhook({ body: event(), signature: "t=1,v1=a" }, { webhookSecret: "", isLive: false })).toEqual({ kind: "refused" });
  });

  it("ignores a test event with a live key, and a live event with a test key", () => {
    expect(call(event(), { isLive: true })).toEqual({ kind: "ignored" });
    expect(call(event({ livemode: true }))).toEqual({ kind: "ignored" });
  });

  it("ignores other events, and one without a customer", () => {
    expect(call(event({ type: "charge.succeeded" }))).toEqual({ kind: "ignored" });
    expect(call(event({ data: { object: { customer: null } } }))).toEqual({ kind: "ignored" });
  });
});
