// @vitest-environment jsdom

import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { UsageSummary } from "../core/usage-summary";
import { NOW, renderUsage, summaryWith } from "./testing/render-usage";
import { UsagePanel } from "./usage-panel";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

/** What a person reads, from top to bottom. The space in a French number is a narrow one that does not break. */
function show(values: Partial<UsageSummary>, locale: "en" | "fr" = "en", timeZone?: string, now = NOW): string[] {
  const { container } = renderUsage(<UsagePanel summary={summaryWith(values)} now={now} />, locale, timeZone);
  return [...container.querySelectorAll("p, dl > div")].map((line) =>
    [...line.childNodes].map((node) => node.textContent).join(" | ").replaceAll("\u202f", " "),
  );
}

function readBar(): { name: string | null; value: number; width: string; color: string } {
  const bar = screen.getByRole("progressbar");
  expect(bar.getAttribute("aria-valuemin")).toBe("0");
  expect(bar.getAttribute("aria-valuemax")).toBe("100");
  const fill = bar.firstElementChild as HTMLElement;
  const color = ["bg-primary", "bg-current", "text-destructive"].filter((name) => fill.classList.contains(name)).join(" ");
  return { name: bar.getAttribute("aria-label"), value: Number(bar.getAttribute("aria-valuenow")), width: fill.style.width, color };
}

describe("UsagePanel", () => {
  it("shows an organization that used nothing", () => {
    expect(show({})).toEqual(["Monthly credits used: 0 of 3,000", "Credits left | 3,000", "New monthly credits come on February 1."]);
    expect(readBar()).toEqual({ name: "Monthly credits used", value: 0, width: "0%", color: "bg-primary" });
  });

  it("shows it in French", () => {
    expect(show({}, "fr")).toEqual([
      "Crédits mensuels utilisés\u00a0: 0 sur 3 000",
      "Crédits restants | 3 000",
      "De nouveaux crédits mensuels arrivent le 1er février.",
    ]);
    expect(readBar().name).toBe("Crédits mensuels utilisés");
  });

  it("fits one credit in both languages", () => {
    expect(show({ monthlyCredits: 1, creditsLeft: 1 })[0]).toBe("Monthly credits used: 0 of 1");
    cleanup();
    expect(show({ usedCredits: 1, creditsLeft: 2999 }, "fr")[0]).toBe("Crédits mensuels utilisés\u00a0: 1 sur 3 000");
  });

  it("shows half of the allowance", () => {
    expect(show({ usedCredits: 1500, creditsLeft: 1500 })[0]).toBe("Monthly credits used: 1,500 of 3,000");
    expect(readBar()).toMatchObject({ value: 50, width: "50%", color: "bg-primary" });
  });

  it("does not show a full bar while a credit is left", () => {
    show({ usedCredits: 2999, creditsLeft: 1 });
    expect(readBar()).toMatchObject({ value: 99, color: "bg-primary" });
  });

  it("shows an allowance that is exactly used up", () => {
    expect(show({ usedCredits: 3000, creditsLeft: 0 })).toEqual([
      "Monthly credits used: 3,000 of 3,000",
      "Credits left | 0",
      "New monthly credits come on February 1.",
      "The credits are used up. New ones come on February 1.",
    ]);
    expect(readBar()).toMatchObject({ value: 100, width: "100%", color: "bg-current text-destructive" });
  });

  it("shows the real numbers above the allowance, and the bar stays full", () => {
    expect(show({ usedCredits: 4200, creditsLeft: 0, onLimit: "warn" }, "fr")).toEqual([
      "Crédits mensuels utilisés\u00a0: 4 200 sur 3 000",
      "Crédits restants | 0",
      "De nouveaux crédits mensuels arrivent le 1er février.",
      "Les crédits de ce mois sont épuisés. Tout continue de fonctionner.",
    ]);
    expect(readBar()).toMatchObject({ value: 100, width: "100%", color: "bg-current text-destructive" });
  });

  it("shows no bar without an allowance", () => {
    expect(show({ monthlyCredits: 0, creditsLeft: 0 })).toEqual(["Credits left | 0", "The credits are used up."]);
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("shows the bar when something counted against an allowance of 0", () => {
    expect(show({ monthlyCredits: 0, usedCredits: 5, creditsLeft: 0 })[0]).toBe("Monthly credits used: 5 of 0");
    expect(readBar()).toMatchObject({ value: 100, color: "bg-current text-destructive" });
  });

  it("shows an allowance of 0 with prepaid credits as not used up", () => {
    expect(show({ monthlyCredits: 0, creditsLeft: 50, prepaidCreditsLeft: 50 })).toEqual([
      "Credits left | 50",
      "Prepaid credits left | 50",
    ]);
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("shows reserved and prepaid credits, and counts only the allowance in the sentence and the bar", () => {
    const values = {
      usedCredits: 3200,
      usedPrepaidCredits: 200,
      reservedCredits: 40,
      prepaidCreditsLeft: 1800,
      creditsLeft: 1760,
      prepaidExpiresAt: "2027-03-15T09:30:00.123456+00:00",
    };
    expect(show(values)).toEqual([
      "Monthly credits used: 3,000 of 3,000",
      "Credits left | 1,760",
      "Reserved for work in progress | 40",
      "Prepaid credits left | 1,800",
      "The next prepaid credits expire on March 15.",
      "New monthly credits come on February 1.",
    ]);
    expect(readBar()).toMatchObject({ value: 100, color: "bg-primary" });
    cleanup();
    expect(show(values, "fr").slice(1, 5)).toEqual([
      "Crédits restants | 1 760",
      "Réservés pour les opérations en cours | 40",
      "Crédits prépayés restants | 1 800",
      "Les prochains crédits prépayés expirent le 15 mars.",
    ]);
  });

  it("names no date for prepaid credits without an end", () => {
    const lines = show({ prepaidCreditsLeft: 10, creditsLeft: 3010 });
    expect(lines).toContain("Prepaid credits left | 10");
    expect(lines.filter((line) => line.includes("expire"))).toEqual([]);
  });

  it("adds the year to a day of another year", () => {
    const values = { usedCredits: 3000, prepaidCreditsLeft: 1000, prepaidExpiresAt: "2028-04-01T00:00:00+00:00" };
    expect(show(values).slice(-2)).toEqual(["The next prepaid credits expire on April 1, 2028.", "New monthly credits come on February 1."]);
    cleanup();
    expect(show(values, "fr").slice(-2)).toEqual([
      "Les prochains crédits prépayés expirent le 1er avril 2028.",
      "De nouveaux crédits mensuels arrivent le 1er février.",
    ]);
  });

  it.each(["America/Los_Angeles", "Pacific/Kiritimati"])("takes the present year in UTC, also in %s", (timeZone) => {
    vi.stubEnv("TZ", timeZone);
    const values = { prepaidCreditsLeft: 5, prepaidExpiresAt: "2027-01-01T00:00:00+00:00" };
    const lastSecond = show(values, "en", timeZone, new Date("2026-12-31T23:59:59Z"));
    expect(lastSecond).toContain("The next prepaid credits expire on January 1, 2027.");
    cleanup();
    const firstSecond = show(values, "en", timeZone, new Date("2027-01-01T00:00:00Z"));
    expect(firstSecond).toContain("The next prepaid credits expire on January 1.");
  });

  it.each(["America/Los_Angeles", "Pacific/Kiritimati"])("shows the day in UTC for a person in %s", (timeZone) => {
    vi.stubEnv("TZ", timeZone);
    expect(new Date("2027-01-01T12:00:00Z").getTimezoneOffset()).not.toBe(0);
    for (const ofTheApp of [undefined, timeZone]) {
      expect(show({ prepaidExpiresAt: "2027-01-31T23:59:59+00:00" }, "en", ofTheApp).slice(-2)).toEqual([
        "The next prepaid credits expire on January 31.",
        "New monthly credits come on February 1.",
      ]);
      cleanup();
    }
  });

  it("names each amount for a screen reader", () => {
    show({ reservedCredits: 40, creditsLeft: 2960 });
    expect(screen.getAllByRole("term").map((term) => term.textContent)).toEqual(["Credits left", "Reserved for work in progress"]);
    expect(screen.getAllByRole("definition").map((value) => value.textContent)).toEqual(["2,960", "40"]);
  });
});
