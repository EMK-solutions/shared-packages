import { returnAddress } from "./auth-urls";
import type { AuthSiteConfig } from "./auth-site-config";
import type { EmailLinkType } from "./email-link";

/**
 * The type of an email link that arrives without one. The old email template sends only a code or an error,
 * but a password link returns to the retired new-password page, in the language of the person who asked for it.
 * `updatePasswordPaths` holds that page in every language of the site. The sites refuse such a link.
 */
export function linkTypeOfNext(next: string | null, updatePasswordPaths: readonly string[]): EmailLinkType | undefined {
  return next !== null && updatePasswordPaths.includes(next) ? "recovery" : undefined;
}

/**
 * Where a link with a code ends. A return address never names a sign-in page, with one exception:
 * a password link keeps the retired new-password page, so the callback can recognize and refuse it.
 */
export function linkReturnAddress(
  next: string | null,
  config: AuthSiteConfig,
  updatePasswordPaths: readonly string[],
): string {
  return next !== null && linkTypeOfNext(next, updatePasswordPaths) ? next : returnAddress(next, config);
}
