import { callbackUrl } from "../core/auth-urls";
import { offersProvider } from "../core/offered-methods";
import { METHOD_NOT_OFFERED, noValue, toAuthResult } from "./auth-result";
import { signOut } from "./sign-out";
import type { AuthProvider, AuthSiteConfig } from "../core/auth-site-config";
import type { EmailLinkType } from "../core/email-link";
import type { AuthResult } from "./auth-result";
import type { AuthClient, SignOutScope } from "./sign-out";

/**
 * Everything a person or a script can do to sign in or out. No action throws, and none logs its input. A way to log in that
 * the site does not offer gives `methodNotOffered` without a call to Supabase.
 */
export interface AuthActions {
  /** Sends the browser to the provider. */
  signInWithProvider(input: { provider: AuthProvider; next: string | null }): Promise<AuthResult>;
  /** Finishes a sign-in that returned with a code. The code works once, in the browser that started the sign-in. */
  exchangeCode(input: { code: string }): Promise<AuthResult>;
  /**
   * Sends a log-in code to the address. While sign-up is off, only when an account uses it: the answer is the same for
   * an unknown address, an unconfirmed one, and an address that got a code less than a minute ago. While sign-up is
   * on, an unknown address gets a code too, and an account. `captchaToken` comes from the bot check of the site and
   * works once.
   */
  sendEmailCode(input: { email: string; captchaToken?: string }): Promise<AuthResult>;
  /** Logs in with the code. A wrong, used or expired code, and an unknown address, give `codeInvalid`. */
  verifyEmailCode(input: { email: string; code: string }): Promise<AuthResult>;
  /** Uses the link up: a second call with the same token fails. */
  confirmEmailLink(input: { tokenHash: string; type: EmailLinkType }): Promise<AuthResult>;
  signOut(input?: { scope?: SignOutScope }): Promise<AuthResult>;
}

/**
 * Supabase gives these only when it tries to send the email. While sign-up is off it sends none to an unknown address,
 * so they show that the address has an account. While sign-up is on, every address gets an email, and they show nothing.
 */
const ERRORS_OF_THE_EMAIL = ["over_email_send_rate_limit", "email_address_not_authorized"];

/**
 * Supabase refuses a new account: `otp_disabled` for an unknown address, `signup_disabled` for an unconfirmed one and,
 * when only the Supabase project has sign-up off, for an unknown one.
 */
const ERRORS_OF_A_NEW_ACCOUNT = ["otp_disabled", "signup_disabled"];

/** The same as the success of the call, when its error would tell whether the address has an account. */
function hidingTheAccount<R extends { error: { code?: string } | null }>(
  response: R,
  signUpEnabled: boolean,
): R | { error: null } {
  const hidden = signUpEnabled ? ERRORS_OF_A_NEW_ACCOUNT : [...ERRORS_OF_THE_EMAIL, ...ERRORS_OF_A_NEW_ACCOUNT];
  return hidden.includes(response.error?.code ?? "") ? { error: null } : response;
}

/** `getClient` runs only when an action runs, so a form can render on the server without a browser client. */
export function createAuthActions(getClient: () => AuthClient, config: AuthSiteConfig): AuthActions {
  return {
    signInWithProvider: async ({ provider, next }) => {
      if (!offersProvider(provider, config)) {
        return METHOD_NOT_OFFERED;
      }
      return toAuthResult(
        async () => getClient().auth.signInWithOAuth({ provider, options: { redirectTo: callbackUrl(next, config) } }),
        noValue,
      );
    },

    exchangeCode: ({ code }) => toAuthResult(async () => getClient().auth.exchangeCodeForSession(code), noValue),

    sendEmailCode: async ({ email, captchaToken }) => {
      if (!config.emailSignIn) {
        return METHOD_NOT_OFFERED;
      }
      return toAuthResult(
        async () => {
          // Without a value, auth-js would create accounts.
          const signUpEnabled = config.signUpEnabled === true;
          const options = { shouldCreateUser: signUpEnabled, ...(captchaToken === undefined ? {} : { captchaToken }) };
          return hidingTheAccount(await getClient().auth.signInWithOtp({ email, options }), signUpEnabled);
        },
        noValue,
      );
    },

    verifyEmailCode: async ({ email, code }) => {
      if (!config.emailSignIn) {
        return METHOD_NOT_OFFERED;
      }
      const result = await toAuthResult(
        async () => getClient().auth.verifyOtp({ email, token: code, type: "email" }),
        noValue,
      );
      return !result.ok && result.error === "linkExpired" ? { ok: false, error: "codeInvalid" } : result;
    },

    confirmEmailLink: ({ tokenHash, type }) =>
      toAuthResult(async () => getClient().auth.verifyOtp({ token_hash: tokenHash, type }), noValue),

    signOut: async ({ scope } = {}) => {
      try {
        return await signOut(getClient(), scope);
      } catch {
        return { ok: false, error: "unexpected" };
      }
    },
  };
}
