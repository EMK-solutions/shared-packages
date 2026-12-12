"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useTranslations } from "use-intl";
import { AuthField } from "./auth-field";
import type { AuthFieldProps } from "./auth-field";

export type PasswordFieldProps = Omit<AuthFieldProps, "type" | "endControl" | "className">;

/** A password input with a button that shows or hides what was typed. */
export function PasswordField(props: PasswordFieldProps): React.JSX.Element {
  const t = useTranslations("auth.field");
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;

  return (
    <AuthField
      {...props}
      type={visible ? "text" : "password"}
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      className="pr-10"
      endControl={
        <button
          type="button"
          aria-label={visible ? t("hidePassword") : t("showPassword")}
          aria-controls={props.id}
          onClick={() => setVisible((current) => !current)}
          className="absolute inset-y-0 right-0 flex w-9 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <Icon aria-hidden className="size-4" />
        </button>
      }
    />
  );
}
