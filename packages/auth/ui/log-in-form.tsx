"use client";

import { useState } from "react";
import { useTranslations } from "use-intl";
import { normalizeEmailCode } from "../core/email-code";
import { AuthCard } from "./auth-card";
import { EmailCodeEntry } from "./email-code-entry";
import { EmailCodeRequest } from "./email-code-request";
import { SignInOptions } from "./sign-in-options";
import { useBotCheck } from "./use-bot-check";
import { useEmailCode } from "./use-email-code";
import { useSignInAttempt } from "./use-sign-in-attempt";
import type { AuthActions } from "../actions/create-auth-actions";
import type { AuthSiteConfig } from "../core/auth-site-config";

export interface LogInFormProps {
  actions: AuthActions;
  config: AuthSiteConfig;
  /** The return address from the URL, not checked yet. */
  next: string | null;
  /** The host opens the return address. The form stays disabled. */
  onSignedIn: () => void;
  /** Shows the email part without a click on the email button. */
  startWithEmail?: boolean;
  /** Starts at the code step for this address. For previews and tests. */
  codeSentTo?: string;
}

/** Google, GitHub, then a code from an email. Nobody logs in with a password. The same card signs a new person up when the site allows it. */
export function LogInForm(props: LogInFormProps): React.JSX.Element {
  const { actions, config, next, onSignedIn, startWithEmail, codeSentTo } = props;
  const t = useTranslations("auth");
  const { pending, providerError, emailError, continueWith, submitEmail } = useSignInAttempt(actions, next);
  const { boxRef, check } = useBotCheck(config);
  const code = useEmailCode(actions, codeSentTo, check);
  const [address, setAddress] = useState(codeSentTo ?? "");
  // An error of a code belongs to that code step. Another address or a new send starts without it.
  const [showsCodeError, setShowsCodeError] = useState(false);

  function sendCode(email: string): void {
    setAddress(email);
    setShowsCodeError(false);
    code.send(email);
  }

  function verifyCode(typed: string): void {
    const email = code.sentTo;
    if (email === null) {
      return;
    }
    setShowsCodeError(true);
    submitEmail(async () => {
      const normalized = normalizeEmailCode(typed);
      if (normalized === null) {
        return { ok: false, error: "codeInvalid" };
      }
      const result = await actions.verifyEmailCode({ email, code: normalized });
      if (result.ok) {
        onSignedIn();
      }
      return result;
    });
  }

  /** A new code makes the error of the last one stale. */
  function codeSent(at: number): void {
    setShowsCodeError(false);
    code.markSent(at);
  }

  function restart(): void {
    setShowsCodeError(false);
    code.restart();
  }

  return (
    <AuthCard
      title={t(config.signUpEnabled ? "logIn.titleWithSignUp" : "logIn.title")}
      description={t(config.signUpEnabled ? "logIn.chooseWithSignUp" : "logIn.choose")}
    >
      <SignInOptions
        config={config}
        disabled={pending || code.sending}
        error={providerError}
        onProvider={continueWith}
        startWithEmail={startWithEmail || codeSentTo !== undefined}
      >
        {code.sentTo === null ? (
          <EmailCodeRequest
            pending={code.sending || pending}
            error={code.sendError}
            defaultEmail={address}
            onSend={sendCode}
          />
        ) : (
          <EmailCodeEntry
            email={code.sentTo}
            signUpEnabled={config.signUpEnabled}
            sentAt={code.sentAt}
            pending={pending}
            error={showsCodeError ? emailError : null}
            onVerify={verifyCode}
            onResend={code.resend}
            onSent={codeSent}
            onRestart={restart}
          />
        )}
        {/* Outside the two steps, because both send codes. */}
        {config.botCheck ? <div ref={boxRef} className="mt-4 empty:hidden" /> : null}
      </SignInOptions>
    </AuthCard>
  );
}
