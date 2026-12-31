import { describe, expect, it } from "vitest";
import { creditsOfInvoice, type PaidInvoice } from "./paid-credits";
import type { Plan } from "./plans";

const plan: Plan = { key: "a", productId: "p", lookupKey: "l", amount: 1900, currency: "usd", credits: 100_000 };
const invoice: PaidInvoice = { id: "in_1", kind: "period", productId: "p", amount: 1900, paid: 1900,
  periodStartsAt: "2027-01-10T00:00:00.000Z", periodEndsAt: "2027-02-10T00:00:00.000Z", paidAt: "2027-01-10T00:00:00.000Z", isRefunded: false,
};

describe("creditsOfInvoice", () => {
  it("gives all credits for a paid month, until one day after it", () => {
    expect(creditsOfInvoice(invoice, plan, 1900)).toEqual({ key: "invoice:in_1", credits: 100_000, expiresAt: "2027-02-11T00:00:00.000Z" });
  });

  it("gives all credits for a month at an old price or with a discount", () => {
    expect(creditsOfInvoice({ ...invoice, amount: 1000, paid: 1000 }, plan, 1900)?.credits).toBe(100_000);
  });

  it.each(["period", "change"] as const)("gives none when a balance covered everything: %s", (kind) => {
    expect(creditsOfInvoice({ ...invoice, kind, paid: 0 }, plan, 1900)).toBeNull();
  });

  it("gives only the part of a month that was paid with money", () => {
    expect(creditsOfInvoice({ ...invoice, paid: 950 }, plan, 1900)?.credits).toBe(50_000);
  });

  it("gives none after a refund", () => {
    expect(creditsOfInvoice({ ...invoice, isRefunded: true }, plan, 1900)).toBeNull();
  });

  it("gives a late payment a whole month from its day", () => {
    expect(creditsOfInvoice({ ...invoice, paidAt: "2027-02-12T00:00:00.000Z" }, plan, 1900)?.expiresAt).toBe("2027-03-16T00:00:00.000Z");
  });

  it.each([0, -500])("gives none for an invoice of %i", (amount) => {
    expect(creditsOfInvoice({ ...invoice, amount, paid: 0 }, plan, 1900)).toBeNull();
  });

  it.each([
    [950, 50_000],
    [1, 52],
    [5000, 100_000],
  ])("gives the paid part after a change of the plan: %i", (amount, credits) => {
    expect(creditsOfInvoice({ ...invoice, kind: "change", amount, paid: amount }, plan, 1900)?.credits).toBe(credits);
  });

  it("gives none for a plan without credits, and for a change without a price", () => {
    expect(creditsOfInvoice(invoice, { ...plan, credits: 0 }, 1900)).toBeNull();
    expect(creditsOfInvoice({ ...invoice, kind: "change" }, plan, 0)).toBeNull();
  });
});
