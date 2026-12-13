"use client";

import { useState } from "react";
import { useTranslations } from "use-intl";
import { withNext } from "../core/auth-urls";
import { AuthCard } from "./auth-card";
import { AuthField } from "./auth-field";
import { AuthForm } from "./auth-form";
import { AuthLink } from "./auth-link";
import { PasswordField } from "./password-field";
import { ResendEmail } from "./resend-email";
import { SignInOptions } from "./sign-in-options";
import { useSignInAttempt } from "./use-sign-in-attempt";
import type { AuthActions } from "../actions/create-auth-actions";
import type { AuthSiteConfig } from "../core/auth-site-config";
import type { ReadField } from "./auth-form";

export interface LogInFormProps {
  actions: AuthActions;
  config: AuthSiteConfig;
  /** The return address from the URL, not checked yet. */
  next: string | null;
  /** The host opens the return address. The form stays disabled. */
  onSignedIn: () => void;
  /** Shows the email fields without a click on the email button. */
  startWithEmail?: boolean;
}

export function LogInForm(props: LogInFormProps): React.JSX.Element {
  const { actions, config, next, onSignedIn, startWithEmail } = props;
  const t = useTranslations("auth");
  const { pending, providerError, emailError, continueWith, submitEmail } = useSignInAttempt(actions, next);
  const [triedEmail, setTriedEmail] = useState("");
  // Kept here, because another try to log in removes the resend button and shows it again.
  const [resent, setResent] = useState<{ email: string; at: number } | null>(null);

  function logIn(read: ReadField): void {
    const email = read("email");
    const password = read("password");
    submitEmail(async () => {
      setTriedEmail(email);
      const result = await actions.signInWithPassword({ email, password });
      if (result.ok) {
        onSignedIn();
      }
      return result;
    });
  }

  const signUpLink = (
    <>
      {t("logIn.noAccount")} <AuthLink href={withNext(config.paths.signUp, next)}>{t("signUp.title")}</AuthLink>
    </>
  );

  return (
    <AuthCard title={t("logIn.title")} footer={config.signUpEnabled ? signUpLink : null}>
      <SignInOptions
        config={config}
        disabled={pending}
        error={providerError}
        onProvider={continueWith}
        startWithEmail={startWithEmail}
      >
        <AuthForm
          submitLabel={t("logIn.submit")}
          pendingLabel={t("logIn.submitting")}
          pending={pending}
          error={emailError}
          errorAction={
            emailError === "emailNotConfirmed" ? (
              <ResendEmail
                sentAt={resent?.email === triedEmail ? resent.at : null}
                onResend={() => actions.resendConfirmation({ email: triedEmail, next })}
                onSent={(at) => setResent({ email: triedEmail, at })}
                sentText={t("sent.resent")}
              />
            ) : null
          }
          onSubmit={logIn}
        >
          <AuthField id="email" label={t("field.email")} type="email" autoComplete="username" required />
          <PasswordField
            id="password"
            label={t("field.password")}
            autoComplete="current-password"
            required
            link={<AuthLink href={config.paths.forgotPassword}>{t("logIn.forgot")}</AuthLink>}
          />
        </AuthForm>
      </SignInOptions>
    </AuthCard>
  );
}
