"use client";

import type { UsageSummary } from "@emk/billing/core/usage-summary";
import { usageMessagesFor } from "@emk/billing/messages";
import { paymentMessagesFor } from "@emk/billing/messages/payments";
import { PlanCards } from "@emk/billing/ui/plan-cards";
import { SubscriptionPanel } from "@emk/billing/ui/subscription-panel";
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

const plan = { key: "small", name: "Small", amount: 900, currency: "usd", credits: 100 };
const subscription = { planKey: "small", status: "active", isActive: true, periodEndsAt: "2027-02-10T00:00:00+00:00", endsAt: null };

export function Usage(): React.JSX.Element {
  return (
    <IntlProvider locale="en" messages={{ usage: usageMessagesFor("en"), payments: paymentMessagesFor("en") }}>
      <UsagePanel summary={summary} now={new Date("2027-01-15T12:00:00Z")} />
      <PlanCards plans={[plan]} onChoose={() => {}} />
      <SubscriptionPanel subscription={subscription} planName="Small" now={new Date("2027-01-15T12:00:00Z")} onManage={() => {}} />
    </IntlProvider>
  );
}
