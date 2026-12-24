import { describe, expect, it } from "vitest";
import { allowanceUsed, usageLevel, type UsageSummary } from "./usage-summary";

function summaryWith(values: Partial<UsageSummary>): UsageSummary {
  return {
    onLimit: "stop",
    monthlyCredits: 100,
    usedCredits: 0,
    usedPrepaidCredits: 0,
    reservedCredits: 0,
    prepaidCreditsLeft: 0,
    creditsLeft: 0,
    resetsAt: "2027-01-01T00:00:00+00:00",
    prepaidExpiresAt: null,
    ...values,
  };
}

describe("allowanceUsed", () => {
  it("leaves out what prepaid credits paid for", () => {
    expect(allowanceUsed(summaryWith({ usedCredits: 130, usedPrepaidCredits: 30 }))).toBe(100);
  });

  it("can be above the allowance", () => {
    expect(allowanceUsed(summaryWith({ usedCredits: 130 }))).toBe(130);
  });
});

describe("usageLevel", () => {
  it.each<[string, Partial<UsageSummary>, string]>([
    ["nothing used", {}, "normal"],
    ["21% left", { usedCredits: 79 }, "normal"],
    ["20% left", { usedCredits: 80 }, "near"],
    ["one credit left", { usedCredits: 99 }, "near"],
    ["0 left", { usedCredits: 100 }, "reached"],
    ["above the limit", { usedCredits: 140 }, "reached"],
    ["an allowance of 0", { monthlyCredits: 0 }, "reached"],
    ["an allowance of 0 and the last prepaid credit", { monthlyCredits: 0, usedCredits: 999, usedPrepaidCredits: 999, prepaidCreditsLeft: 1 }, "normal"],
    ["everything reserved and nothing used", { reservedCredits: 100, creditsLeft: 0 }, "normal"],
    ["a used allowance and many prepaid credits", { usedCredits: 100, prepaidCreditsLeft: 26 }, "normal"],
    ["a used allowance and few prepaid credits", { usedCredits: 100, prepaidCreditsLeft: 25 }, "near"],
    ["usage above the allowance does not lower the prepaid credits", { usedCredits: 500, prepaidCreditsLeft: 26 }, "normal"],
    ["prepaid credits used and the allowance raised after it", { usedCredits: 130, usedPrepaidCredits: 80 }, "normal"],
  ])("%s", (_name, values, level) => {
    expect(usageLevel(summaryWith(values))).toBe(level);
  });

  it("is the same for both kinds of limit", () => {
    expect(usageLevel(summaryWith({ onLimit: "warn", usedCredits: 100 }))).toBe("reached");
  });
});
