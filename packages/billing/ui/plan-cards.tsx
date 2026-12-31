"use client";

import { useFormatter, useTranslations } from "use-intl";
import type { Plan } from "../core/plans";

export interface PlanOffer extends Pick<Plan, "key" | "amount" | "currency" | "credits"> {
  /** In the language of the person. */
  name: string;
  description?: string;
}

export interface PlanCardsProps {
  plans: readonly PlanOffer[];
  /** Null for a person who may not pay: the cards then have no buttons. */
  onChoose: ((planKey: string) => void) | null;
  /** While the payment page opens. All buttons wait. */
  isBusy?: boolean;
}

/** The amount is in the smallest unit, and not every currency has cents. */
function usePrice(): (offer: PlanOffer) => string {
  const format = useFormatter();
  return ({ amount, currency }) => {
    const digits = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
    const isWhole = amount % 10 ** digits === 0;
    return format.number(amount / 10 ** digits, { style: "currency", currency, ...(isWhole ? { minimumFractionDigits: 0 } : {}) });
  };
}

/** The plans to choose from. Without a title, because the app has its own. */
export function PlanCards({ plans, onChoose, isBusy = false }: PlanCardsProps): React.JSX.Element {
  const t = useTranslations("payments");
  const format = useFormatter();
  const price = usePrice();
  return (
    <div className="flex flex-col gap-3 text-sm text-foreground">
      <ul className="grid gap-3 sm:grid-cols-3">
        {plans.map((plan) => (
          <li key={plan.key} className="flex min-w-0 flex-col gap-2 rounded-md border border-border p-4">
            <p className="font-medium wrap-break-word">{plan.name}</p>
            <p className="text-base font-medium tabular-nums">{t("perMonth", { price: price(plan) })}</p>
            <p className="text-muted-foreground">
              {plan.credits > 0 ? t("credits", { credits: format.number(plan.credits) }) : t("noCredits")}
            </p>
            {plan.description && <p className="text-muted-foreground">{plan.description}</p>}
            {onChoose && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onChoose(plan.key)}
                className="mt-auto min-h-9 cursor-pointer rounded-md bg-primary px-3 py-2 font-medium text-primary-foreground hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-default disabled:opacity-50"
              >
                {t("choose", { plan: plan.name })}
              </button>
            )}
          </li>
        ))}
      </ul>
      {onChoose === null && <p className="text-muted-foreground">{t("onlyManagers")}</p>}
    </div>
  );
}
