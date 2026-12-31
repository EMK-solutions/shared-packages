import { describe, expect, it } from "vitest";
import type { BillingClient } from "./billing-client";
import { syncAll } from "./sync-all";
import { FakeProvider, NOW, PLANS, subscriptionWith } from "./testing/fake-provider";

/** A database with these customers. `asked` holds each customer that a run was started for. */
function databaseWith(customers: string[]): BillingClient & { asked: string[] } {
  const sorted = [...customers].sort();
  const asked: string[] = [];
  return {
    asked,
    async rpc(name, args = {}) {
      const id = args.p_customer_id as string | null;
      const answers: Record<string, () => unknown> = {
        billing_customers_after: () => sorted.filter((customer) => customer > (id ?? "")).slice(0, args.p_limit as number),
        start_subscription_sync: () => {
          asked.push(id ?? "");
          return sorted.includes(id ?? "") ? [{ tenant_id: `org_${id}`, sync: 1 }] : [];
        },
        apply_subscription: () => "applied",
      };
      return { data: answers[name](), error: null };
    },
  };
}
const names = (count: number): string[] => Array.from({ length: count }, (_, index) => `cus_${String(index).padStart(4, "0")}`);
const LATER = new Date(NOW.getTime() + 60_000);

describe("syncAll", () => {
  it("reads every customer once, over several pages", async () => {
    const client = databaseWith(names(250));
    const result = await syncAll({ client, provider: new FakeProvider(), plans: PLANS }, { now: () => NOW, endsAt: LATER });
    expect(result).toEqual({ synced: 250, failed: [], duplicates: [], strangers: [], isComplete: true });
    expect(client.asked).toEqual(names(250));
  });

  it("goes on after a customer that fails, and reports double payments and strangers", async () => {
    const provider = new FakeProvider();
    provider.subscriptions.set("cus_a", [subscriptionWith({ productId: "unknown" })]);
    provider.subscriptions.set("cus_b", [subscriptionWith(), subscriptionWith({ id: "sub_2" })]);
    provider.subscriptions.set("cus_gone", [subscriptionWith()]);
    const result = await syncAll({ client: databaseWith(["cus_a", "cus_b"]), provider, plans: PLANS }, { now: () => NOW, endsAt: LATER });
    expect(result).toEqual({ synced: 1, failed: ["cus_a"], duplicates: ["cus_b"], strangers: ["cus_gone"], isComplete: true });
  });

  it("looks at those who pay first", async () => {
    const provider = new FakeProvider();
    provider.subscriptions.set("cus_0009", [subscriptionWith()]);
    const client = databaseWith(names(12));
    await syncAll({ client, provider, plans: PLANS }, { now: () => NOW, endsAt: LATER });
    expect(client.asked).toEqual(["cus_0009", ...names(12).filter((name) => name !== "cus_0009")]);
  });

  it("stops when the time is over", async () => {
    let calls = 0;
    const now = (): Date => (++calls > 4 ? LATER : NOW);
    const result = await syncAll({ client: databaseWith(names(50)), provider: new FakeProvider(), plans: PLANS }, { now, endsAt: LATER });
    expect(result.isComplete).toBe(false);
    expect(result.synced).toBeLessThan(5);
  });

  it("is not complete when a list cannot be read", async () => {
    const provider = new FakeProvider();
    provider.failing.add("runningCustomers");
    const options = { now: () => NOW, endsAt: LATER };
    expect(await syncAll({ client: databaseWith([]), provider, plans: PLANS }, options)).toMatchObject({ failed: ["api_down"], isComplete: false });
    expect(await syncAll({ client: databaseWith(["cus_a"]), provider, plans: PLANS }, options)).toMatchObject({ synced: 1, isComplete: false });
    const client: BillingClient = { rpc: async () => ({ data: null, error: { code: "57014", message: "Timeout" } }) };
    expect(await syncAll({ client, provider: new FakeProvider(), plans: PLANS }, options)).toMatchObject({ synced: 0, isComplete: false });
  });
});
