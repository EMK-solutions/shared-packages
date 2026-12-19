"use client";

import { useEffect, useId, useRef } from "react";
import { useTranslations } from "use-intl";
import { Button } from "@emk/workflow-ui/ui/button";
import { EMAIL_CODE_VALID_MINUTES } from "../core/email-code";
import { AuthField } from "./auth-field";
import { AuthForm } from "./auth-form";
import { FormMessage } from "./form-message";
import { ResendEmail } from "./resend-email";
import type { AuthResult } from "../actions/auth-result";
import type { AuthErrorKey } from "../core/auth-error";
import type { ReadField } from "./auth-form";

export interface EmailCodeEntryProps {
  /** The address that got the code. */
  email: string;
  sentAt: number | null;
  pending: boolean;
  error: AuthErrorKey | null;
  /** Gets the code as typed. */
  onVerify: (code: string) => void;
  onResend: () => Promise<AuthResult>;
  onSent: (at: number) => void;
  onRestart: () => void;
}

/** The code step: the code field, **Log in**, a new code and another address. */
export function EmailCodeEntry(props: EmailCodeEntryProps): React.JSX.Element {
  const { email, sentAt, pending, error, onVerify, onResend, onSent, onRestart } = props;
  const t = useTranslations("auth");
  const statusId = useId();
  const fields = useRef<HTMLDivElement>(null);

  // The button that had the focus is gone, so the focus goes to the code.
  useEffect(() => {
    fields.current?.querySelector("input")?.focus();
  }, []);

  function verify(read: ReadField): void {
    onVerify(read("code"));
  }

  return (
    <div className="flex flex-col gap-4">
      <div id={statusId} role="status" className="empty:sr-only">
        <FormMessage tone="info" silent>
          {t("code.sent", { email, minutes: EMAIL_CODE_VALID_MINUTES })}
        </FormMessage>
      </div>
      <AuthForm
        submitLabel={t("logIn.submit")}
        pendingLabel={t("logIn.submitting")}
        pending={pending}
        error={error}
        onSubmit={verify}
      >
        <div ref={fields}>
          <AuthField
            id="code"
            label={t("code.field")}
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={14}
            aria-describedby={statusId}
            required
          />
        </div>
      </AuthForm>
      <ResendEmail
        sentAt={sentAt}
        onResend={onResend}
        onSent={onSent}
        label={t("code.resend")}
        sentText={t("code.resent", { email })}
        disabled={pending}
      />
      <Button type="button" variant="ghost" className="w-full" disabled={pending} onClick={onRestart}>
        {t("code.otherAddress")}
      </Button>
      <p className="text-xs text-muted-foreground">{t("code.hint")}</p>
    </div>
  );
}
