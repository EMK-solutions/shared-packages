"use client";

import { useState } from "react";
import { useTranslations } from "use-intl";
import { AuthCard } from "./auth-card";
import { AuthLink } from "./auth-link";
import { ResendEmail } from "./resend-email";
import type { AuthResult } from "../actions/auth-result";
import type { AuthSiteConfig } from "../core/auth-site-config";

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
  // The host shows this panel right after the email went out.
  const [sentAt, setSentAt] = useState(() => Date.now());

  return (
    <AuthCard
      title={t("sent.title")}
      description={t(`sent.${kind}`, { email })}
      footer={<AuthLink href={config.paths.login}>{t("forgot.back")}</AuthLink>}
      focusTitle
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">{t("sent.hint")}</p>
        <ResendEmail sentAt={sentAt} onResend={onResend} onSent={setSentAt} sentText={t(RESENT[kind], { email })} />
      </div>
    </AuthCard>
  );
}
