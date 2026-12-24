"use client";

import type { UsageSummary } from "@emk/billing/core/usage-summary";
import { usageMessagesFor } from "@emk/billing/messages";
import { UsagePanel } from "@emk/billing/ui/usage-panel";
import { IntlProvider } from "use-intl";

/** The limit is reached, so the page has every part of the panel. */
const summary: UsageSummary = {
  onLimit: "stop",
  monthlyCredits: 3000,
  usedCredits: 3200,
  usedPrepaidCredits: 0,
  reservedCredits: 40,
  prepaidCreditsLeft: 0,
  creditsLeft: 0,
  resetsAt: "2027-02-01T00:00:00+00:00",
  prepaidExpiresAt: null,
};

export function Usage(): React.JSX.Element {
  return (
    <IntlProvider locale="en" messages={{ usage: usageMessagesFor("en") }}>
      <UsagePanel summary={summary} now={new Date("2027-01-15T12:00:00Z")} />
    </IntlProvider>
  );
}
