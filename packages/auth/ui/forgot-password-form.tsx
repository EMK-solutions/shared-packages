"use client";

import { useState } from "react";
import { useTranslations } from "use-intl";
import { AuthCard } from "./auth-card";
import { AuthField } from "./auth-field";
import { AuthForm } from "./auth-form";
import { AuthLink } from "./auth-link";
import { EmailSentPanel } from "./email-sent-panel";
import { useAuthSubmit } from "./use-auth-submit";
import type { AuthActions } from "../actions/create-auth-actions";
import type { AuthSiteConfig } from "../core/auth-site-config";
import type { ReadField } from "./auth-form";

export interface ForgotPasswordFormProps {
  actions: AuthActions;
  config: AuthSiteConfig;
}

export function ForgotPasswordForm({ actions, config }: ForgotPasswordFormProps): React.JSX.Element {
  const t = useTranslations("auth");
  const { pending, error, submit } = useAuthSubmit();
  const [sentTo, setSentTo] = useState<string | null>(null);

  function requestLink(read: ReadField): void {
    const email = read("email");
    void submit(async () => {
      const result = await actions.requestPasswordReset({ email });
      if (result.ok) {
        setSentTo(email);
      }
      return result;
    });
  }

  if (sentTo !== null) {
    return (
      <EmailSentPanel
        kind="recovery"
        email={sentTo}
        onResend={() => actions.requestPasswordReset({ email: sentTo })}
        config={config}
      />
    );
  }

  return (
    <AuthCard
      title={t("forgot.title")}
      description={t("forgot.body")}
      footer={<AuthLink href={config.paths.login}>{t("forgot.back")}</AuthLink>}
    >
      <AuthForm
        submitLabel={t("forgot.submit")}
        pendingLabel={t("forgot.submitting")}
        pending={pending}
        error={error}
        onSubmit={requestLink}
      >
        <AuthField id="email" label={t("field.email")} type="email" autoComplete="username" required />
      </AuthForm>
    </AuthCard>
  );
}
