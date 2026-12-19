"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Mail } from "lucide-react";
import { useTranslations } from "use-intl";
import { Button } from "@emk/workflow-ui/ui/button";
import { FormMessage } from "./form-message";
import { ProviderButtons } from "./provider-buttons";
import type { AuthErrorKey } from "../core/auth-error";
import type { AuthProvider, AuthSiteConfig } from "../core/auth-site-config";

export interface SignInOptionsProps {
  config: Pick<AuthSiteConfig, "providers" | "emailSignIn">;
  disabled: boolean;
  /** The error of a provider button. The email form shows its own. */
  error: AuthErrorKey | null;
  onProvider: (provider: AuthProvider) => void;
  /** Shows the email form without a click. */
  startWithEmail?: boolean;
  /** The email form. */
  children: ReactNode;
}

/** The provider buttons, then email as the last one. Its button gives way to the email form. */
export function SignInOptions(props: SignInOptionsProps): React.JSX.Element {
  const { config, disabled, error, onProvider, startWithEmail = false, children } = props;
  const t = useTranslations("auth");
  const [opened, setOpened] = useState(false);
  const emailForm = useRef<HTMLDivElement>(null);
  const hasProviders = config.providers.length > 0;
  const showsEmailForm = config.emailSignIn && (opened || startWithEmail || !hasProviders);

  // The button that had the focus is gone, so the focus goes to the first field.
  useEffect(() => {
    if (opened) {
      emailForm.current?.querySelector("input")?.focus();
    }
  }, [opened]);

  return (
    <div className="flex flex-col gap-4">
      {hasProviders ? (
        <div className="flex flex-col gap-2">
          <ProviderButtons providers={config.providers} disabled={disabled} onSelect={onProvider} />
          {config.emailSignIn && !showsEmailForm ? (
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={disabled}
              aria-label={t("logIn.email")}
              onClick={() => setOpened(true)}
            >
              <Mail aria-hidden />
              {t("logIn.emailButton")}
            </Button>
          ) : null}
        </div>
      ) : null}
      {error ? <FormMessage tone="error">{t(`errors.${error}`)}</FormMessage> : null}
      {showsEmailForm && hasProviders ? (
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span aria-hidden className="h-px flex-1 bg-border" />
          {t("logIn.or")}
          <span aria-hidden className="h-px flex-1 bg-border" />
        </div>
      ) : null}
      {showsEmailForm ? <div ref={emailForm}>{children}</div> : null}
    </div>
  );
}
