import { describe, expect, it } from "vitest";
import { checkPlans, type Plan } from "./plans";

const plan: Plan = { key: "a", productId: "p_a", lookupKey: "l_a", amount: 900, currency: "usd", credits: 100 };

describe("checkPlans", () => {
  it("returns a good list, also with a plan without credits", () => {
    const plans = [plan, { ...plan, key: "b", productId: "p_b", lookupKey: "l_b", credits: 0 }];
    expect(checkPlans(plans)).toBe(plans);
  });

  it.each([
    ["the same key", [plan, { ...plan, productId: "x", lookupKey: "x" }]],
    ["the same product", [plan, { ...plan, key: "x", lookupKey: "x" }]],
    ["the same lookup key", [plan, { ...plan, key: "x", productId: "x" }]],
    ["an empty key", [{ ...plan, key: " " }]],
    ["an amount of 0", [{ ...plan, amount: 0 }]],
    ["a part of a cent", [{ ...plan, amount: 9.5 }]],
    ["negative credits", [{ ...plan, credits: -1 }]],
    ["more credits than a grant can hold", [{ ...plan, credits: 1_000_000_000_001 }]],
    ["a currency in capitals", [{ ...plan, currency: "USD" }]],
  ])("refuses %s", (_name, plans) => {
    expect(() => checkPlans(plans)).toThrow(RangeError);
  });
});
