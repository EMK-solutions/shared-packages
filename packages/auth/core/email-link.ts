import { authErrorKeyFromCode } from "./auth-error";
import type { AuthErrorKey } from "./auth-error";

const EMAIL_LINK_TYPES = ["signup", "email", "recovery", "invite", "magiclink", "email_change"] as const;

export type EmailLinkType = (typeof EMAIL_LINK_TYPES)[number];

export type EmailLink =
  | { kind: "token"; tokenHash: string; type: EmailLinkType }
  | { kind: "code"; code: string }
  | { kind: "failed"; reason: AuthErrorKey }
  | { kind: "none" };

/** Reads a link type from a URL. Unknown text becomes null. */
export function parseEmailLinkType(value: string | null): EmailLinkType | null {
  return EMAIL_LINK_TYPES.find((known) => known === value) ?? null;
}

/** These links led to the new-password page. Nobody has a password any more, so they are refused. */
export function isPasswordLink(type: EmailLinkType | null): boolean {
  return type === "recovery" || type === "invite";
}

/**
 * Reads what an email link carries. An error wins over a token, and a token over a code.
 * `error_code` wins over `error`, because Supabase sends `error=access_denied&error_code=otp_expired`.
 */
export function readEmailLink(params: { get(name: string): string | null }): EmailLink {
  const errorCode = params.get("error_code") || params.get("error");
  if (errorCode) {
    return { kind: "failed", reason: authErrorKeyFromCode(errorCode) };
  }
  const tokenHash = params.get("token_hash");
  if (tokenHash) {
    const type = parseEmailLinkType(params.get("type"));
    return type ? { kind: "token", tokenHash, type } : { kind: "failed", reason: "linkExpired" };
  }
  const code = params.get("code");
  return code ? { kind: "code", code } : { kind: "none" };
}
