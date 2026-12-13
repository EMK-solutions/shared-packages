"use client";

import { useTranslations } from "use-intl";
import { PASSWORD_MIN_LENGTH } from "../core/password-rules";
import { AuthCard } from "./auth-card";
import { AuthField } from "./auth-field";
import { AuthForm } from "./auth-form";
import { NewPasswordField } from "./new-password-field";
import { useAuthSubmit } from "./use-auth-submit";
import type { AuthActions } from "../actions/create-auth-actions";
import type { ReadField } from "./auth-form";

export interface NewPasswordFormProps {
  actions: AuthActions;
  /** The account that gets the password. */
  userId: string;
  /** Its address, which the form shows. Empty when it has no email address. */
  email: string;
  onSaved: () => void;
}

/** For a person who already has a session, for example from a recovery link. */
export function NewPasswordForm({ actions, userId, email, onSaved }: NewPasswordFormProps): React.JSX.Element {
  const t = useTranslations("auth");
  const { pending, error, submit } = useAuthSubmit({ stayPending: true });

  function save(read: ReadField): void {
    const password = read("new-password");
    void submit(async () => {
      // The browser checks `minLength` only for typed text, not for a filled-in password.
      if (password.length < PASSWORD_MIN_LENGTH) {
        return { ok: false, error: "weakPassword" };
      }
      const result = await actions.updatePassword({ userId, password });
      if (result.ok) {
        onSaved();
      }
      return result;
    });
  }

  return (
    <AuthCard title={t("newPassword.title")}>
      <AuthForm
        submitLabel={t("newPassword.submit")}
        pendingLabel={t("newPassword.submitting")}
        pending={pending}
        error={error}
        onSubmit={save}
      >
        {/* Shows whose password changes, and tells a password manager which entry to update. */}
        {email ? (
          <AuthField
            id="username"
            label={t("field.email")}
            type="email"
            autoComplete="username"
            value={email}
            readOnly
            className="bg-muted text-muted-foreground"
          />
        ) : null}
        <NewPasswordField label={t("field.newPassword")} />
      </AuthForm>
    </AuthCard>
  );
}
