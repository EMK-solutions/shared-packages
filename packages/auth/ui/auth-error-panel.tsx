"use client";

import { useTranslations } from "use-intl";
import { Button } from "@emk/workflow-ui/ui/button";
import { logInPath } from "../core/auth-urls";
import { isPasswordLink } from "../core/email-link";
import { resolveSafeNext } from "../core/safe-next";
import { AuthCard } from "./auth-card";
import type { AuthErrorKey } from "../core/auth-error";
import type { AuthSiteConfig } from "../core/auth-site-config";
import type { EmailLinkType } from "../core/email-link";

export interface AuthErrorPanelProps {
  reason: AuthErrorKey;
  config: AuthSiteConfig;
  /** The type of the email link that failed, when it is known. */
  linkType?: EmailLinkType | null;
  /** The return address from the URL, not checked yet. The links keep it when it is allowed. */
  next?: string | null;
  /** Set it when the panel replaces another one on the page. */
  focusTitle?: boolean;
}

/** The sign-in service could not say anything about the session, so the page may open now. */
const RETRY_REASONS: ReadonlySet<AuthErrorKey> = new Set(["network", "rateLimited"]);

/** Connecting another login failed. The person is still signed in, so the page they came from opens. */
const BACK_REASONS: ReadonlySet<AuthErrorKey> = new Set(["identityInUse", "linkingOff"]);

/** Says why sign-in stopped, and where to go from here. */
export function AuthErrorPanel(props: AuthErrorPanelProps): React.JSX.Element {
  const { reason, config, linkType = null, next = null, focusTitle } = props;
  const t = useTranslations("auth");
  const expired = reason === "linkExpired";
  const passwordLink = isPasswordLink(linkType);
  const otherBrowser = reason === "linkOtherBrowser";
  const offersNewLink =
    config.emailSignIn && (reason === "sessionMissing" || (passwordLink && (expired || otherBrowser)));
  const explainsNewLink = config.emailSignIn && expired && !passwordLink;
  const returnHref = resolveSafeNext(next, config.allowedReturnOrigins);
  const retryHref = RETRY_REASONS.has(reason) ? returnHref : null;
  const backHref = BACK_REASONS.has(reason) ? returnHref : null;
  // Without a password link this can be Google, GitHub or a link that confirms an address.
  const description = otherBrowser && !passwordLink ? t("errorPage.signInNotFinished") : t(`errors.${reason}`);

  return (
    <AuthCard title={t("errorPage.title")} description={description} focusTitle={focusTitle}>
      {explainsNewLink ? <p className="text-sm text-muted-foreground">{t("errorPage.linkHelp")}</p> : null}
      <div className="flex flex-col gap-2">
        {backHref ? (
          <Button asChild className="w-full">
            <a href={backHref}>{t("errorPage.back")}</a>
          </Button>
        ) : null}
        {retryHref ? (
          <Button asChild className="w-full">
            <a href={retryHref}>{t("errorPage.retry")}</a>
          </Button>
        ) : null}
        {offersNewLink ? (
          // The French label needs a second line on a narrow phone.
          <Button asChild className="h-auto min-h-9 w-full whitespace-normal text-center">
            <a href={config.paths.forgotPassword}>{t("errorPage.newLink")}</a>
          </Button>
        ) : null}
        <Button asChild variant={offersNewLink || retryHref || backHref ? "outline" : "default"} className="w-full">
          <a href={logInPath(next, config)}>{t("errorPage.logIn")}</a>
        </Button>
      </div>
    </AuthCard>
  );
}
