import { describe, expect, it } from "vitest";
import { endCustomer } from "./end-customer";
import { openPortal } from "./open-portal";
import { providerErrorCode } from "./payment-provider";
import { startCheckout } from "./start-checkout";
import { syncCustomer } from "./sync-customer";
import { fakeClient, type FakeClient } from "./testing/fake-client";
import { FakeProvider, invoiceWith, NOW, PLANS, subscriptionWith } from "./testing/fake-provider";

const RUN = { data: [{ tenant_id: "org", sync: 7 }] };
const REQUEST = { organizationId: "org", planKey: "small", email: null, successUrl: "https://app.example/ok", cancelUrl: "https://app.example/", locale: "en" };

function setUp(...answers: Parameters<typeof fakeClient>): { client: FakeClient; provider: FakeProvider; deps: { client: FakeClient; provider: FakeProvider; plans: typeof PLANS } } {
  const client = fakeClient(...answers);
  const provider = new FakeProvider();
  return { client, provider, deps: { client, provider, plans: PLANS } };
}

describe("syncCustomer", () => {
  it("stores the plan and gives the credits of the paid invoice", async () => {
    const { client, provider, deps } = setUp(RUN, { data: "applied" }, { data: true });
    provider.subscriptions.set("cus", [subscriptionWith()]);
    provider.invoices.set("cus", [invoiceWith()]);
    expect(await syncCustomer(deps, "cus", NOW)).toEqual({ kind: "synced", hasDuplicates: false });
    expect(client.calls.map(([name]) => name)).toEqual(["start_subscription_sync", "apply_subscription", "grant_credits"]);
    expect(client.calls[1][1]).toMatchObject({ p_sync: 7, p_plan_key: "small", p_status: "active", p_is_active: true });
    expect(client.calls[2][1]).toMatchObject({ p_tenant_id: "org", p_grant_key: "invoice:in_1", p_credits: 40_000 });
  });

  it("gives no credits when the renewal is not paid", async () => {
    const { client, provider, deps } = setUp(RUN, { data: "applied" });
    provider.subscriptions.set("cus", [subscriptionWith({ status: "past_due" })]);
    expect(await syncCustomer(deps, "cus", NOW)).toMatchObject({ kind: "synced" });
    expect(client.calls).toHaveLength(2);
    expect(client.calls[1][1]).toMatchObject({ p_status: "past_due", p_is_active: true });
  });

  it("gives no credits for a plan without them", async () => {
    const { client, provider, deps } = setUp(RUN, { data: "applied" });
    provider.subscriptions.set("cus", [subscriptionWith({ productId: "app_plain" })]);
    provider.invoices.set("cus", [invoiceWith({ productId: "app_plain", amount: 500 })]);
    expect(await syncCustomer(deps, "cus", NOW)).toMatchObject({ kind: "synced" });
    expect(client.calls).toHaveLength(2);
  });

  it("still gives paid credits when a later run wrote the state", async () => {
    const { client, provider, deps } = setUp(RUN, { data: "outdated" }, { data: false });
    provider.invoices.set("cus", [invoiceWith()]);
    expect(await syncCustomer(deps, "cus", NOW)).toMatchObject({ kind: "synced" });
    expect(client.calls).toHaveLength(3);
  });

  it("stores an empty state without a subscription", async () => {
    const { client, deps } = setUp(RUN, { data: "applied" });
    await syncCustomer(deps, "cus", NOW);
    expect(client.calls[1][1]).toMatchObject({ p_subscription_id: null, p_plan_key: null, p_status: null, p_is_active: false });
  });

  it("asks the payment service nothing about an unknown customer", async () => {
    const { provider, deps } = setUp({ data: [] });
    expect(await syncCustomer(deps, "cus", NOW)).toEqual({ kind: "unknown_customer" });
    expect(provider.calls).toEqual([]);
  });

  it("stores an empty state for a customer that is gone at the payment service", async () => {
    const { client, provider, deps } = setUp(RUN, { data: "applied" });
    provider.subscriptions.set("cus", [subscriptionWith()]);
    provider.gone.add("cus");
    expect(await syncCustomer(deps, "cus", NOW)).toEqual({ kind: "synced", hasDuplicates: false });
    expect(client.calls[1][1]).toMatchObject({ p_status: null, p_is_active: false });
  });

  it("ends the credits of a refund, and gives none for it", async () => {
    const { client, provider, deps } = setUp(RUN, { data: "applied" }, { data: true });
    provider.invoices.set("cus", [invoiceWith({ isRefunded: true })]);
    expect(await syncCustomer(deps, "cus", NOW)).toMatchObject({ kind: "synced" });
    expect(client.calls[2]).toEqual(["withdraw_credits", { p_tenant_id: "org", p_grant_key: "invoice:in_1" }]);
    expect(client.calls).toHaveLength(3);
  });

  it("leaves out an old invoice whose credits would be over, also of a plan that is gone", async () => {
    const { client, provider, deps } = setUp(RUN, { data: "applied" });
    const old = { periodStartsAt: "2026-10-10T00:00:00Z", periodEndsAt: "2026-11-10T00:00:00Z", paidAt: "2026-10-10T00:00:00Z" };
    provider.invoices.set("cus", [invoiceWith({ ...old, productId: "gone" })]);
    expect(await syncCustomer(deps, "cus", NOW)).toMatchObject({ kind: "synced" });
    expect(client.calls).toHaveLength(2);
  });

  it.each([
    ["a subscription", (provider: FakeProvider) => provider.subscriptions.set("cus", [subscriptionWith({ productId: "x" })])],
    ["an invoice", (provider: FakeProvider) => provider.invoices.set("cus", [invoiceWith({ productId: "x" })])],
  ])("writes nothing for %s of an unknown product", async (_name, prepare) => {
    const { client, provider, deps } = setUp(RUN);
    prepare(provider);
    expect(await syncCustomer(deps, "cus", NOW)).toEqual({ kind: "failed", code: "unknown_product" });
    expect(client.calls).toHaveLength(1);
  });

  it("fails with a code when the payment service or the database fails", async () => {
    const down = setUp(RUN);
    down.provider.failing.add("listPaidInvoices");
    expect(await syncCustomer(down.deps, "cus", NOW)).toEqual({ kind: "failed", code: "api_down" });

    const refused = setUp(RUN, { data: "applied" }, { error: { code: "57014", message: "Timeout" } });
    refused.provider.invoices.set("cus", [invoiceWith()]);
    expect(await syncCustomer(refused.deps, "cus", NOW)).toEqual({ kind: "failed", code: "57014" });
  });
});

describe("startCheckout", () => {
  it("makes a customer at the first payment and uses the stored one", async () => {
    const { client, provider, deps } = setUp({ data: null }, { data: "cus_first" });
    expect(await startCheckout(deps, REQUEST)).toEqual({ kind: "ready", url: "https://pay.example/small" });
    expect(client.calls[1]).toEqual(["save_billing_customer", { p_tenant_id: "org", p_customer_id: "cus_org" }]);
    expect(provider.calls).toEqual(["createCustomer", "closeOpenCheckouts", "listSubscriptions", "createCheckout"]);
  });

  it.each(["active", "past_due", "unpaid", "paused"])("refuses a second subscription beside one that is %s", async (status) => {
    const { provider, deps } = setUp({ data: "cus" });
    provider.subscriptions.set("cus", [subscriptionWith({ status })]);
    expect(await startCheckout(deps, REQUEST)).toEqual({ kind: "already_subscribed" });
    expect(provider.calls).not.toContain("createCheckout");
  });

  it.each(["canceled", "incomplete"])("allows a new one after one that is %s", async (status) => {
    const { provider, deps } = setUp({ data: "cus" });
    provider.subscriptions.set("cus", [subscriptionWith({ status })]);
    expect(await startCheckout(deps, REQUEST)).toMatchObject({ kind: "ready" });
  });

  it("replaces a customer that is gone at the payment service", async () => {
    const { client, provider, deps } = setUp({ data: "cus_gone" }, { data: "cus_org" });
    provider.gone.add("cus_gone");
    expect(await startCheckout(deps, REQUEST)).toMatchObject({ kind: "ready" });
    expect(client.calls[1]).toEqual(["replace_billing_customer", { p_tenant_id: "org", p_gone_customer_id: "cus_gone", p_customer_id: "cus_org" }]);
  });

  it("knows only the plans of the app", async () => {
    const { client, provider, deps } = setUp();
    expect(await startCheckout(deps, { ...REQUEST, planKey: "free" })).toEqual({ kind: "unknown_plan" });
    expect([client.calls, provider.calls]).toEqual([[], []]);
  });

  it.each(["createCustomer", "closeOpenCheckouts", "createCheckout"])("fails with a code when %s fails", async (name) => {
    const { provider, deps } = setUp({ data: null }, { data: "cus" });
    provider.failing.add(name);
    expect(await startCheckout(deps, REQUEST)).toEqual({ kind: "failed", code: "api_down" });
  });
});

describe("openPortal", () => {
  const request = { organizationId: "org", returnUrl: "https://app.example/", locale: "fr" };
  it("opens the page of the customer", async () => {
    expect(await openPortal(setUp({ data: "cus" }).deps, request)).toEqual({ kind: "ready", url: "https://pay.example/portal" });
  });
  it("needs a customer", async () => {
    expect(await openPortal(setUp({ data: null }).deps, request)).toEqual({ kind: "no_customer" });
  });
});

describe("endCustomer", () => {
  it("ends the customer once", async () => {
    const provider = new FakeProvider();
    expect(await endCustomer(provider, "cus")).toEqual({ kind: "ended" });
    expect(provider.calls).toHaveLength(1);
  });
  it("gives up after three tries", async () => {
    const provider = new FakeProvider();
    provider.failing.add("deleteCustomer");
    expect(await endCustomer(provider, "cus")).toEqual({ kind: "failed", code: "api_down" });
    expect(provider.calls).toHaveLength(3);
  });
});

describe("providerErrorCode", () => {
  it.each([
    [{ code: "rate_limit", type: "StripeRateLimitError" }, "rate_limit"],
    [{ type: "StripeConnectionError" }, "StripeConnectionError"],
    [{ code: "No customer pat@example.com" }, "payment_service"],
    [new Error("pat@example.com"), "payment_service"],
    [null, "payment_service"],
  ])("reads only a short code: %o", (error, code) => expect(providerErrorCode(error)).toBe(code));
});
