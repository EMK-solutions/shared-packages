"use client";

import { useTranslations } from "use-intl";
import { PASSWORD_MIN_LENGTH } from "../core/password-rules";
import { PasswordField } from "./password-field";

/** The field where a person chooses a password, with the length rule. Its id is `new-password`. */
export function NewPasswordField({ label }: { label: string }): React.JSX.Element {
  const t = useTranslations("auth.field");
  return (
    <PasswordField
      id="new-password"
      label={label}
      hint={t("passwordHint", { min: PASSWORD_MIN_LENGTH })}
      autoComplete="new-password"
      minLength={PASSWORD_MIN_LENGTH}
      required
    />
  );
}
