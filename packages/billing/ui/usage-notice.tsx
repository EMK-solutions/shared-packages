"use client";

import type { ReactNode } from "react";
import { useTranslations } from "use-intl";
import { usageLevel, type UsageSummary } from "../core/usage-summary";
import { useUsageDate } from "./usage-date";

export interface UsageNoticeProps {
  summary: UsageSummary;
  /** The present time. The server and the browser get the same value, so both render the same text. */
  now: Date;
  /** A link of the app, for example to the page with the usage. */
  children?: ReactNode;
}

/** One line when few credits or none are left. Nothing before that. */
export function UsageNotice({ summary, now, children }: UsageNoticeProps): React.JSX.Element | null {
  const t = useTranslations("usage");
  const day = useUsageDate(now);
  const level = usageLevel(summary);
  if (level === "normal") return null;

  const text = (): string => {
    if (level === "near") return t("near");
    const warns = summary.onLimit === "warn";
    // Without an allowance, no month brings new credits.
    if (summary.monthlyCredits === 0) return warns ? t("usedUpWarn") : t("usedUpStop");
    return warns ? t("reachedWarn") : t("reachedStop", { date: day(summary.resetsAt) });
  };
  return (
    <p role="status" className="flex flex-wrap gap-x-2 gap-y-1 rounded-md border border-border bg-muted px-3 py-2 text-sm text-foreground">
      <span className="min-w-0 wrap-break-word">{text()}</span>
      {children && <> {children}</>}
    </p>
  );
}
