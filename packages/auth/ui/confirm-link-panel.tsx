"use client";

import { useId } from "react";
import { useTranslations } from "use-intl";
import { Button } from "@emk/workflow-ui/ui/button";
import { afterEmailLink } from "../core/auth-urls";
import { isPasswordLink } from "../core/email-link";
import { AuthCard } from "./auth-card";
import { AuthErrorPanel } from "./auth-error-panel";
import { FormMessage } from "./form-message";
import { useAuthSubmit } from "./use-auth-submit";
import type { AuthActions } from "../actions/create-auth-actions";
import type { AuthErrorKey } from "../core/auth-error";
import type { AuthSiteConfig } from "../core/auth-site-config";
import type { EmailLinkType } from "../core/email-link";

/** The link still works after these, so the button stays. */
const RETRY_REASONS: ReadonlySet<AuthErrorKey> = new Set(["network", "rateLimited"]);

export interface ConfirmLinkPanelProps {
  actions: AuthActions;
  config: AuthSiteConfig;
  tokenHash: string;
  type: EmailLinkType;
  /** The return address from the URL, not checked yet. */
  next: string | null;
  /** Names the account that is signed in on this device. The link replaces its session. */
  account: string | null;
  /** Gets the checked address to open. */
  onConfirmed: (target: string) => void;
}

/**
 * Waits for a click, because a mail scanner that only opens the link must not use it up. The click also
 * agrees that the link replaces the session of the account that is signed in.
 */
export function ConfirmLinkPanel(props: ConfirmLinkPanelProps): React.JSX.Element {
  const { actions, config, tokenHash, type, next, account, onConfirmed } = props;
  const t = useTranslations("auth");
  const { pending, error, submit } = useAuthSubmit({ stayPending: true });
  const noticeId = useId();

  function confirm(): void {
    void submit(async () => {
      const result = await actions.confirmEmailLink({ tokenHash, type });
      if (result.ok) {
        onConfirmed(afterEmailLink(type, next, config));
      }
      return result;
    });
  }

  if (isPasswordLink(type)) {
    // Nobody has a password any more, so a recovery or invite link from an older email does nothing.
    return <AuthErrorPanel reason="passwordLinkRetired" config={config} next={next} />;
  }
  if (error && !RETRY_REASONS.has(error)) {
    return <AuthErrorPanel reason={error} linkType={type} config={config} next={next} focusTitle />;
  }

  return (
    <AuthCard title={t("confirm.emailTitle")} description={t("confirm.emailBody")}>
      <div className="flex flex-col gap-4">
        {account ? (
          <p id={noticeId} className="wrap-break-word text-sm">
            {t("confirm.endsSession", { account })}
          </p>
        ) : null}
        {error ? <FormMessage tone="error">{t(`errors.${error}`)}</FormMessage> : null}
        <Button
          type="button"
          className="w-full"
          disabled={pending}
          aria-describedby={account ? noticeId : undefined}
          onClick={confirm}
        >
          {pending ? t("confirm.submitting") : t("confirm.emailSubmit")}
        </Button>
      </div>
    </AuthCard>
  );
}
