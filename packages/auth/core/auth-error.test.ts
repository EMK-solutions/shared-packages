import { describe, expect, it } from "vitest";
import { AUTH_ERROR_KEYS, authErrorKey, authErrorKeyFromCode, parseAuthErrorKey } from "./auth-error";

const CODES = [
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
] as const;

describe("error codes", () => {
  it.each(CODES)("maps %s to %s", (code, key) => {
    expect(authErrorKeyFromCode(code)).toBe(key);
    expect(authErrorKey({ name: "AuthApiError", status: 400, code })).toBe(key);
  });

  it.each([null, undefined, "", "bad_json", "__proto__", "toString"])("maps %j to unexpected", (code) => {
    expect(authErrorKeyFromCode(code)).toBe("unexpected");
  });
});

describe("authErrorKey", () => {
  it("reads the name when there is no known code", () => {
    expect(authErrorKey({ name: "AuthSessionMissingError", status: 400 })).toBe("sessionMissing");
    expect(authErrorKey({ name: "AuthRetryableFetchError", status: 0 })).toBe("network");
  });

  it("reads status 429", () => {
    expect(authErrorKey({ name: "AuthApiError", status: 429 })).toBe("rateLimited");
    expect(authErrorKey({ name: "AuthApiError", status: 429, code: "new_limit" })).toBe("rateLimited");
  });

  it.each([null, undefined, "invalid_credentials", 429, {}, new Error("x"), { code: 1, name: 2, status: "429" }])(
    "gives unexpected for anything else",
    (error) => {
      expect(authErrorKey(error)).toBe("unexpected");
    },
  );
});

describe("parseAuthErrorKey", () => {
  it.each(AUTH_ERROR_KEYS)("keeps %s", (key) => {
    expect(parseAuthErrorKey(key)).toBe(key);
  });

  it.each([null, "", "otp_expired", "<b>text</b>", "__proto__", "toString"])("turns %j into unexpected", (value) => {
    expect(parseAuthErrorKey(value)).toBe("unexpected");
  });
});
