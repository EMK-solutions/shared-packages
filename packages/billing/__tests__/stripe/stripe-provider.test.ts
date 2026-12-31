import { describe, expect, it } from "vitest";
import { createStripeProvider } from "../../stripe/stripe-provider";
import { setUpPlans } from "../../stripe/setup-plans";

/**
 * Against stripe-mock, which refuses a request that does not fit the description of the Stripe API. It keeps nothing and
 * gives fixed examples, so these tests say that Stripe understands the requests, and nothing about payments.
 */
function connection(): { secretKey: string; server: { host: string; port: number; protocol: "http" } } {
  const address = process.env.EMK_STRIPE_MOCK_URL;
  if (!address) throw new Error("Run pnpm test:stripe");
  const { hostname, port } = new URL(address);
  return { secretKey: "sk_test_123", server: { host: hostname, port: Number(port), protocol: "http" } };
}

const plan = { key: "small", productId: "app_small", lookupKey: "app_small_month", amount: 900, currency: "usd", credits: 100 };
const checkout = { customerId: "cus_1", plan, successUrl: "https://app.example/ok", cancelUrl: "https://app.example/", locale: "fr" };

describe.each([[false], [true]])("the Stripe provider, managed payments %s", (managedPayments) => {
  const provider = createStripeProvider({ ...connection(), managedPayments });

  it("makes a customer, with and without an address", async () => {
    expect(await provider.createCustomer({ organizationId: "org", email: "pat@example.com" })).toMatch(/^cus_/);
    expect(await provider.createCustomer({ organizationId: "org-2", email: null })).toMatch(/^cus_/);
  });

  it("asks for a payment page", async () => {
    // The example of stripe-mock can have no address. Then the request was accepted all the same.
    const answer = await provider.createCheckout(checkout).catch((error: { code?: string }) => error.code);
    expect(answer).toMatch(/^(https:\/\/|no_checkout_url$)/);
  });

  it("asks for the portal", async () => {
    expect(await provider.createPortalSession({ customerId: "cus_1", returnUrl: "https://app.example/", locale: "en" })).toMatch(/^https:/);
  });

  it("reads and ends", async () => {
    expect(typeof (await provider.hasCustomer("cus_1"))).toBe("boolean");
    expect(Array.isArray(await provider.listSubscriptions("cus_1"))).toBe(true);
    expect(Array.isArray(await provider.listPaidInvoices("cus_1", new Date()))).toBe(true);
    await provider.closeOpenCheckouts("cus_1");
    await provider.deleteCustomer("cus_1");
  });
});

describe("setUpPlans", () => {
  it("sends requests that Stripe understands", async () => {
    const results = await setUpPlans(connection(), [{ ...plan, name: "Small", taxCode: "txcd_10103001" }]);
    expect(results).toEqual([{ key: "small", product: "exists", price: expect.stringMatching(/^(created|replaced)$/) }]);
  });
});
