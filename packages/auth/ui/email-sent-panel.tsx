"use client";

import { useState } from "react";
import { useTranslations } from "use-intl";
import { Button } from "@emk/workflow-ui/ui/button";
import { AuthCard } from "./auth-card";
import { AuthLink } from "./auth-link";
import { FormMessage } from "./form-message";
import { useAuthSubmit } from "./use-auth-submit";
import { useCooldown } from "./use-cooldown";
import type { AuthResult } from "../actions/auth-result";
import type { AuthSiteConfig } from "../core/auth-site-config";

/** Supabase refuses a second email to the same person within a minute, by default. */
const RESEND_WAIT_SECONDS = 60;

/** The answer for a password link is the same without an account, so its text must not promise an email. */
const RESENT = { confirmation: "sent.resent", recovery: "sent.resentRecovery" } as const;

export interface EmailSentPanelProps {
  kind: "confirmation" | "recovery";
  email: string;
  onResend: () => Promise<AuthResult>;
  config: AuthSiteConfig;
}

/** Replaces a form after it sent an email. */
export function EmailSentPanel({ kind, email, onResend, config }: EmailSentPanelProps): React.JSX.Element {
  const t = useTranslations("auth");
  const { pending, error, submit } = useAuthSubmit();
  const { remaining, start } = useCooldown(RESEND_WAIT_SECONDS);
  const [resent, setResent] = useState(false);

  function resend(): void {
    void submit(async () => {
      setResent(false);
      const result = await onResend();
      if (result.ok) {
        setResent(true);
        start();
      }
      return result;
    });
  }

  return (
    <AuthCard
      title={t("sent.title")}
      description={t(`sent.${kind}`, { email })}
      footer={<AuthLink href={config.paths.login}>{t("forgot.back")}</AuthLink>}
      focusTitle
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">{t("sent.hint")}</p>
        {resent ? <FormMessage tone="success">{t(RESENT[kind], { email })}</FormMessage> : null}
        {error ? <FormMessage tone="error">{t(`errors.${error}`)}</FormMessage> : null}
        <Button
          type="button"
          variant="outline"
          className="w-full tabular-nums"
          disabled={pending || remaining > 0}
          onClick={resend}
        >
          {remaining > 0 ? t("sent.resendWait", { seconds: remaining }) : t("sent.resend")}
        </Button>
      </div>
    </AuthCard>
  );
}
