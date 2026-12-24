// @vitest-environment jsdom

import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { UsageSummary } from "../core/usage-summary";
import { renderUsage, summaryWith } from "./testing/render-usage";
import { UsageNotice } from "./usage-notice";

afterEach(cleanup);

const NEAR = { usedCredits: 2400, creditsLeft: 600 };
const REACHED = { usedCredits: 3000, creditsLeft: 0 };

describe("UsageNotice", () => {
  it.each<[string, "en" | "fr", Partial<UsageSummary>, string]>([
    ["near, stop", "en", NEAR, "Few credits are left this month."],
    ["near, warn", "en", { ...NEAR, onLimit: "warn" }, "Few credits are left this month."],
    ["reached, stop", "en", REACHED, "The credits are used up. New ones come on January 1."],
    ["reached, warn", "en", { ...REACHED, onLimit: "warn" }, "The credits of this month are used up. Everything keeps working."],
    ["near, stop", "fr", NEAR, "Il reste peu de crédits ce mois-ci."],
    ["near, warn", "fr", { ...NEAR, onLimit: "warn" }, "Il reste peu de crédits ce mois-ci."],
    ["reached, stop", "fr", REACHED, "Les crédits sont épuisés. De nouveaux crédits arrivent le 1 janvier."],
    ["reached, warn", "fr", { ...REACHED, onLimit: "warn" }, "Les crédits de ce mois sont épuisés. Tout continue de fonctionner."],
  ])("%s in %s", (_name, locale, values, text) => {
    renderUsage(<UsageNotice summary={summaryWith(values)} />, locale);
    expect(screen.getByRole("status").textContent).toBe(text);
  });

  it.each(["stop", "warn"] as const)("shows nothing before that with %s, also not the link", (onLimit) => {
    const summary = summaryWith({ onLimit, usedCredits: 2399, creditsLeft: 601 });
    const { container } = renderUsage(
      <UsageNotice summary={summary}>
        <a href="/usage">Show usage</a>
      </UsageNotice>,
    );
    expect(container.innerHTML).toBe("");
  });

  it("shows the link of the app after the text", () => {
    renderUsage(
      <UsageNotice summary={summaryWith(NEAR)}>
        <a href="/usage">Show usage</a>
      </UsageNotice>,
    );
    const status = screen.getByRole("status");
    expect(status.lastElementChild).toBe(screen.getByRole("link", { name: "Show usage" }));
    expect(status.textContent).toBe("Few credits are left this month. Show usage");
  });
});
