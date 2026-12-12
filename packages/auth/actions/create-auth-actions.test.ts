import { describe, expect, it, vi } from "vitest";
import { createAuthActions } from "./create-auth-actions";
import type { AuthSiteConfig } from "../core/auth-site-config";
import type { AuthActions } from "./create-auth-actions";
import type { AuthClient } from "./sign-out";

const LANDING = "https://workflows.example.com/en";
const CONFIG: AuthSiteConfig = {
  siteUrl: "https://www.example.com",
  allowedReturnOrigins: ["https://workflows.example.com"],
  providers: ["google", "github"],
  emailSignIn: true,
  signUpEnabled: true,
  landingUrl: LANDING,
  paths: {
    login: "/en/auth/login",
    signUp: "/en/auth/sign-up",
    forgotPassword: "/en/auth/forgot-password",
    updatePassword: "/en/auth/update-password",
    confirm: "/en/auth/confirm",
    callback: "/auth/callback",
    error: "/en/auth/error",
  },
};
const CONFIRM = "https://www.example.com/en/auth/confirm?next=";
const CALLBACK = "https://www.example.com/auth/callback?next=";
const FOREIGN = "https://evil.example/";
const ACCOUNT = { email: "a@example.com", password: "long-password" };

interface ActionCase {
  name: string;
  run: (actions: AuthActions) => Promise<unknown>;
  method: string;
  args: unknown[];
}

/** Each action with the exact Supabase call it makes. */
const CASES: ActionCase[] = [
  {
    name: "signInWithPassword",
    run: (a) => a.signInWithPassword(ACCOUNT),
    method: "signInWithPassword",
    args: [ACCOUNT],
  },
  {
    name: "signInWithProvider",
    run: (a) => a.signInWithProvider({ provider: "google", next: "/en/media" }),
    method: "signInWithOAuth",
    args: [{ provider: "google", options: { redirectTo: `${CALLBACK}%2Fen%2Fmedia` } }],
  },
  {
    name: "signUp",
    run: (a) => a.signUp({ ...ACCOUNT, next: "/en/media" }),
    method: "signUp",
    args: [{ ...ACCOUNT, options: { emailRedirectTo: `${CONFIRM}%2Fen%2Fmedia` } }],
  },
  {
    name: "resendConfirmation",
    run: (a) => a.resendConfirmation({ email: ACCOUNT.email, next: null }),
    method: "resend",
    args: [
      { type: "signup", email: ACCOUNT.email, options: { emailRedirectTo: `${CONFIRM}${encodeURIComponent(LANDING)}` } },
    ],
  },
  {
    name: "requestPasswordReset",
    run: (a) => a.requestPasswordReset({ email: ACCOUNT.email }),
    method: "resetPasswordForEmail",
    args: [ACCOUNT.email, { redirectTo: `${CONFIRM}%2Fen%2Fauth%2Fupdate-password` }],
  },
  {
    name: "confirmEmailLink",
    run: (a) => a.confirmEmailLink({ tokenHash: "hash", type: "recovery" }),
    method: "verifyOtp",
    args: [{ token_hash: "hash", type: "recovery" }],
  },
  {
    name: "updatePassword",
    run: (a) => a.updatePassword({ password: ACCOUNT.password }),
    method: "updateUser",
    args: [{ password: ACCOUNT.password }],
  },
  { name: "signOut", run: (a) => a.signOut(), method: "signOut", args: [{ scope: "local" }] },
  { name: "signOut others", run: (a) => a.signOut({ scope: "others" }), method: "signOut", args: [{ scope: "others" }] },
];

/** A client with one method, so an action that calls another method fails. */
function actionsWith(method: string, call: () => Promise<unknown>): AuthActions {
  const client = { auth: { [method]: call }, startLocalSignOut: () => () => undefined } as unknown as AuthClient;
  return createAuthActions(() => client, CONFIG);
}

describe("createAuthActions", () => {
  it.each(CASES)("$name makes one exact Supabase call", async ({ run, method, args }) => {
    const call = vi.fn().mockResolvedValue({ data: { session: null }, error: null });
    await expect(run(actionsWith(method, call))).resolves.toMatchObject({ ok: true });
    expect(call).toHaveBeenCalledExactlyOnceWith(...args);
  });

  it.each(CASES)("$name turns a returned error and a thrown error into a key", async ({ run, method }) => {
    const error = { name: "AuthApiError", status: 429, code: "over_request_rate_limit" };
    const failed = { ok: false, error: "rateLimited" };
    const returned = vi.fn().mockResolvedValue({ data: { session: null }, error });
    await expect(run(actionsWith(method, returned))).resolves.toEqual(failed);
    await expect(run(actionsWith(method, vi.fn().mockRejectedValue(error)))).resolves.toEqual(failed);
  });

  it.each([
    { code: "over_email_send_rate_limit", status: 429, shown: "rateLimited" },
    { code: "email_address_not_authorized", status: 400, shown: "unexpected" },
  ])("does not tell by $code that an address has an account", async ({ code, status, shown }) => {
    const limited = { data: null, error: { name: "AuthApiError", status, code } };
    const reset = actionsWith("resetPasswordForEmail", vi.fn().mockResolvedValue(limited));
    await expect(reset.requestPasswordReset({ email: ACCOUNT.email })).resolves.toEqual({ ok: true, value: null });
    const resend = actionsWith("resend", vi.fn().mockResolvedValue(limited));
    await expect(resend.resendConfirmation({ email: ACCOUNT.email, next: null })).resolves.toEqual({
      ok: false,
      error: shown,
    });
  });

  it.each(CASES)("$name does not throw when there is no client", async ({ run }) => {
    const actions = createAuthActions(() => {
      throw new Error("Missing Supabase settings");
    }, CONFIG);
    await expect(run(actions)).resolves.toEqual({ ok: false, error: "unexpected" });
  });

  it("creates the client only when an action runs", async () => {
    const signInWithPassword = vi.fn().mockResolvedValue({ error: null });
    const getClient = vi.fn(() => ({ auth: { signInWithPassword } }) as unknown as AuthClient);
    const actions = createAuthActions(getClient, CONFIG);
    expect(getClient).not.toHaveBeenCalled();
    await actions.signInWithPassword(ACCOUNT);
    expect(getClient).toHaveBeenCalledOnce();
  });

  it("says whether the new account is signed in already", async () => {
    const signedUp = (session: object | null): Promise<unknown> =>
      actionsWith("signUp", async () => ({ data: { session }, error: null })).signUp({ ...ACCOUNT, next: null });
    await expect(signedUp({})).resolves.toEqual({ ok: true, value: { signedIn: true } });
    await expect(signedUp(null)).resolves.toEqual({ ok: true, value: { signedIn: false } });
  });

  it.each<[string, (actions: AuthActions) => Promise<unknown>]>([
    ["signInWithOAuth", (a) => a.signInWithProvider({ provider: "github", next: FOREIGN })],
    ["signUp", (a) => a.signUp({ ...ACCOUNT, next: FOREIGN })],
    ["resend", (a) => a.resendConfirmation({ email: ACCOUNT.email, next: FOREIGN })],
  ])("never sends a foreign return address to %s", async (method, run) => {
    const call = vi.fn().mockResolvedValue({ data: { session: null }, error: null });
    await run(actionsWith(method, call));
    const sent = JSON.stringify(call.mock.calls);
    expect(sent).not.toContain("evil.example");
    expect(sent).toContain(encodeURIComponent(LANDING));
  });
});
