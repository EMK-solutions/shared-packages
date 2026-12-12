"use client";

import { useTranslations } from "use-intl";
import { Button } from "@emk/workflow-ui/ui/button";
import { returnAddress } from "../core/auth-urls";
import { AuthCard } from "./auth-card";
import { useAuthSubmit } from "./use-auth-submit";
import type { AuthActions } from "../actions/create-auth-actions";
import type { AuthSiteConfig } from "../core/auth-site-config";

export interface SignedInPanelProps {
  actions: AuthActions;
  config: AuthSiteConfig;
  /** The email address of the person, or another name for the account. */
  account: string;
  /** The return address from the URL, not checked yet. */
  next: string | null;
  onSignedOut: () => void;
}

/** Shown on the log-in page to a person with a session. It never goes on by itself: that could loop with the app. */
export function SignedInPanel({ actions, config, account, next, onSignedOut }: SignedInPanelProps): React.JSX.Element {
  const t = useTranslations("auth.signedIn");
  const { pending, submit } = useAuthSubmit({ stayPending: true });

  function switchAccount(): void {
    void submit(async () => {
      // Goes on after an error too: the session is gone from this device.
      await actions.signOut();
      onSignedOut();
      return { ok: true, value: null };
    });
  }

  return (
    <AuthCard title={t("title")} description={t("body", { account })}>
      <div className="flex flex-col gap-2">
        <Button asChild className="w-full">
          <a href={returnAddress(next, config)}>{t("continue")}</a>
        </Button>
        <Button type="button" variant="outline" className="w-full" disabled={pending} onClick={switchAccount}>
          {t("other")}
        </Button>
      </div>
    </AuthCard>
  );
}
