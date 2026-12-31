import { describe, expect, it } from "vitest";
import type { Plan } from "./plans";
import { chooseSubscription, isActiveStatus, isRunningStatus, type SubscriptionState } from "./subscription-state";

const planOf = (key: string, amount: number): Plan => ({ key, productId: `p_${key}`, lookupKey: `l_${key}`, amount, currency: "usd", credits: 1 });
const PLANS = [planOf("small", 900), planOf("large", 1900)];
const subscription = (id: string, status: string, product = "p_small", amount = 900): SubscriptionState => ({
  id, status, amount, productId: product, periodEndsAt: "2027-02-01T00:00:00.000Z", endsAt: null,
});

describe("the status", () => {
  it.each([
    ["active", true, true],
    ["trialing", true, true],
    ["past_due", true, true],
    ["unpaid", false, true],
    ["paused", false, true],
    ["incomplete", false, false],
    ["incomplete_expired", false, false],
    ["canceled", false, false],
    ["a word of tomorrow", false, false],
  ])("%s: active %s, running %s", (status, active, running) => {
    expect([isActiveStatus(status), isRunningStatus(status)]).toEqual([active, running]);
  });
});

describe("chooseSubscription", () => {
  it("finds none", () => expect(chooseSubscription([], PLANS)).toEqual({ kind: "none" }));

  it("prefers an active one to a more expensive one that is over", () => {
    const list = [subscription("old", "canceled", "p_large", 1900), subscription("new", "active")];
    expect(chooseSubscription(list, PLANS)).toMatchObject({ kind: "chosen", subscription: { id: "new" }, plan: { key: "small" }, hasDuplicates: false });
  });

  it("takes the most expensive of two active ones, and says that there are two", () => {
    const list = [subscription("a", "active"), subscription("b", "active", "p_large", 1900)];
    expect(chooseSubscription(list, PLANS)).toMatchObject({ subscription: { id: "b" }, hasDuplicates: true });
  });

  it("keeps the last one that is over, for the page", () => {
    expect(chooseSubscription([subscription("a", "canceled")], PLANS)).toMatchObject({ kind: "chosen", subscription: { status: "canceled" } });
  });

  it("shows the later of two that are over, not the more expensive one", () => {
    const old = { ...subscription("old", "canceled", "p_large", 1900), periodEndsAt: "2026-05-01T00:00:00.000Z" };
    expect(chooseSubscription([old, subscription("new", "canceled")], PLANS)).toMatchObject({ subscription: { id: "new" } });
  });

  it("reports a running subscription for an unknown product, and leaves out one that is over", () => {
    expect(chooseSubscription([subscription("a", "active", "p_x")], PLANS)).toEqual({ kind: "unknown_product", productId: "p_x" });
    expect(chooseSubscription([subscription("a", "canceled", "p_x")], PLANS)).toEqual({ kind: "none" });
  });
});
