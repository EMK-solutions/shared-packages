export const AUTH_ERROR_KEYS = [
  "signUpClosed",
  "rateLimited",
  "linkExpired",
  "linkOtherBrowser",
  /** A wrong, used or expired email code, or an unknown address. Only the code form and `verifyEmailCode` give it. */
  "codeInvalid",
  /** A way to log in that this site does not offer. Only an action gives it, never Supabase. */
  "methodNotOffered",
  /** The bot check gave no token, or Supabase refused the token. */
  "botCheckFailed",
  "signInCancelled",
  "sessionMissing",
  /** A password link from an older email. Nobody uses passwords any more. */
  "passwordLinkRetired",
  "identityInUse",
  "linkingOff",
  "lastSignInMethod",
  "emailInUse",
  "network",
  "unexpected",
] as const;

/** Names a message under `auth.errors`. */
export type AuthErrorKey = (typeof AUTH_ERROR_KEYS)[number];

// Maps, not objects: a code from a URL such as "toString" must not find an inherited member.
const KEY_BY_CODE = new Map<string, AuthErrorKey>([
  ["signup_disabled", "signUpClosed"],
  ["over_email_send_rate_limit", "rateLimited"],
  ["over_request_rate_limit", "rateLimited"],
  ["otp_expired", "linkExpired"],
  ["flow_state_expired", "linkExpired"],
  ["flow_state_not_found", "linkExpired"],
  ["pkce_code_verifier_not_found", "linkOtherBrowser"],
  ["bad_code_verifier", "linkOtherBrowser"],
  ["captcha_failed", "botCheckFailed"],
  ["access_denied", "signInCancelled"],
  ["session_not_found", "sessionMissing"],
  ["session_expired", "sessionMissing"],
  ["reauthentication_needed", "sessionMissing"],
  ["identity_already_exists", "identityInUse"],
  ["manual_linking_disabled", "linkingOff"],
  ["single_identity_not_deletable", "lastSignInMethod"],
  ["email_conflict_identity_not_deletable", "emailInUse"],
]);

const KEY_BY_NAME = new Map<string, AuthErrorKey>([
  ["AuthSessionMissingError", "sessionMissing"],
  ["AuthRetryableFetchError", "network"],
]);

const TOO_MANY_REQUESTS = 429;

export function authErrorKeyFromCode(code: string | null | undefined): AuthErrorKey {
  return KEY_BY_CODE.get(code ?? "") ?? "unexpected";
}

/** Reads the code first, then the name, then the status of a returned or thrown error. */
export function authErrorKey(error: unknown): AuthErrorKey {
  if (typeof error !== "object" || error === null) {
    return "unexpected";
  }
  const { code, name, status } = error as { code?: unknown; name?: unknown; status?: unknown };
  const known =
    (typeof code === "string" ? KEY_BY_CODE.get(code) : undefined) ??
    (typeof name === "string" ? KEY_BY_NAME.get(name) : undefined);
  return known ?? (status === TOO_MANY_REQUESTS ? "rateLimited" : "unexpected");
}

/** Reads a key from a URL. Unknown text becomes "unexpected". */
export function parseAuthErrorKey(value: string | null): AuthErrorKey {
  return AUTH_ERROR_KEYS.find((key) => key === value) ?? "unexpected";
}
