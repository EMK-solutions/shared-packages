export const AUTH_ERROR_KEYS = [
  "invalidCredentials",
  "emailNotConfirmed",
  "accountExists",
  "signUpClosed",
  "weakPassword",
  "samePassword",
  "rateLimited",
  "linkExpired",
  "linkOtherBrowser",
  "signInCancelled",
  "sessionMissing",
  "emailSignInOff",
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
  ["invalid_credentials", "invalidCredentials"],
  ["email_not_confirmed", "emailNotConfirmed"],
  ["user_already_exists", "accountExists"],
  ["email_exists", "accountExists"],
  ["signup_disabled", "signUpClosed"],
  ["weak_password", "weakPassword"],
  ["same_password", "samePassword"],
  ["over_email_send_rate_limit", "rateLimited"],
  ["over_request_rate_limit", "rateLimited"],
  ["otp_expired", "linkExpired"],
  ["flow_state_expired", "linkExpired"],
  ["flow_state_not_found", "linkExpired"],
  ["pkce_code_verifier_not_found", "linkOtherBrowser"],
  ["bad_code_verifier", "linkOtherBrowser"],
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
