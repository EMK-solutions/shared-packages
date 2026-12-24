// @vitest-environment jsdom

import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { UsageSummary } from "../core/usage-summary";
import { NOW, renderUsage, summaryWith } from "./testing/render-usage";
import { UsageNotice } from "./usage-notice";

afterEach(cleanup);

const NEAR = { usedCredits: 2400, creditsLeft: 600 };
const REACHED = { usedCredits: 3000, creditsLeft: 0 };
const NO_ALLOWANCE = { monthlyCredits: 0, creditsLeft: 0 };

describe("UsageNotice", () => {
  it.each<[string, "en" | "fr", Partial<UsageSummary>, string]>([
    ["near, stop", "en", NEAR, "Few credits are left this month."],
    ["near, warn", "en", { ...NEAR, onLimit: "warn" }, "Few credits are left this month."],
    ["reached, stop", "en", REACHED, "The credits are used up. New ones come on February 1."],
    ["reached, warn", "en", { ...REACHED, onLimit: "warn" }, "The credits of this month are used up. Everything keeps working."],
    ["near, stop", "fr", NEAR, "Il reste peu de crédits ce mois-ci."],
    ["near, warn", "fr", { ...NEAR, onLimit: "warn" }, "Il reste peu de crédits ce mois-ci."],
    ["reached, stop", "fr", REACHED, "Les crédits sont épuisés. De nouveaux crédits arrivent le 1er février."],
    ["reached, warn", "fr", { ...REACHED, onLimit: "warn" }, "Les crédits de ce mois sont épuisés. Tout continue de fonctionner."],
    ["no allowance, stop", "en", NO_ALLOWANCE, "The credits are used up."],
    ["no allowance, warn", "en", { ...NO_ALLOWANCE, onLimit: "warn" }, "The credits are used up. Everything keeps working."],
    ["no allowance, stop", "fr", NO_ALLOWANCE, "Les crédits sont épuisés."],
    ["no allowance, warn", "fr", { ...NO_ALLOWANCE, onLimit: "warn" }, "Les crédits sont épuisés. Tout continue de fonctionner."],
  ])("%s in %s", (_name, locale, values, text) => {
    renderUsage(<UsageNotice summary={summaryWith(values)} now={NOW} />, locale);
    expect(screen.getByRole("status").textContent).toBe(text);
  });

  it.each(["stop", "warn"] as const)("shows nothing before that with %s, also not the link", (onLimit) => {
    const summary = summaryWith({ onLimit, usedCredits: 2399, creditsLeft: 601 });
    const { container } = renderUsage(
      <UsageNotice summary={summary} now={NOW}>
        <a href="/usage">Show usage</a>
      </UsageNotice>,
    );
    expect(container.innerHTML).toBe("");
  });

  it("shows the link of the app after the text", () => {
    renderUsage(
      <UsageNotice summary={summaryWith(NEAR)} now={NOW}>
        <a href="/usage">Show usage</a>
      </UsageNotice>,
    );
    const status = screen.getByRole("status");
    expect(status.lastElementChild).toBe(screen.getByRole("link", { name: "Show usage" }));
    expect(status.textContent).toBe("Few credits are left this month. Show usage");
  });

  it.each([
    ["en", "The credits are used up. New ones come on January 1, 2027."],
    ["fr", "Les crédits sont épuisés. De nouveaux crédits arrivent le 1er janvier 2027."],
  ] as const)("adds the year in December, in %s", (locale, text) => {
    const summary = summaryWith({ ...REACHED, resetsAt: "2027-01-01T00:00:00+00:00" });
    renderUsage(<UsageNotice summary={summary} now={new Date("2026-12-20T12:00:00Z")} />, locale);
    expect(screen.getByRole("status").textContent).toBe(text);
  });
});
