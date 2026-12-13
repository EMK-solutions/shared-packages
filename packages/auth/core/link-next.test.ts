import { describe, expect, it } from "vitest";
import { linkReturnAddress, linkTypeOfNext } from "./link-next";
import type { AuthSiteConfig } from "./auth-site-config";

const PATHS = ["/en/auth/update-password", "/fr/auth/update-password"];
const CONFIG: AuthSiteConfig = {
  siteUrl: "https://site.example",
  allowedReturnOrigins: [],
  providers: [],
  emailSignIn: true,
  signUpEnabled: false,
  landingUrl: "/landing",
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

describe("linkTypeOfNext", () => {
  it.each(PATHS)("knows the password link by its next %s", (next) => {
    expect(linkTypeOfNext(next, PATHS)).toBe("recovery");
  });

  it.each([
    null,
    "",
    "/en/media",
    "/de/auth/update-password",
    "/en/auth/update-password/x",
    "https://evil.example.com/en/auth/update-password",
  ])("gives no type for the next %j", (next) => {
    expect(linkTypeOfNext(next, PATHS)).toBeUndefined();
  });
});

describe("linkReturnAddress", () => {
  it.each([
    ["/en/auth/update-password", "/en/auth/update-password"],
    ["/fr/auth/update-password", "/fr/auth/update-password"],
    ["/en/media", "/en/media"],
    ["/en/auth/update-password?x=1", "/landing"],
    ["/en/%61uth/update-password", "/landing"],
    ["/en/auth/login", "/landing"],
    ["/api/gmail/oauth/start", "/landing"],
    ["https://evil.example.com/en/auth/update-password", "/landing"],
    [null, "/landing"],
  ])("turns %j into %s", (next, target) => {
    expect(linkReturnAddress(next, CONFIG, PATHS)).toBe(target);
  });
});
