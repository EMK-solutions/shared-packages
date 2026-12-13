// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://app.example.com/en"}

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signOut, SIGN_OUT_LIMIT_MS } from "../actions/sign-out";
import { createAuthBrowserClient } from "./create-auth-browser-client";
import { sessionCookieName } from "./session-cookies";
import type { AuthBrowserClient } from "./create-auth-browser-client";

// The real library, but every call makes a new client, like a new tab.
vi.mock("@supabase/ssr", async (importOriginal) => {
  const original = await importOriginal<typeof import("@supabase/ssr")>();
  return {
    ...original,
    createBrowserClient: (url: string, key: string, options: object) =>
      original.createBrowserClient(url, key, { ...options, isSingleton: false }),
  };
});

const PROJECT_URL = "https://project.supabase.example";
const COOKIE = "sb-project-auth-token";
const DOMAIN = ".example.com";
const CHUNKED = "x".repeat(5000);
/** Longer than a refresh that auth-js repeats after a failure. */
const LONG_AFTER_MS = 60_000;

type Answer = () => Promise<Response>;

const json = (body: object): Answer => async () => Response.json(body);
const failing: Answer = () => Promise.reject(new TypeError("Failed to fetch"));
const never: Answer = () => new Promise(() => undefined);
const later = (answer: Answer, afterMs: number): Answer => () =>
  new Promise((resolve) => setTimeout(() => void answer().then(resolve), afterMs));

function session(secondsLeft: number, refreshToken: string, padding = ""): object {
  const encode = (part: object): string => Buffer.from(JSON.stringify(part)).toString("base64url");
  const expiresAt = Math.floor(Date.now() / 1000) + secondsLeft;
  return {
    access_token: `${encode({ alg: "HS256" })}.${encode({ sub: "user-1", exp: expiresAt })}.c2ln`,
    refresh_token: refreshToken,
    token_type: "bearer",
    expires_in: secondsLeft,
    expires_at: expiresAt,
    user: { id: "user-1", aud: "authenticated", email: "person@example.com", user_metadata: { padding } },
  };
}

/** The auth server: one answer for each address. */
const server = { password: never, refresh: never, logout: never, user: never, verify: never };
const calls: string[] = [];

async function fakeFetch(input: RequestInfo | URL): Promise<Response> {
  const { pathname, searchParams } = new URL(String(input));
  const grant = searchParams.get("grant_type");
  const name = grant === "password" ? "password" : grant === "refresh_token" ? "refresh" : pathname.split("/").at(-1);
  calls.push(String(name));
  return server[name as keyof typeof server]();
}

function cookieNames(): string[] {
  return document.cookie.split("; ").filter(Boolean).map((cookie) => cookie.split("=")[0]);
}

const tabs: AuthBrowserClient[] = [];

function openTab(cookieDomain?: string): AuthBrowserClient {
  const tab = createAuthBrowserClient({ url: PROJECT_URL, publishableKey: "public-key", cookieDomain });
  tabs.push(tab);
  return tab;
}

/** Lets the real library write the session cookie. Returns the tab that signed in. */
async function signIn(secondsLeft: number, { domain, padding }: { domain?: string; padding?: string } = {}): Promise<AuthBrowserClient> {
  server.password = json(session(secondsLeft, "old-refresh", padding));
  const tab = openTab(domain);
  const { error } = await tab.auth.signInWithPassword({ email: "person@example.com", password: "a-test-password" });
  expect(error).toBeNull();
  return tab;
}

/** Runs a sign-out and checks that it ends within the limit, without the session, also long after. */
async function expectSignedOut(tab: AuthBrowserClient): Promise<void> {
  let ended = false;
  const result = signOut(tab).finally(() => (ended = true));
  await vi.advanceTimersByTimeAsync(SIGN_OUT_LIMIT_MS);
  expect(ended).toBe(true);
  await result;
  expect(cookieNames()).toEqual([]);
  await vi.advanceTimersByTimeAsync(LONG_AFTER_MS);
  expect(cookieNames()).toEqual([]);
  // What the next page finds.
  await expect(openTab().auth.getSession()).resolves.toMatchObject({ data: { session: null } });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
  vi.stubGlobal("fetch", fakeFetch);
  // auth-js warns about each refresh that fails.
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  Object.assign(server, { refresh: never, logout: never, user: never, verify: never });
  calls.length = 0;
});

afterEach(async () => {
  await Promise.all(tabs.splice(0).map((tab) => tab.auth.dispose()));
  document.cookie.split("; ").forEach((cookie) => {
    const gone = `${cookie.split("=")[0]}=; Path=/; Max-Age=0`;
    document.cookie = gone;
    document.cookie = `${gone}; Domain=${DOMAIN}`;
  });
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** When the token needs a refresh, auth-js keeps the session until this refresh ends. */
const REFRESHES: { refresh: string; answer: Answer }[] = [
  { refresh: "fails", answer: failing },
  { refresh: "never gets an answer", answer: never },
  { refresh: "gets a new session after the limit", answer: later(json(session(3600, "new-refresh")), SIGN_OUT_LIMIT_MS + 1000) },
  { refresh: "is refused after the limit", answer: later(async () => Response.json({ error_code: "refresh_token_not_found" }, { status: 400 }), SIGN_OUT_LIMIT_MS + 1000) },
];
const TOKENS = [
  { token: "an expired token", secondsLeft: -60 },
  { token: "a token that is valid for 60 s more", secondsLeft: 60 },
];
const COOKIES = [
  { cookie: "one cookie", domain: undefined, padding: "", names: [COOKIE] },
  { cookie: "a chunked cookie", domain: undefined, padding: CHUNKED, names: [`${COOKIE}.0`, `${COOKIE}.1`, `${COOKIE}.2`] },
  { cookie: "a cookie with a domain", domain: DOMAIN, padding: "", names: [COOKIE] },
];
const CASES = REFRESHES.flatMap((refresh) =>
  TOKENS.flatMap((token) => COOKIES.map((cookie) => ({ ...refresh, ...token, ...cookie }))),
);

describe("signOut with the real Supabase client", () => {
  it.each(CASES)("ends $token in $cookie when the refresh $refresh", async ({ answer, secondsLeft, domain, padding, names }) => {
    const tab = await signIn(secondsLeft, { domain, padding });
    expect(cookieNames()).toEqual(names);
    server.refresh = answer;
    await expectSignedOut(tab);
    expect(calls).toContain("refresh");
  });

  it("ends a session that the page itself started to refresh when it opened", async () => {
    await signIn(-60);
    server.refresh = later(json(session(3600, "new-refresh")), SIGN_OUT_LIMIT_MS + 1000);
    await expectSignedOut(openTab());
  });

  it("ends a valid session when the logout call gets no answer", async () => {
    await expectSignedOut(await signIn(3600));
    expect(calls).toEqual(["password", "logout"]);
  });

  it("removes the code verifiers of sign-ins that did not finish", async () => {
    const tab = await signIn(-60);
    await tab.auth.signInWithOAuth({ provider: "google", options: { skipBrowserRedirect: true } });
    expect(cookieNames().filter((name) => name.endsWith("-code-verifier"))).toHaveLength(3);
    await expectSignedOut(tab);
  });

  it("keeps the session gone when a late answer to another call writes it back", async () => {
    const tab = await signIn(3600);
    server.user = later(json({ id: "user-1", aud: "authenticated" }), SIGN_OUT_LIMIT_MS + 1000);
    const update = tab.auth.updateUser({ password: "a-new-test-password" });
    await vi.advanceTimersByTimeAsync(1);
    await expectSignedOut(tab);
    await expect(update).resolves.toMatchObject({ error: null });
  });

  it("keeps a session that starts after the sign-out", async () => {
    const tab = await signIn(-60);
    const result = signOut(tab);
    await vi.advanceTimersByTimeAsync(SIGN_OUT_LIMIT_MS);
    await result;
    server.user = json({ id: "user-1", aud: "authenticated" });
    server.password = json(session(3600, "next-refresh"));
    await tab.auth.signInWithPassword({ email: "person@example.com", password: "a-test-password" });
    await tab.auth.updateUser({ password: "a-new-test-password" });
    expect(cookieNames()).toEqual([COOKIE]);
  });

  it.each([
    { event: "a password link", open: (tab: AuthBrowserClient) => tab.auth.verifyOtp({ token_hash: "hash", type: "recovery" }) },
    // The other site stores a session without a message to this tab. This tab then refreshes it.
    {
      event: "a refresh of a session from the other site",
      open: (tab: AuthBrowserClient, oldCookie: string) => {
        document.cookie = `${oldCookie}; Path=/; Secure`;
        return tab.auth.getSession();
      },
    },
  ])("keeps the session of $event after a sign-out in the same page", async ({ open }) => {
    const tab = await signIn(60);
    const oldCookie = document.cookie;
    Object.assign(server, {
      refresh: json(session(3600, "new-refresh")),
      logout: json({}),
      verify: json(session(3600, "link-refresh")),
      user: json({ id: "user-1", aud: "authenticated" }),
    });
    await signOut(tab);
    expect(cookieNames()).toEqual([]);
    await open(tab, oldCookie);
    await expect(tab.auth.updateUser({ password: "a-new-test-password" })).resolves.toMatchObject({ error: null });
    expect(cookieNames()).toEqual([COOKIE]);
  });

  it("keeps what another tab starts while the logout call is slow", async () => {
    const tab = await signIn(3600);
    const other = openTab();
    const result = signOut(tab);
    await vi.advanceTimersByTimeAsync(1);
    expect(cookieNames()).toEqual([]);
    await other.auth.signInWithOAuth({ provider: "google", options: { skipBrowserRedirect: true } });
    const verifiers = cookieNames();
    expect(verifiers).toHaveLength(3);
    server.password = json(session(3600, "next-refresh"));
    await other.auth.signInWithPassword({ email: "person@example.com", password: "a-test-password" });
    await vi.advanceTimersByTimeAsync(SIGN_OUT_LIMIT_MS);
    await expect(result).resolves.toEqual({ ok: false, error: "network" });
    expect(cookieNames()).toEqual(expect.arrayContaining([...verifiers, COOKIE]));
    await expect(other.auth.getSession()).resolves.toMatchObject({ data: { session: { refresh_token: "next-refresh" } } });
  });

  it("removes a cookie from before the shared domain too", async () => {
    const tab = await signIn(-60, { domain: DOMAIN });
    document.cookie = `${COOKIE}.0=old; Path=/; Secure`;
    await expectSignedOut(tab);
  });

  it.each(["others", "global"] as const)("keeps the session of this device with scope %s and no answer", async (scope) => {
    const tab = await signIn(3600);
    const result = signOut(tab, scope);
    await vi.advanceTimersByTimeAsync(SIGN_OUT_LIMIT_MS);
    await expect(result).resolves.toEqual({ ok: false, error: "network" });
    expect(cookieNames()).toEqual([COOKIE]);
  });

  it("tells the other tabs, and a refresh that one of them started does not bring the session back", async () => {
    const tab = await signIn(-60);
    const other = openTab();
    const events: string[] = [];
    other.auth.onAuthStateChange((event) => void events.push(event));
    server.refresh = later(json(session(3600, "new-refresh")), SIGN_OUT_LIMIT_MS + 1000);
    await expectSignedOut(tab);
    vi.useRealTimers();
    await vi.waitFor(() => expect(events).toContain("SIGNED_OUT"));
    await expect(other.auth.getSession()).resolves.toMatchObject({ data: { session: null } });
    expect(cookieNames()).toEqual([]);
  });
});

it.each(COOKIES)("reads the person of an expired session in $cookie while the server is down", async ({ domain, padding }) => {
  await expect(openTab(domain).readStoredUserId()).resolves.toBeNull();
  await signIn(-60, { domain, padding });
  server.refresh = failing;
  await expect(openTab(domain).readStoredUserId()).resolves.toBe("user-1");
});

describe("removeSessionOf", () => {
  it.each(COOKIES)("removes the session of the person in $cookie without a logout call", async ({ domain, padding, names }) => {
    const tab = await signIn(-60, { domain, padding });
    expect(cookieNames()).toEqual(names);
    await tab.removeSessionOf("user-1");
    expect(cookieNames()).toEqual([]);
    expect(calls).not.toContain("logout");
  });

  it.each(COOKIES)("keeps the session of another person in $cookie", async ({ domain, padding, names }) => {
    const tab = await signIn(3600, { domain, padding });
    const before = document.cookie;
    await tab.removeSessionOf("user-2");
    expect(document.cookie).toBe(before);
    expect(cookieNames()).toEqual(names);
  });

  it.each(["", `${COOKIE}=base64-broken`, `${COOKIE}=null`])("changes nothing when the stored text is '%s'", async (cookie) => {
    document.cookie = cookie;
    const before = document.cookie;
    await openTab().removeSessionOf("user-1");
    expect(document.cookie).toBe(before);
  });

  it("tells the other tabs", async () => {
    const tab = await signIn(3600);
    const events: string[] = [];
    openTab().auth.onAuthStateChange((event) => void events.push(event));
    await tab.removeSessionOf("user-1");
    vi.useRealTimers();
    await vi.waitFor(() => expect(events).toContain("SIGNED_OUT"));
  });
});

it("names the cookie like the library", async () => {
  await signIn(3600);
  expect(cookieNames()).toEqual([sessionCookieName(PROJECT_URL)]);
});
