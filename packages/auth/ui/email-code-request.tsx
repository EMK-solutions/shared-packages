"use client";

import { useTranslations } from "use-intl";
import { AuthField } from "./auth-field";
import { AuthForm } from "./auth-form";
import type { AuthErrorKey } from "../core/auth-error";
import type { ReadField } from "./auth-form";

export interface EmailCodeRequestProps {
  pending: boolean;
  error: AuthErrorKey | null;
  /** The address of the last code, after **Use another address**. */
  defaultEmail: string;
  /** Gets the trimmed address. */
  onSend: (email: string) => void;
}

/** The address step: one field and **Send code**. */
export function EmailCodeRequest({ pending, error, defaultEmail, onSend }: EmailCodeRequestProps): React.JSX.Element {
  const t = useTranslations("auth");

  function send(read: ReadField): void {
    onSend(read("email").trim());
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{t("code.body")}</p>
      <AuthForm
        submitLabel={t("code.send")}
        pendingLabel={t("code.sending")}
        pending={pending}
        error={error}
        onSubmit={send}
      >
        <AuthField
          id="email"
          label={t("field.email")}
          type="email"
          autoComplete="email"
          defaultValue={defaultEmail}
          required
        />
      </AuthForm>
    </div>
  );
}
