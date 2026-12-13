import { callbackUrl, emailLinkUrl, returnAddress } from "../core/auth-urls";
import { noValue, toAuthResult } from "./auth-result";
import { signOut } from "./sign-out";
import type { AuthProvider, AuthSiteConfig } from "../core/auth-site-config";
import type { EmailLinkType } from "../core/email-link";
import type { AuthResult } from "./auth-result";
import type { AuthClient, SignOutScope } from "./sign-out";

/** Everything a person or a script can do to sign in or out. No action throws, and none logs its input. */
export interface AuthActions {
  signInWithPassword(input: { email: string; password: string }): Promise<AuthResult>;
  /** Sends the browser to the provider. */
  signInWithProvider(input: { provider: AuthProvider; next: string | null }): Promise<AuthResult>;
  /** Finishes a sign-in that returned with a code. The code works once, in the browser that started the sign-in. */
  exchangeCode(input: { code: string }): Promise<AuthResult>;
  /** `signedIn` is false when the address must be confirmed first. */
  signUp(input: { email: string; password: string; next: string | null }): Promise<AuthResult<{ signedIn: boolean }>>;
  resendConfirmation(input: { email: string; next: string | null }): Promise<AuthResult>;
  /**
   * Succeeds for an unknown address too, so it does not tell who has an account. Supabase sends an email only
   * to an address that has one, so the email limit and a refused address count as success.
   */
  requestPasswordReset(input: { email: string }): Promise<AuthResult>;
  /** Uses the link up: a second call with the same token fails. */
  confirmEmailLink(input: { tokenHash: string; type: EmailLinkType }): Promise<AuthResult>;
  /**
   * Changes the password of `userId` only. Another tab can replace the session while the form is open, and
   * Supabase would then change the password of the other account. That gives `sessionMissing`.
   */
  updatePassword(input: { userId: string; password: string }): Promise<AuthResult>;
  signOut(input?: { scope?: SignOutScope }): Promise<AuthResult>;
}

/** Supabase answers these only when it tries to send the email, so each would show that an account exists. */
const ERRORS_THAT_SHOW_AN_ACCOUNT = new Set(["over_email_send_rate_limit", "email_address_not_authorized"]);

/** Like the error of auth-js for a call that needs a session. */
const SESSION_MISSING = { name: "AuthSessionMissingError" };

/** `getClient` runs only when an action runs, so a form can render on the server without a browser client. */
export function createAuthActions(getClient: () => AuthClient, config: AuthSiteConfig): AuthActions {
  const confirmationUrl = (next: string | null): string => emailLinkUrl(returnAddress(next, config), config);

  return {
    signInWithPassword: ({ email, password }) =>
      toAuthResult(async () => getClient().auth.signInWithPassword({ email, password }), noValue),

    signInWithProvider: ({ provider, next }) =>
      toAuthResult(
        async () => getClient().auth.signInWithOAuth({ provider, options: { redirectTo: callbackUrl(next, config) } }),
        noValue,
      ),

    exchangeCode: ({ code }) => toAuthResult(async () => getClient().auth.exchangeCodeForSession(code), noValue),

    signUp: ({ email, password, next }) =>
      toAuthResult(
        async () => getClient().auth.signUp({ email, password, options: { emailRedirectTo: confirmationUrl(next) } }),
        ({ data }) => ({ signedIn: data.session !== null }),
      ),

    resendConfirmation: ({ email, next }) =>
      toAuthResult(
        async () =>
          getClient().auth.resend({ type: "signup", email, options: { emailRedirectTo: confirmationUrl(next) } }),
        noValue,
      ),

    requestPasswordReset: ({ email }) =>
      toAuthResult(async () => {
        const { error } = await getClient().auth.resetPasswordForEmail(email, {
          redirectTo: emailLinkUrl(config.paths.updatePassword, config),
        });
        return { error: ERRORS_THAT_SHOW_AN_ACCOUNT.has(error?.code ?? "") ? null : error };
      }, noValue),

    confirmEmailLink: ({ tokenHash, type }) =>
      toAuthResult(async () => getClient().auth.verifyOtp({ token_hash: tokenHash, type }), noValue),

    updatePassword: ({ userId, password }) =>
      toAuthResult(async () => {
        const { auth } = getClient();
        const { data, error } = await auth.getSession();
        if (error) {
          return { error };
        }
        return data.session?.user.id === userId ? auth.updateUser({ password }) : { error: SESSION_MISSING };
      }, noValue),

    signOut: async ({ scope } = {}) => {
      try {
        return await signOut(getClient(), scope);
      } catch {
        return { ok: false, error: "unexpected" };
      }
    },
  };
}
