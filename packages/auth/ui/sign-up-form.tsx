"use client";

import { useState } from "react";
import { useTranslations } from "use-intl";
import { withNext } from "../core/auth-urls";
import { PASSWORD_MIN_LENGTH } from "../core/password-rules";
import { AuthCard } from "./auth-card";
import { AuthField } from "./auth-field";
import { AuthForm } from "./auth-form";
import { AuthLink } from "./auth-link";
import { EmailSentPanel } from "./email-sent-panel";
import { NewPasswordField } from "./new-password-field";
import { SignInOptions } from "./sign-in-options";
import { useSignInAttempt } from "./use-sign-in-attempt";
import type { AuthActions } from "../actions/create-auth-actions";
import type { AuthSiteConfig } from "../core/auth-site-config";
import type { ReadField } from "./auth-form";

export interface SignUpFormProps {
  actions: AuthActions;
  config: AuthSiteConfig;
  /** The return address from the URL, not checked yet. */
  next: string | null;
  /** Called when the new account needs no confirmation. */
  onSignedIn: () => void;
  /** Shows the email fields without a click on the email button. */
  startWithEmail?: boolean;
}

/** Google and GitHub create the account with the first sign-in. */
export function SignUpForm(props: SignUpFormProps): React.JSX.Element {
  const { actions, config, next, onSignedIn, startWithEmail } = props;
  const t = useTranslations("auth");
  const { pending, providerError, emailError, continueWith, submitEmail } = useSignInAttempt(actions, next);
  const [sentTo, setSentTo] = useState<string | null>(null);

  function signUp(read: ReadField): void {
    const email = read("email");
    const password = read("new-password");
    submitEmail(async () => {
      // The browser checks `minLength` only for typed text, not for a filled-in password.
      if (password.length < PASSWORD_MIN_LENGTH) {
        return { ok: false, error: "weakPassword" };
      }
      const result = await actions.signUp({ email, password, next });
      if (result.ok && result.value.signedIn) {
        onSignedIn();
      } else if (result.ok) {
        setSentTo(email);
      }
      return result;
    });
  }

  if (sentTo !== null) {
    return (
      <EmailSentPanel
        kind="confirmation"
        email={sentTo}
        onResend={() => actions.resendConfirmation({ email: sentTo, next })}
        config={config}
      />
    );
  }

  return (
    <AuthCard
      title={t("signUp.title")}
      footer={
        <>
          {t("signUp.haveAccount")} <AuthLink href={withNext(config.paths.login, next)}>{t("logIn.title")}</AuthLink>
        </>
      }
    >
      <SignInOptions
        config={config}
        disabled={pending}
        error={providerError}
        onProvider={continueWith}
        startWithEmail={startWithEmail}
      >
        <AuthForm
          submitLabel={t("signUp.submit")}
          pendingLabel={t("signUp.submitting")}
          pending={pending}
          error={emailError}
          onSubmit={signUp}
        >
          <AuthField id="email" label={t("field.email")} type="email" autoComplete="email" required />
          <NewPasswordField label={t("field.password")} />
        </AuthForm>
      </SignInOptions>
    </AuthCard>
  );
}
