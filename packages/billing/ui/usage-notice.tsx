"use client";

import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "use-intl";
import { usageLevel, type UsageSummary } from "../core/usage-summary";
import { formatUsageDate } from "./usage-date";

export interface UsageNoticeProps {
  summary: UsageSummary;
  /** A link of the app, for example to the page with the usage. */
  children?: ReactNode;
}

/** One line when few credits or none are left. Nothing before that. */
export function UsageNotice({ summary, children }: UsageNoticeProps): React.JSX.Element | null {
  const t = useTranslations("usage");
  const format = useFormatter();
  const level = usageLevel(summary);
  if (level === "normal") return null;

  const text = (): string => {
    if (level === "near") return t("near");
    if (summary.onLimit === "warn") return t("reachedWarn");
    return t("reachedStop", { date: formatUsageDate(format, summary.resetsAt) });
  };
  return (
    <p role="status" className="flex flex-wrap gap-x-2 gap-y-1 rounded-md border border-border bg-muted px-3 py-2 text-sm text-foreground">
      <span className="min-w-0 wrap-break-word">{text()}</span>
      {children && <> {children}</>}
    </p>
  );
}
