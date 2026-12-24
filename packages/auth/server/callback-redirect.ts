import { authErrorKey } from "../core/auth-error";
import { errorPath, returnAddress } from "../core/auth-urls";
import { readEmailLink } from "../core/email-link";
import { isAbsoluteUrl } from "../core/safe-next";
import type { AuthErrorKey } from "../core/auth-error";
import type { AuthSiteConfig } from "../core/auth-site-config";

/** Safe to log: no code, token or address of a person. */
export interface CallbackFailure {
  status?: number | undefined;
  code?: string | undefined;
  /** The class of the error, for example `AuthRetryableFetchError`. */
  name?: string | undefined;
}

export interface CallbackRedirectOptions {
  /** The query of the callback address. */
  query: { get(name: string): string | null };
  /** `siteUrl` is the start of the result. Take it from a setting: behind a proxy, the address of the request can be an internal one. */
  config: AuthSiteConfig;
  /** `(code) => client.auth.exchangeCodeForSession(code)` of the server client that writes the cookies of this answer. */
  exchangeCode: (code: string) => Promise<{ error: CallbackFailure | null }>;
  /** Gets the reason of a failed exchange, for the log of the server. */
  onFailure?: (failure: CallbackFailure) => void;
}

/** The error of the exchange, also when it throws. Null when there is a session. */
async function exchangeError(exchange: () => Promise<{ error: CallbackFailure | null }>): Promise<CallbackFailure | null> {
  try {
    return (await exchange()).error;
  } catch (error: unknown) {
    return error instanceof Error ? error : { name: "unknown" };
  }
}

/**
 * What the page at `paths.callback` does: exchanges the code of a provider for a session, and says where the browser
 * goes next. That is the checked return address, or the error page. Always an absolute address.
 */
export async function callbackRedirect(options: CallbackRedirectOptions): Promise<string> {
  const { query, config, exchangeCode, onFailure } = options;
  const next = query.get("next");

  function fail(reason: AuthErrorKey): string {
    return `${config.siteUrl}${errorPath(reason, config, { next })}`;
  }

  const link = readEmailLink(query);
  if (link.kind === "failed") {
    return fail(link.reason);
  }
  if (link.kind !== "code") {
    return fail("unexpected");
  }
  const error = await exchangeError(() => exchangeCode(link.code));
  if (error) {
    onFailure?.({ status: error.status, code: error.code, name: error.name });
    return fail(authErrorKey(error));
  }
  const target = returnAddress(next, config);
  return isAbsoluteUrl(target) ? target : `${config.siteUrl}${target}`;
}
