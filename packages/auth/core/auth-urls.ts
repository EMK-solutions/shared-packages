import { isPasswordLink } from "./email-link";
import { resolveSafeNext } from "./safe-next";
import type { AuthErrorKey } from "./auth-error";
import type { AuthSiteConfig } from "./auth-site-config";
import type { EmailLinkType } from "./email-link";

/** The checked return address, or the landing page when `next` is missing or not allowed. */
export function returnAddress(next: string | null, config: AuthSiteConfig): string {
  return resolveSafeNext(next, config.allowedReturnOrigins) ?? config.landingUrl;
}

/** Adds `next` to a path that has no query yet. It does not check `next`. */
export function withNext(path: string, next: string | null): string {
  return next ? `${path}?next=${encodeURIComponent(next)}` : path;
}

/** Where a sign-in provider sends the browser back to. */
export function callbackUrl(next: string | null, config: AuthSiteConfig): string {
  return withNext(`${config.siteUrl}${config.paths.callback}`, returnAddress(next, config));
}

/** The address in an email. It always has a query, because the email template appends `&token_hash=`. */
export function emailLinkUrl(next: string, config: AuthSiteConfig): string {
  return `${config.siteUrl}${config.paths.confirm}?next=${encodeURIComponent(next)}`;
}

/** The log-in page, with the return address when it is allowed. */
export function logInPath(next: string | null, config: AuthSiteConfig): string {
  return withNext(config.paths.login, resolveSafeNext(next, config.allowedReturnOrigins));
}

export interface ErrorPathOptions {
  /** The type of the email link that failed, so the error page can offer the right new link. */
  linkType?: EmailLinkType;
  /** The return address from the URL. Only an allowed one is passed on, for the log-in link. */
  next?: string | null;
}

export function errorPath(reason: AuthErrorKey, config: AuthSiteConfig, options: ErrorPathOptions = {}): string {
  const query = new URLSearchParams({ reason });
  if (options.linkType) {
    query.set("type", options.linkType);
  }
  const next = resolveSafeNext(options.next, config.allowedReturnOrigins);
  if (next) {
    query.set("next", next);
  }
  return `${config.paths.error}?${query}`;
}

/** Where a confirmed email link ends: recovery and invite need a new password first. */
export function afterEmailLink(type: EmailLinkType, next: string | null, config: AuthSiteConfig): string {
  return isPasswordLink(type) ? config.paths.updatePassword : returnAddress(next, config);
}
