import { describe, expect, it } from "vitest";
import { creditsForCost, microsFromUsd } from "./credits";

const INVALID = [-1, -0.000001, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];

describe("microsFromUsd", () => {
  it.each([
    ["nothing", 0, 0],
    ["one micro", 0.000001, 1],
    ["a part of a micro", 0.0000001, 1],
    ["the smallest number", Number.MIN_VALUE, 1],
    ["a little more than one micro", 0.0000011, 2],
    ["one dollar", 1, 1_000_000],
    ["a price that has no exact number", 1.1, 1_100_000],
    ["one million dollars and one micro", 1_000_000.000001, 1_000_000_000_001],
  ])("converts %s", (_name, usd, micros) => {
    expect(microsFromUsd(usd)).toBe(micros);
  });

  it("adds nothing for a rounding error of the calculation", () => {
    expect(0.1 + 0.2).toBeGreaterThan(0.3);
    expect(microsFromUsd(0.1 + 0.2)).toBe(300_000);
    let sum = 0;
    for (let index = 0; index < 1000; index += 1) sum += 0.000007;
    expect(microsFromUsd(sum)).toBe(7000);
  });

  it.each([...INVALID, 1e300, 1e10])("refuses %d", (usd) => {
    expect(() => microsFromUsd(usd)).toThrow(RangeError);
  });
});

describe("creditsForCost", () => {
  it.each([
    ["nothing", 0, 0],
    ["the smallest cost", 1, 1],
    ["one micro less than a credit", 999, 1],
    ["exactly one credit", 1000, 1],
    ["one micro more", 1001, 2],
    ["exactly 500 credits", 500_000, 500],
  ])("converts %s", (_name, costMicros, credits) => {
    expect(creditsForCost(costMicros, 1000)).toBe(credits);
  });

  it("gives as many credits as micros at a rate of 1", () => {
    expect(creditsForCost(123, 1)).toBe(123);
  });

  it.each(INVALID)("refuses the cost %d", (cost) => {
    expect(() => creditsForCost(cost, 1000)).toThrow(RangeError);
  });

  it.each([0, ...INVALID])("refuses the rate %d", (rate) => {
    expect(() => creditsForCost(1000, rate)).toThrow(RangeError);
    expect(() => creditsForCost(0, rate)).toThrow(RangeError);
  });

  it("refuses an amount that is too large", () => {
    expect(() => creditsForCost(Number.MAX_SAFE_INTEGER, 0.1)).toThrow(RangeError);
  });
});
