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
  signUpEnabled: false,
  landingUrl: LANDING,
  paths: {
    login: "/en/auth/login",
    updatePassword: "/en/auth/update-password",
    confirm: "/en/auth/confirm",
    callback: "/auth/callback",
    error: "/en/auth/error",
  },
};
const CALLBACK = "https://www.example.com/auth/callback?next=";
const FOREIGN = "https://evil.example/";
const ACCOUNT = { email: "a@example.com" };

interface ActionCase {
  name: string;
  run: (actions: AuthActions) => Promise<unknown>;
  method: string;
  args: unknown[];
}

/** Each action with the exact Supabase call it makes. */
const CASES: ActionCase[] = [
  {
    name: "signInWithProvider",
    run: (a) => a.signInWithProvider({ provider: "google", next: "/en/media" }),
    method: "signInWithOAuth",
    args: [{ provider: "google", options: { redirectTo: `${CALLBACK}%2Fen%2Fmedia` } }],
  },
  {
    name: "exchangeCode",
    run: (a) => a.exchangeCode({ code: "one-time-code" }),
    method: "exchangeCodeForSession",
    args: ["one-time-code"],
  },
  {
    name: "sendEmailCode",
    run: (a) => a.sendEmailCode({ email: ACCOUNT.email }),
    method: "signInWithOtp",
    args: [{ email: ACCOUNT.email, options: { shouldCreateUser: false } }],
  },
  {
    name: "verifyEmailCode",
    run: (a) => a.verifyEmailCode({ email: ACCOUNT.email, code: "12345678" }),
    method: "verifyOtp",
    args: [{ email: ACCOUNT.email, token: "12345678", type: "email" }],
  },
  {
    name: "confirmEmailLink",
    run: (a) => a.confirmEmailLink({ tokenHash: "hash", type: "email" }),
    method: "verifyOtp",
    args: [{ token_hash: "hash", type: "email" }],
  },
  { name: "signOut", run: (a) => a.signOut(), method: "signOut", args: [{ scope: "local" }] },
  { name: "signOut others", run: (a) => a.signOut({ scope: "others" }), method: "signOut", args: [{ scope: "others" }] },
];

/** Actions of a site with other methods, and the function that would create the client. */
function siteWith(config: Partial<AuthSiteConfig>, method: string) {
  const call = vi.fn().mockResolvedValue({ data: { session: null }, error: null });
  const getSession = async (): Promise<object> => ({ data: { session: { user: { id: "user-1" } } }, error: null });
  const client = { auth: { getSession, [method]: call }, startLocalSignOut: () => () => undefined } as unknown as AuthClient;
  const getClient = vi.fn(() => client);
  return { actions: createAuthActions(getClient, { ...CONFIG, ...config }), getClient, call };
}
const NOT_OFFERED = { ok: false, error: "methodNotOffered" };

/** A client with one method and a stored session, so an action that calls another method fails. */
function actionsWith(method: string, call: () => Promise<unknown>): AuthActions {
  const getSession = async (): Promise<object> => ({ data: { session: { user: { id: "user-1" } } }, error: null });
  const client = { auth: { getSession, [method]: call }, startLocalSignOut: () => () => undefined } as unknown as AuthClient;
  return createAuthActions(() => client, CONFIG);
}

describe("a method that the site does not offer", () => {
  it("refuses another provider without a client, and keeps its own", async () => {
    const { actions, getClient, call } = siteWith({ providers: ["google"] }, "signInWithOAuth");
    await expect(actions.signInWithProvider({ provider: "github", next: null })).resolves.toEqual(NOT_OFFERED);
    expect(getClient).not.toHaveBeenCalled();
    await expect(actions.signInWithProvider({ provider: "google", next: null })).resolves.toMatchObject({ ok: true });
    expect(call).toHaveBeenCalledOnce();
  });

  it.each([ACCOUNT.email, "unknown@example.com"])("sends and checks no code for %s when email is off", async (email) => {
    const { actions, getClient } = siteWith({ emailSignIn: false }, "verifyOtp");
    await expect(actions.sendEmailCode({ email })).resolves.toEqual(NOT_OFFERED);
    await expect(actions.verifyEmailCode({ email, code: "12345678" })).resolves.toEqual(NOT_OFFERED);
    expect(getClient).not.toHaveBeenCalled();
  });

  it.each(CASES.filter(({ name }) => /^(exchangeCode|confirmEmailLink|signOut)/.test(name)))(
    "still runs $name when no method is offered",
    async ({ run, method, args }) => {
      const { actions, call } = siteWith({ providers: [], emailSignIn: false }, method);
      await expect(run(actions)).resolves.toMatchObject({ ok: true });
      expect(call).toHaveBeenCalledExactlyOnceWith(...args);
    },
  );
});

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
    { code: "otp_disabled", status: 422 },
    { code: "signup_disabled", status: 422 },
    { code: "over_email_send_rate_limit", status: 429 },
    { code: "email_address_not_authorized", status: 400 },
  ])("sends a code without telling by $code that an address has an account", async ({ code, status }) => {
    const refused = vi.fn().mockResolvedValue({ data: {}, error: { name: "AuthApiError", status, code } });
    const actions = actionsWith("signInWithOtp", refused);
    await expect(actions.sendEmailCode({ email: ACCOUNT.email })).resolves.toEqual({ ok: true, value: null });
  });

  it("creates an account for a new address only while sign-up is on", async () => {
    const { actions, call } = siteWith({ signUpEnabled: true }, "signInWithOtp");
    await expect(actions.sendEmailCode({ email: ACCOUNT.email })).resolves.toEqual({ ok: true, value: null });
    expect(call).toHaveBeenCalledExactlyOnceWith({ email: ACCOUNT.email, options: { shouldCreateUser: true } });
  });

  it("passes the token of the bot check on, and names a refused one", async () => {
    const { actions, call } = siteWith({}, "signInWithOtp");
    await actions.sendEmailCode({ email: ACCOUNT.email, captchaToken: "token-1" });
    expect(call).toHaveBeenCalledExactlyOnceWith({
      email: ACCOUNT.email,
      options: { shouldCreateUser: false, captchaToken: "token-1" },
    });
    call.mockResolvedValue({ data: {}, error: { name: "AuthApiError", status: 400, code: "captcha_failed" } });
    await expect(actions.sendEmailCode({ email: ACCOUNT.email })).resolves.toEqual({ ok: false, error: "botCheckFailed" });
  });

  it.each([
    { code: "over_email_send_rate_limit", status: 429, answer: { ok: false, error: "rateLimited" } },
    { code: "email_address_not_authorized", status: 400, answer: { ok: false, error: "unexpected" } },
    { code: "otp_disabled", status: 422, answer: { ok: true, value: null } },
    { code: "signup_disabled", status: 422, answer: { ok: true, value: null } },
  ])("while sign-up is on, $code gives an answer that fits every address", async ({ code, status, answer }) => {
    const { actions, call } = siteWith({ signUpEnabled: true }, "signInWithOtp");
    call.mockResolvedValue({ data: {}, error: { name: "AuthApiError", status, code } });
    await expect(actions.sendEmailCode({ email: ACCOUNT.email })).resolves.toEqual(answer);
  });

  it("names the limit per network address when sending a code, because it shows nothing about the address", async () => {
    const error = { name: "AuthApiError", status: 429, code: "over_request_rate_limit" };
    const actions = actionsWith("signInWithOtp", vi.fn().mockResolvedValue({ data: {}, error }));
    await expect(actions.sendEmailCode({ email: ACCOUNT.email })).resolves.toEqual({ ok: false, error: "rateLimited" });
  });

  it.each([
    ["sendEmailCode", "signInWithOtp", (a: AuthActions) => a.sendEmailCode({ email: ACCOUNT.email })],
    ["verifyEmailCode", "verifyOtp", (a: AuthActions) => a.verifyEmailCode({ email: ACCOUNT.email, code: "12345678" })],
  ] as const)("%s turns a failed network into network", async (_name, method, run) => {
    const thrown = vi.fn().mockRejectedValue({ name: "AuthRetryableFetchError", status: 0 });
    await expect(run(actionsWith(method, thrown))).resolves.toEqual({ ok: false, error: "network" });
  });

  it.each([
    { name: "a wrong, used or expired code", error: { status: 403, code: "otp_expired" }, shown: "codeInvalid" },
    { name: "too many attempts", error: { status: 429 }, shown: "rateLimited" },
  ])("verifies a code: $name", async ({ error, shown }) => {
    const refused = vi.fn().mockResolvedValue({ data: {}, error: { name: "AuthApiError", ...error } });
    const actions = actionsWith("verifyOtp", refused);
    await expect(actions.verifyEmailCode({ email: ACCOUNT.email, code: "12345678" })).resolves.toEqual({
      ok: false,
      error: shown,
    });
  });

  it("logs nothing when it sends or verifies a code", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation(() => undefined),
    );
    const error = { name: "AuthApiError", status: 403, code: "otp_expired" };
    await actionsWith("signInWithOtp", vi.fn().mockResolvedValue({ data: {}, error })).sendEmailCode({
      email: ACCOUNT.email,
    });
    await actionsWith("verifyOtp", vi.fn().mockRejectedValue(error)).verifyEmailCode({
      email: ACCOUNT.email,
      code: "12345678",
    });
    for (const spy of spies) {
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    }
  });

  it.each(CASES)("$name does not throw when there is no client", async ({ run }) => {
    const actions = createAuthActions(() => {
      throw new Error("Missing Supabase settings");
    }, CONFIG);
    await expect(run(actions)).resolves.toEqual({ ok: false, error: "unexpected" });
  });

  it("explains a code that another browser asked for", async () => {
    const error = { name: "AuthPKCECodeVerifierMissingError", status: 400, code: "pkce_code_verifier_not_found" };
    const actions = actionsWith("exchangeCodeForSession", vi.fn().mockResolvedValue({ data: null, error }));
    await expect(actions.exchangeCode({ code: "one-time-code" })).resolves.toEqual({
      ok: false,
      error: "linkOtherBrowser",
    });
  });

  it("creates the client only when an action runs", async () => {
    const signInWithOtp = vi.fn().mockResolvedValue({ error: null });
    const getClient = vi.fn(() => ({ auth: { signInWithOtp } }) as unknown as AuthClient);
    const actions = createAuthActions(getClient, CONFIG);
    expect(getClient).not.toHaveBeenCalled();
    await actions.sendEmailCode(ACCOUNT);
    expect(getClient).toHaveBeenCalledOnce();
  });

  it("has no password action", () => {
    const actions = createAuthActions(() => ({}) as unknown as AuthClient, CONFIG);
    expect(Object.keys(actions).sort()).toEqual([
      "confirmEmailLink",
      "exchangeCode",
      "sendEmailCode",
      "signInWithProvider",
      "signOut",
      "verifyEmailCode",
    ]);
  });

  it("never sends a foreign return address to a provider", async () => {
    const call = vi.fn().mockResolvedValue({ data: { session: null }, error: null });
    await actionsWith("signInWithOAuth", call).signInWithProvider({ provider: "github", next: FOREIGN });
    const sent = JSON.stringify(call.mock.calls);
    expect(sent).not.toContain("evil.example");
    expect(sent).toContain(encodeURIComponent(LANDING));
  });
});
