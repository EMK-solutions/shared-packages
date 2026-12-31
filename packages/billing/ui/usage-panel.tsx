"use client";

import { useFormatter, useTranslations } from "use-intl";
import { allowanceUsed, usageLevel, type UsageSummary } from "../core/usage-summary";
import { useUsageDate } from "./usage-date";
import { UsageNotice } from "./usage-notice";

export interface UsagePanelProps {
  summary: UsageSummary;
  /** The present time. The server and the browser get the same value, so both render the same text. */
  now: Date;
}

/** Whole percent, rounded down, so that 100 always means that the allowance is used up. */
function percentUsed(summary: UsageSummary): number {
  const used = allowanceUsed(summary);
  return used >= summary.monthlyCredits ? 100 : Math.floor((used / summary.monthlyCredits) * 100);
}

function UsageBar({ summary, label }: { summary: UsageSummary; label: string }): React.JSX.Element {
  const percent = percentUsed(summary);
  // The texts say the same as the color. The fill has the red of a text, because the red of the theme for fills is too
  // dark on a dark page.
  const color = usageLevel(summary) === "reached" ? "bg-current text-destructive" : "bg-primary";
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className="h-2 w-full overflow-hidden rounded-full bg-muted"
    >
      <div className={`h-full rounded-full ${color}`} style={{ width: `${percent}%` }} />
    </div>
  );
}

function Amount({ label, credits }: { label: string; credits: string }): React.JSX.Element {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="min-w-0 text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{credits}</dd>
    </div>
  );
}

/** The credits of an organization this month. Without a title, because the app has its own. */
export function UsagePanel({ summary, now }: UsagePanelProps): React.JSX.Element {
  const t = useTranslations("usage");
  const format = useFormatter();
  const day = useUsageDate(now);
  const { monthlyCredits, creditsLeft, reservedCredits, prepaidCreditsLeft, prepaidExpiresAt, resetsAt } = summary;
  const used = format.number(allowanceUsed(summary));
  return (
    <div className="flex flex-col gap-3 text-sm text-foreground">
      {/* With only prepaid credits, "0 of 0" would say nothing. */}
      {(monthlyCredits > 0 || allowanceUsed(summary) > 0) && (
        <>
          <p>{t("used", { used, total: format.number(monthlyCredits) })}</p>
          <UsageBar summary={summary} label={t("bar")} />
        </>
      )}
      <dl className="flex flex-col gap-1">
        <Amount label={t("left")} credits={format.number(creditsLeft)} />
        {reservedCredits > 0 && <Amount label={t("reserved")} credits={format.number(reservedCredits)} />}
        {prepaidCreditsLeft > 0 && <Amount label={t("prepaid")} credits={format.number(prepaidCreditsLeft)} />}
      </dl>
      {prepaidExpiresAt !== null && (
        <p className="text-muted-foreground">{t("prepaidExpires", { date: day(prepaidExpiresAt) })}</p>
      )}
      {monthlyCredits > 0 && <p className="text-muted-foreground">{t("resets", { date: day(resetsAt) })}</p>}
      <UsageNotice summary={summary} now={now} />
    </div>
  );
}
