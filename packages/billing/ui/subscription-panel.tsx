"use client";

import { useTranslations } from "use-intl";
import { isRunningStatus, type SubscriptionSummary } from "../core/subscription-state";
import { useUsageDate } from "./usage-date";

export interface SubscriptionPanelProps {
  subscription: SubscriptionSummary;
  /** In the language of the person. */
  planName: string;
  /** The present time. The server and the browser get the same value, so both render the same text. */
  now: Date;
  /** Opens the page of the payment service. Null for a person who may not change the plan. */
  onManage: (() => void) | null;
  /** While that page opens. */
  isBusy?: boolean;
}

/** The plan of an organization and what happens next with it. Without a title, because the app has its own. */
export function SubscriptionPanel({ subscription, planName, now, onManage, isBusy = false }: SubscriptionPanelProps): React.JSX.Element {
  const t = useTranslations("payments");
  const day = useUsageDate(now);
  const { status, isActive, endsAt, periodEndsAt } = subscription;

  const state = (): string | null => {
    if (status === "incomplete") return t("waiting");
    if (!isRunningStatus(status)) return t("over");
    if (!isActive) return t("stopped");
    if (status === "past_due") return t("pastDue");
    if (endsAt !== null) return t("ends", { date: day(endsAt) });
    return periodEndsAt === null ? null : t("renews", { date: day(periodEndsAt) });
  };
  const text = state();
  return (
    <div className="flex flex-col gap-3 text-sm text-foreground">
      <dl className="flex items-baseline justify-between gap-4">
        <dt className="min-w-0 text-muted-foreground">{t("current")}</dt>
        <dd className="font-medium wrap-break-word">{planName}</dd>
      </dl>
      {text !== null && <p role="status">{text}</p>}
      {onManage ? (
        <button
          type="button"
          disabled={isBusy}
          onClick={onManage}
          className="min-h-9 cursor-pointer rounded-md border border-border px-3 py-2 font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-default disabled:opacity-50 sm:self-start"
        >
          {t("manage")}
        </button>
      ) : (
        <p className="text-muted-foreground">{t("onlyManagers")}</p>
      )}
    </div>
  );
}
