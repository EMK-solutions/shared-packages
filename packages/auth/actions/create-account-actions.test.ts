import { afterEach, describe, expect, it, vi } from "vitest";
import { createAccountActions } from "./create-account-actions";
import type { AuthSiteConfig } from "../core/auth-site-config";
import type { AccountActions } from "./create-account-actions";
import type { AuthClient } from "./sign-out";

const CONFIG: AuthSiteConfig = {
  siteUrl: "https://workflows.example.com",
  allowedReturnOrigins: ["https://www.example.com"],
  providers: ["google", "github"],
  emailSignIn: true,
  signUpEnabled: false,
  landingUrl: "/en",
  paths: {
    login: "/en/auth/login",
    updatePassword: "/en/auth/update-password",
    confirm: "/en/auth/confirm",
    callback: "/en/auth/callback",
    error: "/en/auth/error",
  },
};
const USER = "user-1";
const NEXT = "/en/settings/account";
const GOOGLE = { identity_id: "g-1", provider: "google", identity_data: { email: "a@example.com" } };
const GITHUB = { identity_id: "h-1", provider: "github", identity_data: {} };
const EMAIL = { identity_id: "e-1", provider: "email" };
const DONE = { ok: true, value: null };

interface FakeOptions {
  user?: string | null;
  /** The address of the account in the session. */
  email?: string;
  /** Its address is confirmed. True when left out. */
  confirmed?: boolean;
  identities?: object[];
  config?: Partial<AuthSiteConfig>;
}

function setup({ user = USER, email, confirmed = true, identities = [GOOGLE, GITHUB], config }: FakeOptions = {}) {
  const session = user ? { user: { id: user, email, email_confirmed_at: confirmed ? "2026-01-01T00:00:00Z" : null } } : null;
  const auth = {
    getSession: vi.fn<() => Promise<unknown>>(async () => ({ data: { session }, error: null })),
    getUserIdentities: vi.fn<() => Promise<unknown>>(async () => ({ data: { identities }, error: null })),
    linkIdentity: vi.fn<(input: unknown) => Promise<unknown>>(async () => ({ data: {}, error: null })),
    unlinkIdentity: vi.fn<(input: unknown) => Promise<unknown>>(async () => ({ data: {}, error: null })),
    refreshSession: vi.fn<() => Promise<unknown>>(async () => ({ data: {}, error: null })),
    signOut: vi.fn<(input: unknown) => Promise<unknown>>(async () => ({ error: null })),
  };
  const actions = createAccountActions(() => ({ auth }) as unknown as AuthClient, { ...CONFIG, ...config });
  return { auth, actions };
}

const ACTIONS: [string, (actions: AccountActions) => Promise<unknown>, "getUserIdentities" | "linkIdentity" | "unlinkIdentity" | "signOut"][] = [
  ["listSignInMethods", (a) => a.listSignInMethods({ userId: USER }), "getUserIdentities"],
  ["connectProvider", (a) => a.connectProvider({ userId: USER, provider: "github", next: NEXT }), "linkIdentity"],
  ["disconnectProvider", (a) => a.disconnectProvider({ userId: USER, identityId: "g-1" }), "unlinkIdentity"],
  ["signOutOtherDevices", (a) => a.signOutOtherDevices({ userId: USER }), "signOut"],
];

describe("createAccountActions", () => {
  it.each(ACTIONS)("%s turns a returned error and a thrown error into a key", async (_name, run, method) => {
    const error = { name: "AuthApiError", status: 429, code: "over_request_rate_limit" };
    const { auth, actions } = setup();
    auth[method].mockResolvedValueOnce({ data: null, error });
    await expect(run(actions)).resolves.toEqual({ ok: false, error: "rateLimited" });
    auth[method].mockRejectedValueOnce(new Error("broken"));
    await expect(run(actions)).resolves.toEqual({ ok: false, error: "unexpected" });
  });

  it.each(ACTIONS)("%s calls nothing for the session of another person, or without one", async (_name, run) => {
    for (const user of ["user-2", null]) {
      const { auth, actions } = setup({ user });
      await expect(run(actions)).resolves.toEqual({ ok: false, error: "sessionMissing" });
      expect(auth.getUserIdentities).not.toHaveBeenCalled();
      expect(auth.linkIdentity).not.toHaveBeenCalled();
      expect(auth.unlinkIdentity).not.toHaveBeenCalled();
      expect(auth.refreshSession).not.toHaveBeenCalled();
      expect(auth.signOut).not.toHaveBeenCalled();
    }
  });

  it.each(ACTIONS)("%s reports a session that cannot be read", async (_name, run) => {
    const { auth, actions } = setup();
    auth.getSession.mockResolvedValue({ data: { session: null }, error: { name: "AuthRetryableFetchError", status: 0 } });
    await expect(run(actions)).resolves.toEqual({ ok: false, error: "network" });
  });

  it.each(ACTIONS)("%s does not throw when there is no client", async (_name, run) => {
    const actions = createAccountActions(() => {
      throw new Error("Missing Supabase settings");
    }, CONFIG);
    await expect(run(actions)).resolves.toEqual({ ok: false, error: "unexpected" });
  });
});

describe("listSignInMethods", () => {
  it("reads the id, the provider and the address", async () => {
    const { auth, actions } = setup({ identities: [GOOGLE, GITHUB, EMAIL] });
    await expect(actions.listSignInMethods({ userId: USER })).resolves.toEqual({
      ok: true,
      value: [
        { identityId: "g-1", provider: "google", email: "a@example.com" },
        { identityId: "h-1", provider: "github", email: null },
        { identityId: "e-1", provider: "email", email: null },
      ],
    });
    expect(auth.getUserIdentities).toHaveBeenCalledExactlyOnceWith();
  });
});

describe("connectProvider", () => {
  it.each([
    [NEXT, NEXT],
    ["https://www.example.com/en", "https://www.example.com/en"],
    ["https://evil.example/", "/en"],
  ])("comes back through the callback page: %s becomes %s", async (next, kept) => {
    const { auth, actions } = setup();
    await expect(actions.connectProvider({ userId: USER, provider: "github", next })).resolves.toEqual(DONE);
    expect(auth.linkIdentity).toHaveBeenCalledExactlyOnceWith({
      provider: "github",
      options: { redirectTo: `https://workflows.example.com/en/auth/callback?next=${encodeURIComponent(kept)}` },
    });
  });

  it("says when linking is off", async () => {
    const { auth, actions } = setup();
    auth.linkIdentity.mockResolvedValue({ data: {}, error: { status: 404, code: "manual_linking_disabled" } });
    const result = await actions.connectProvider({ userId: USER, provider: "github", next: NEXT });
    expect(result).toEqual({ ok: false, error: "linkingOff" });
  });
});

describe("on a site that offers only Google", () => {
  const config = { providers: ["google"] } satisfies Partial<AuthSiteConfig>;

  it("connects no other provider, and reads no session for it", async () => {
    const { auth, actions } = setup({ config });
    const result = await actions.connectProvider({ userId: USER, provider: "github", next: NEXT });
    expect(result).toEqual({ ok: false, error: "methodNotOffered" });
    expect(auth.getSession).not.toHaveBeenCalled();
    expect(auth.linkIdentity).not.toHaveBeenCalled();
  });

  it("still connects Google, lists the methods and signs out other devices", async () => {
    const { actions } = setup({ config });
    await expect(actions.connectProvider({ userId: USER, provider: "google", next: NEXT })).resolves.toEqual(DONE);
    await expect(actions.listSignInMethods({ userId: USER })).resolves.toMatchObject({ ok: true, value: [{}, {}] });
    await expect(actions.signOutOtherDevices({ userId: USER })).resolves.toEqual(DONE);
  });
});

it("signOutOtherDevices ends the other sessions only", async () => {
  const { auth, actions } = setup();
  await expect(actions.signOutOtherDevices({ userId: USER })).resolves.toEqual(DONE);
  expect(auth.signOut).toHaveBeenCalledExactlyOnceWith({ scope: "others" });
});

/** Like Web Locks: one at a time, in order. */
function fakeLocks(): { request: ReturnType<typeof vi.fn> } {
  let last: Promise<unknown> = Promise.resolve();
  return {
    request: vi.fn((_name: string, _options: object, run: () => Promise<unknown>) => {
      const result = last.then(run);
      last = result.catch(() => undefined);
      return result;
    }),
  };
}

describe("disconnectProvider in two tabs at once", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps the last method", async () => {
    vi.stubGlobal("navigator", { locks: fakeLocks() });
    const stored = [GOOGLE, GITHUB];
    const tabs = [setup(), setup()];
    for (const { auth } of tabs) {
      auth.getUserIdentities.mockImplementation(async () => ({ data: { identities: [...stored] }, error: null }));
      auth.unlinkIdentity.mockImplementation(async (identity) => {
        stored.splice(stored.indexOf(identity as typeof GOOGLE), 1);
        return { data: {}, error: null };
      });
    }
    const results = await Promise.all(
      tabs.map(({ actions }, index) => actions.disconnectProvider({ userId: USER, identityId: ["g-1", "h-1"][index] ?? "" })),
    );
    expect(results).toEqual([DONE, { ok: false, error: "lastSignInMethod" }]);
    expect(stored).toEqual([GITHUB]);
  });

  it("checks the person again after the wait", async () => {
    const { auth, actions } = setup();
    const request = async (_name: string, _options: object, run: () => Promise<unknown>): Promise<unknown> => {
      auth.getSession.mockResolvedValue({ data: { session: { user: { id: "user-2" } } }, error: null });
      return run();
    };
    vi.stubGlobal("navigator", { locks: { request } });
    const result = await actions.disconnectProvider({ userId: USER, identityId: "g-1" });
    expect(result).toEqual({ ok: false, error: "sessionMissing" });
    expect(auth.unlinkIdentity).not.toHaveBeenCalled();
  });

  it("changes nothing when the other tab takes too long", async () => {
    vi.stubGlobal("navigator", { locks: { request: () => Promise.reject(new DOMException("timed out", "TimeoutError")) } });
    const { auth, actions } = setup();
    const result = await actions.disconnectProvider({ userId: USER, identityId: "g-1" });
    expect(result).toEqual({ ok: false, error: "unexpected" });
    expect(auth.unlinkIdentity).not.toHaveBeenCalled();
  });
});

describe("disconnectProvider", () => {
  const disconnect = (actions: AccountActions, identityId = "g-1"): Promise<unknown> =>
    actions.disconnectProvider({ userId: USER, identityId });

  it("disconnects, then refreshes the session", async () => {
    const { auth, actions } = setup();
    await expect(disconnect(actions)).resolves.toEqual(DONE);
    expect(auth.unlinkIdentity).toHaveBeenCalledExactlyOnceWith(GOOGLE);
    expect(auth.refreshSession).toHaveBeenCalledExactlyOnceWith();
    expect(auth.refreshSession.mock.invocationCallOrder[0]).toBeGreaterThan(
      auth.unlinkIdentity.mock.invocationCallOrder[0] ?? Infinity,
    );
  });

  it("succeeds when the refresh fails", async () => {
    const { auth, actions } = setup();
    auth.refreshSession.mockResolvedValueOnce({ data: {}, error: { name: "AuthRetryableFetchError", status: 0 } });
    await expect(disconnect(actions)).resolves.toEqual(DONE);
    auth.refreshSession.mockRejectedValueOnce(new Error("broken"));
    await expect(disconnect(actions)).resolves.toEqual(DONE);
  });

  it.each([
    { name: "the only method", options: { identities: [GOOGLE] } },
    { name: "the only one with a code", options: { identities: [GOOGLE], email: "a@example.com" } },
    { name: "the last usable one", options: { identities: [GOOGLE, EMAIL], email: "a@example.com", config: { emailSignIn: false } } },
    { name: "the last usable one of an account without an address", options: { identities: [GOOGLE, EMAIL] } },
    { name: "the last usable one of an unconfirmed address", options: { identities: [GOOGLE, EMAIL], email: "a@example.com", confirmed: false } },
  ])("refuses $name without a request to change it", async ({ options }) => {
    const { auth, actions } = setup(options);
    await expect(disconnect(actions)).resolves.toEqual({ ok: false, error: "lastSignInMethod" });
    expect(auth.unlinkIdentity).not.toHaveBeenCalled();
    expect(auth.refreshSession).not.toHaveBeenCalled();
  });

  it("disconnects a provider next to an old email identity when codes go to the address of the account", async () => {
    const { auth, actions } = setup({ identities: [GOOGLE, EMAIL], email: "a@example.com" });
    await expect(disconnect(actions)).resolves.toEqual(DONE);
    expect(auth.unlinkIdentity).toHaveBeenCalledExactlyOnceWith(GOOGLE);
  });

  it("succeeds when another tab has disconnected it already", async () => {
    const { auth, actions } = setup({ identities: [GITHUB] });
    await expect(disconnect(actions)).resolves.toEqual(DONE);
    expect(auth.unlinkIdentity).not.toHaveBeenCalled();
  });

  it("changes nothing when the list cannot be read", async () => {
    const { auth, actions } = setup();
    auth.getUserIdentities.mockResolvedValue({ data: null, error: { name: "AuthRetryableFetchError", status: 0 } });
    await expect(disconnect(actions)).resolves.toEqual({ ok: false, error: "network" });
    expect(auth.unlinkIdentity).not.toHaveBeenCalled();
  });

  it.each([
    ["single_identity_not_deletable", "lastSignInMethod"],
    ["email_conflict_identity_not_deletable", "emailInUse"],
  ])("explains the answer %s and keeps the session as it is", async (code, shown) => {
    const { auth, actions } = setup();
    auth.unlinkIdentity.mockResolvedValue({ data: null, error: { status: 422, code } });
    await expect(disconnect(actions)).resolves.toEqual({ ok: false, error: shown });
    expect(auth.refreshSession).not.toHaveBeenCalled();
  });
});
