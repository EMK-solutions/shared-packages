import { createBrowserClient } from "@supabase/ssr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuthBrowserClient } from "./create-auth-browser-client";

vi.mock("@supabase/ssr", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@supabase/ssr")>()),
  createBrowserClient: vi.fn(() => ({})),
}));

const SETTINGS = { url: "https://project.example.com", publishableKey: "public-key" };

function passedOptions(): NonNullable<Parameters<typeof createBrowserClient>[2]> {
  return vi.mocked(createBrowserClient).mock.calls[0][2]!;
}

function openPage(protocol: string): void {
  vi.stubGlobal("window", { location: { protocol } });
}

beforeEach(() => {
  vi.mocked(createBrowserClient).mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createAuthBrowserClient", () => {
  it("sets a lax, secure cookie on HTTPS", () => {
    openPage("https:");
    createAuthBrowserClient({ ...SETTINGS, cookieDomain: ".example.com" });
    expect(passedOptions().cookieOptions).toEqual({ path: "/", sameSite: "lax", secure: true, domain: ".example.com" });
  });

  it("sets a lax cookie that is not secure on HTTP, and leaves the domain out", () => {
    openPage("http:");
    createAuthBrowserClient(SETTINGS);
    expect(passedOptions().cookieOptions).toEqual({ path: "/", sameSite: "lax", secure: false });
    expect(passedOptions().cookieOptions).not.toHaveProperty("domain");
  });

  it("is not secure outside a browser", () => {
    createAuthBrowserClient(SETTINGS);
    expect(passedOptions().cookieOptions).toMatchObject({ secure: false });
  });

  it("is a singleton that never reads a session from the URL", () => {
    openPage("https:");
    createAuthBrowserClient(SETTINGS);
    expect(createBrowserClient).toHaveBeenCalledWith(SETTINGS.url, SETTINGS.publishableKey, expect.anything());
    expect(passedOptions()).toMatchObject({
      isSingleton: true,
      auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    });
  });

  it.each([{ url: "" }, { publishableKey: "" }])("throws a clear error for %j", (missing) => {
    expect(() => createAuthBrowserClient({ ...SETTINGS, ...missing })).toThrow(/project URL and the publishable key/);
    expect(createBrowserClient).not.toHaveBeenCalled();
  });
});
