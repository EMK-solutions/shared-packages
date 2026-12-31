import type { ReactElement } from "react";
import { render, type RenderResult } from "@testing-library/react";
import { IntlProvider } from "use-intl";
import type { UsageSummary } from "../../core/usage-summary";
import { usageMessages } from "../../messages";
import { paymentMessages } from "../../messages/payments";

/** In the year of the reset of `summaryWith`. */
export const NOW = new Date("2027-01-15T12:00:00Z");

/** An organization that used nothing of 3,000 credits. */
export function summaryWith(values: Partial<UsageSummary> = {}): UsageSummary {
  return {
    onLimit: "stop",
    monthlyCredits: 3000,
    usedCredits: 0,
    usedPrepaidCredits: 0,
    reservedCredits: 0,
    prepaidCreditsLeft: 0,
    creditsLeft: 3000,
    resetsAt: "2027-02-01T00:00:00+00:00",
    prepaidExpiresAt: null,
    ...values,
  };
}

/** Renders with the real texts. A missing text or time zone throws, so a test fails on it. */
export function renderUsage(ui: ReactElement, locale: "en" | "fr" = "en", timeZone?: string): RenderResult {
  return render(
    <IntlProvider
      locale={locale}
      messages={{ usage: usageMessages[locale], payments: paymentMessages[locale] }}
      timeZone={timeZone}
      onError={(error) => {
        throw error;
      }}
    >
      {ui}
    </IntlProvider>,
  );
}
