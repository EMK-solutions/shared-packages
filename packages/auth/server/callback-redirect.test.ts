import { describe, expect, it, vi } from "vitest";
import { callbackRedirect } from "./callback-redirect";
import type { AuthSiteConfig } from "../core/auth-site-config";

const CONFIG: AuthSiteConfig = {
  siteUrl: "https://site.example",
  allowedReturnOrigins: ["https://app.example"],
  providers: ["google"],
  emailSignIn: true,
  signUpEnabled: true,
  landingUrl: "/start",
  paths: {
    login: "/auth/login",
    updatePassword: "/auth/update-password",
    confirm: "/auth/confirm",
    callback: "/auth/callback",
    error: "/auth/error",
  },
};

function redirectFor(query: string, error: { status?: number; code?: string } | null = null) {
  const exchangeCode = vi.fn().mockResolvedValue({ error });
  const onFailure = vi.fn();
  const target = callbackRedirect({ query: new URLSearchParams(query), config: CONFIG, exchangeCode, onFailure });
  return { target, exchangeCode, onFailure };
}

describe("callbackRedirect", () => {
  it.each([
    ["a path", "/create?id=1", "https://site.example/create?id=1"],
    ["an allowed site", "https://app.example/en", "https://app.example/en"],
    ["a foreign site", "https://evil.example/", "https://site.example/start"],
    ["a foreign host without a scheme", "//evil.example/", "https://site.example/start"],
    ["an API route", "/api/delete", "https://site.example/start"],
  ])("exchanges the code once and goes to %s", async (_name, next, expected) => {
    const { target, exchangeCode, onFailure } = redirectFor(`code=one-time&next=${encodeURIComponent(next)}`);
    await expect(target).resolves.toBe(expected);
    expect(exchangeCode).toHaveBeenCalledExactlyOnceWith("one-time");
    expect(onFailure).not.toHaveBeenCalled();
  });

  it("goes to the landing page without a return address", async () => {
    await expect(redirectFor("code=one-time").target).resolves.toBe("https://site.example/start");
  });

  it("reports a failed exchange without the code, and keeps the return address for the next try", async () => {
    const error = { status: 400, code: "bad_code_verifier", message: "one-time" };
    const { target, onFailure } = redirectFor("code=one-time&next=/create", error);
    await expect(target).resolves.toBe("https://site.example/auth/error?reason=linkOtherBrowser&next=%2Fcreate");
    expect(onFailure).toHaveBeenCalledExactlyOnceWith({ status: 400, code: "bad_code_verifier", name: undefined });
  });

  it("does not throw when the exchange does, and names the error for the log", async () => {
    const onFailure = vi.fn();
    const target = callbackRedirect({
      query: new URLSearchParams("code=one-time"),
      config: CONFIG,
      exchangeCode: () => Promise.reject(new TypeError("no network for one-time")),
      onFailure,
    });
    await expect(target).resolves.toBe("https://site.example/auth/error?reason=unexpected");
    expect(onFailure).toHaveBeenCalledExactlyOnceWith({ status: undefined, code: undefined, name: "TypeError" });
  });

  it.each([
    ["error=access_denied", "signInCancelled"],
    ["error=server_error&error_code=signup_disabled&code=one-time", "signUpClosed"],
    ["token_hash=hash&type=email", "unexpected"],
    ["", "unexpected"],
  ])("exchanges nothing for %j", async (query, reason) => {
    const { target, exchangeCode } = redirectFor(query);
    await expect(target).resolves.toBe(`https://site.example/auth/error?reason=${reason}`);
    expect(exchangeCode).not.toHaveBeenCalled();
  });
});
