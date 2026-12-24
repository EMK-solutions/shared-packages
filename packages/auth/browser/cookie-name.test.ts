// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import type { AuthBrowserClient } from "./create-auth-browser-client";

const URL_OF_BOTH = "http://127.0.0.1:54321";
const PERSON = "11111111-1111-4111-8111-111111111111";
const EXPIRED = 1_000;

/** What auth-js stores. It is expired, so a sign-out without network cannot refresh it. */
function storeSession(cookieName: string, userId: string): void {
  const session = { access_token: "a.b.c", refresh_token: "r", token_type: "bearer", expires_at: EXPIRED, expires_in: 1, user: { id: userId } };
  document.cookie = `${cookieName}=base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}; path=/`;
}

const cookieNames = (): string[] =>
  document.cookie
    .split("; ")
    .map((cookie) => cookie.split("=")[0] ?? "")
    .filter(Boolean)
    .sort();

/** A new page: the client is one per page. */
async function clientOf(cookieName: string | undefined): Promise<AuthBrowserClient> {
  vi.resetModules();
  const { createAuthBrowserClient } = await import("./create-auth-browser-client");
  return createAuthBrowserClient({ url: URL_OF_BOTH, publishableKey: "public-key", cookieName });
}

afterEach(() => {
  for (const name of cookieNames()) {
    document.cookie = `${name}=; path=/; max-age=0`;
  }
  vi.unstubAllGlobals();
});

describe("cookieName", () => {
  it.each([
    ["site", "sb-127-auth-token"],
    ["site", "site-admin"],
    ["site", "site.admin"],
    ["site", "site-flows"],
    ["sb-127-auth-token", "sb-127-auth-token-admin"],
  ])("removes the session of %s and leaves the one of %s", async (own, other) => {
    storeSession(own, PERSON);
    storeSession(other, "person-of-the-other-site");
    for (const ending of ["-code-verifier", "-flows-code-verifier", "-flow-0123456789abcdef-code-verifier", ".0", ".1"]) {
      document.cookie = `${own}${ending}=x; path=/`;
    }
    const client = await clientOf(own);

    await expect(client.readStoredUserId()).resolves.toBe(PERSON);
    await client.removeSessionOf(PERSON);
    expect(cookieNames()).toEqual([other]);
  });

  it("is the name that auth-js uses, and a sign-out without network leaves the other site alone", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("no network")));
    storeSession("site", PERSON);
    storeSession("site-admin", "person-of-the-other-site");
    const { signOut } = await import("../actions/sign-out");
    await signOut(await clientOf("site"));
    expect(cookieNames()).toEqual(["site-admin"]);
  }, 20_000);

  it("is the name of the project when it is empty", async () => {
    storeSession("sb-127-auth-token", PERSON);
    await expect((await clientOf("")).readStoredUserId()).resolves.toBe(PERSON);
  });
});
