import { createBrowserClient, createServerClient } from "@supabase/ssr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuthBrowserClient } from "../browser/create-auth-browser-client";
import { createAuthServerClient } from "./create-auth-server-client";

vi.mock("@supabase/ssr", () => ({ createBrowserClient: vi.fn(() => ({})), createServerClient: vi.fn(() => ({})) }));

const SETTINGS = { url: "https://project.example.com", publishableKey: "public-key" };
const COOKIES = { getAll: () => [], setAll: () => undefined };

beforeEach(() => {
  vi.mocked(createBrowserClient).mockClear();
  vi.mocked(createServerClient).mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createAuthServerClient", () => {
  it.each([
    { protocol: "https:", cookieDomain: ".example.com" },
    { protocol: "https:", cookieDomain: undefined, cookieName: "other-site" },
    { protocol: "http:", cookieDomain: undefined },
  ])("uses the cookie options of the browser client: %j", ({ protocol, cookieDomain, cookieName }) => {
    vi.stubGlobal("window", { location: { protocol } });
    createAuthBrowserClient({ ...SETTINGS, cookieDomain, cookieName });
    createAuthServerClient({ ...SETTINGS, cookieDomain, cookieName, secure: protocol === "https:", cookies: COOKIES });

    const browserOptions = vi.mocked(createBrowserClient).mock.calls[0][2]?.cookieOptions;
    expect(browserOptions).toBeDefined();
    expect(browserOptions?.name).toBe(cookieName);
    expect(vi.mocked(createServerClient).mock.calls[0][2].cookieOptions).toStrictEqual(browserOptions);
  });

  it("passes the settings and the cookie methods on", () => {
    createAuthServerClient({ ...SETTINGS, secure: true, cookies: COOKIES });
    const [url, key, options] = vi.mocked(createServerClient).mock.calls[0];
    expect([url, key]).toEqual([SETTINGS.url, SETTINGS.publishableKey]);
    expect(options.cookies).toBe(COOKIES);
  });
});
