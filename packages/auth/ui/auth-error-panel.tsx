"use client";

import { useTranslations } from "use-intl";
import { Button } from "@emk/workflow-ui/ui/button";
import { logInPath } from "../core/auth-urls";
import { isPasswordLink } from "../core/email-link";
import { AuthCard } from "./auth-card";
import type { AuthErrorKey } from "../core/auth-error";
import type { AuthSiteConfig } from "../core/auth-site-config";
import type { EmailLinkType } from "../core/email-link";

export interface AuthErrorPanelProps {
  reason: AuthErrorKey;
  config: AuthSiteConfig;
  /** The type of the email link that failed, when it is known. */
  linkType?: EmailLinkType | null;
  /** The return address from the URL, not checked yet. The log-in link keeps it when it is allowed. */
  next?: string | null;
  /** Set it when the panel replaces another one on the page. */
  focusTitle?: boolean;
}

/** Says why sign-in stopped, and where to go from here. */
export function AuthErrorPanel(props: AuthErrorPanelProps): React.JSX.Element {
  const { reason, config, linkType = null, next = null, focusTitle } = props;
  const t = useTranslations("auth");
  const expired = reason === "linkExpired";
  const expiredPasswordLink = expired && isPasswordLink(linkType);
  const offersNewLink =
    config.emailSignIn && (expiredPasswordLink || reason === "linkOtherBrowser" || reason === "sessionMissing");
  const explainsNewLink = config.emailSignIn && expired && !expiredPasswordLink;

  return (
    <AuthCard title={t("errorPage.title")} description={t(`errors.${reason}`)} focusTitle={focusTitle}>
      {explainsNewLink ? <p className="text-sm text-muted-foreground">{t("errorPage.linkHelp")}</p> : null}
      <div className="flex flex-col gap-2">
        {offersNewLink ? (
          // The French label needs a second line on a narrow phone.
          <Button asChild className="h-auto min-h-9 w-full whitespace-normal text-center">
            <a href={config.paths.forgotPassword}>{t("errorPage.newLink")}</a>
          </Button>
        ) : null}
        <Button asChild variant={offersNewLink ? "outline" : "default"} className="w-full">
          <a href={logInPath(next, config)}>{t("errorPage.logIn")}</a>
        </Button>
      </div>
    </AuthCard>
  );
}
