import { describe, expect, it } from "vitest";
import { afterEmailLink, callbackUrl, emailLinkUrl, errorPath, logInPath, returnAddress, withNext } from "./auth-urls";
import type { AuthSiteConfig } from "./auth-site-config";

const SPA = "https://workflows.example.com";
const CONFIG: AuthSiteConfig = {
  siteUrl: "https://www.example.com",
  allowedReturnOrigins: [SPA],
  providers: ["google", "github"],
  emailSignIn: true,
  signUpEnabled: false,
  landingUrl: `${SPA}/en`,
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

describe("returnAddress", () => {
  it("keeps a valid path and a valid absolute address", () => {
    expect(returnAddress("/en/media", CONFIG)).toBe("/en/media");
    expect(returnAddress(`${SPA}/en/jobs`, CONFIG)).toBe(`${SPA}/en/jobs`);
  });

  it.each([
    ["missing", null],
    ["empty", ""],
    ["foreign", "https://evil.example/"],
    ["tab-hidden host", "/\t/evil.example"],
  ])("falls back to the landing page for a %s address", (_name, next) => {
    expect(returnAddress(next, CONFIG)).toBe(CONFIG.landingUrl);
  });
});

describe("withNext", () => {
  it("leaves the path alone without an address", () => {
    expect(withNext("/en/auth/login", null)).toBe("/en/auth/login");
  });

  it("keeps the query of the address", () => {
    const next = `${SPA}/en/jobs?view=split&q=a b#top`;
    const url = new URL(withNext("/en/auth/login", next), CONFIG.siteUrl);
    expect([...url.searchParams.keys()]).toEqual(["next"]);
    expect(url.searchParams.get("next")).toBe(next);
    expect(url.hash).toBe("");
  });
});

describe("callbackUrl", () => {
  it("carries the checked address", () => {
    const url = new URL(callbackUrl("/en/media?page=2&q=a", CONFIG));
    expect(`${url.origin}${url.pathname}`).toBe("https://www.example.com/auth/callback");
    expect(url.searchParams.get("next")).toBe("/en/media?page=2&q=a");
  });

  it("never carries a foreign address", () => {
    const url = new URL(callbackUrl("https://evil.example/", CONFIG));
    expect(url.searchParams.get("next")).toBe(CONFIG.landingUrl);
  });
});

describe("emailLinkUrl", () => {
  it.each(["/en/auth/update-password", `${SPA}/en?a=1&b=2`, ""])("always has a query: %j", (next) => {
    const url = new URL(`${emailLinkUrl(next, CONFIG)}&token_hash=abc`);
    expect(`${url.origin}${url.pathname}`).toBe("https://www.example.com/en/auth/confirm");
    expect(url.searchParams.get("next")).toBe(next);
    expect(url.searchParams.get("token_hash")).toBe("abc");
  });
});

describe("errorPath", () => {
  it("names the reason", () => {
    expect(errorPath("linkExpired", CONFIG)).toBe("/en/auth/error?reason=linkExpired");
  });

  it("adds the type of the email link when it is known", () => {
    expect(errorPath("linkExpired", CONFIG, { linkType: "recovery" })).toBe("/en/auth/error?reason=linkExpired&type=recovery");
  });
});

describe("the return address on the way to log-in", () => {
  const next = `${SPA}/en/jobs?view=split&q=a`;

  it("goes through the error page", () => {
    const url = new URL(errorPath("linkExpired", CONFIG, { next }), CONFIG.siteUrl);
    expect(url.searchParams.get("next")).toBe(next);
    expect(logInPath(next, CONFIG)).toBe(`/en/auth/login?next=${encodeURIComponent(next)}`);
  });

  it.each([null, "https://evil.example/", "/\t/evil.example", "/en/auth/update-password", "/api/x"])("drops %j", (bad) => {
    expect(errorPath("linkExpired", CONFIG, { next: bad })).toBe("/en/auth/error?reason=linkExpired");
    expect(logInPath(bad, CONFIG)).toBe("/en/auth/login");
  });
});

describe("afterEmailLink", () => {
  it.each(["recovery", "invite"] as const)("sends %s to the new-password page", (type) => {
    expect(afterEmailLink(type, "/en/media", CONFIG)).toBe(CONFIG.paths.updatePassword);
  });

  it.each(["signup", "email", "magiclink", "email_change"] as const)("sends %s to the return address", (type) => {
    expect(afterEmailLink(type, "/en/media", CONFIG)).toBe("/en/media");
    expect(afterEmailLink(type, "https://evil.example/", CONFIG)).toBe(CONFIG.landingUrl);
  });
});
