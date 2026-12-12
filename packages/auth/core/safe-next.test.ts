import { describe, expect, it } from "vitest";
import { isAbsoluteUrl, resolveSafeNext } from "./safe-next";

const ALLOWED = ["https://workflows.evgeny-mikheev.ch"];

describe("resolveSafeNext", () => {
  it("keeps same-site paths", () => {
    expect(resolveSafeNext("/en/media", ALLOWED)).toBe("/en/media");
  });

  it("allows absolute URLs on allowed origins only", () => {
    expect(resolveSafeNext("https://workflows.evgeny-mikheev.ch/fr/jobs?view=split", ALLOWED)).toBe(
      "https://workflows.evgeny-mikheev.ch/fr/jobs?view=split",
    );
    expect(resolveSafeNext("https://evil.example/fr/jobs", ALLOWED)).toBeNull();
    expect(resolveSafeNext("https://workflows.evgeny-mikheev.ch.evil.example/", ALLOWED)).toBeNull();
  });

  it("rejects absolute URLs that carry a user name or password", () => {
    expect(resolveSafeNext("https://user@workflows.evgeny-mikheev.ch/fr/jobs", ALLOWED)).toBeNull();
    expect(resolveSafeNext("https://user:pass@workflows.evgeny-mikheev.ch/", ALLOWED)).toBeNull();
    expect(resolveSafeNext("https://:pass@workflows.evgeny-mikheev.ch/", ALLOWED)).toBeNull();
  });

  it("rejects protocol-relative and malformed targets", () => {
    expect(resolveSafeNext("//evil.example", ALLOWED)).toBeNull();
    expect(resolveSafeNext("/\\evil.example", ALLOWED)).toBeNull();
    expect(resolveSafeNext("javascript:alert(1)", ALLOWED)).toBeNull();
    expect(resolveSafeNext(null, ALLOWED)).toBeNull();
  });
});

describe("resolveSafeNext hidden characters and normalisation", () => {
  it.each([
    ["tab", "/\t/evil.example"],
    ["newline", "/\n/evil.example"],
    ["carriage return", "/\r/evil.example"],
    ["tab then backslash", "/\t\\evil.example"],
    ["backslash", "/\\evil.example"],
    ["dot segment", "/.//evil.example"],
    ["parent segment", "/en/..//evil.example"],
    ["javascript", "javascript:alert(1)"],
    ["blob", "blob:https://workflows.evgeny-mikheev.ch/uuid"],
    ["unparsable", "http://"],
  ])("rejects %s", (_name, value) => {
    expect(resolveSafeNext(value, ALLOWED)).toBeNull();
  });

  it("keeps normal paths with query and hash", () => {
    expect(resolveSafeNext("/en/media?page=2&q=a#top", ALLOWED)).toBe("/en/media?page=2&q=a#top");
    expect(resolveSafeNext("/", ALLOWED)).toBe("/");
  });

  it("keeps an allowed origin", () => {
    expect(resolveSafeNext("https://workflows.evgeny-mikheev.ch/jobs?a=1#x", ALLOWED)).toBe(
      "https://workflows.evgeny-mikheev.ch/jobs?a=1#x",
    );
  });
});

describe("resolveSafeNext and the pages that are no return address", () => {
  const SITE = ALLOWED[0];

  it.each([
    "/api/gmail/oauth/start",
    "/api",
    "/API/x",
    "/en/api/x",
    "/auth/callback?code=c",
    "/en/auth/login",
    "/fr/auth",
    "/FR/Auth/update-password",
    "/fr-CH/auth/login",
    "/en//auth/login",
    "/en/x/../auth/login",
    "/en/x/%2e%2e/auth/login",
    "/en/%61uth/login",
    "/%61pi/x",
    "/en/%2561uth/login",
    "/en%2Fauth%2Flogin",
    "/en%5Cauth%5Clogin",
    "/en/x%2F..%2Fauth/login",
    "/en/a\tuth/login",
    "/en/%zz",
  ])("refuses %j, as a path and as an address", (path) => {
    expect(resolveSafeNext(path, ALLOWED)).toBeNull();
    expect(resolveSafeNext(`${SITE}${path}`, ALLOWED)).toBeNull();
  });

  it.each(["/en/authors", "/en/jobs/api", "/apis", "/en/media/auth", "/en/jobs?next=/api/x", "/en/caf%C3%A9%20x"])(
    "keeps %s",
    (path) => {
      expect(resolveSafeNext(path, ALLOWED)).toBe(path);
      expect(resolveSafeNext(`${SITE}${path}`, ALLOWED)).toBe(`${SITE}${path}`);
    },
  );
});

describe("isAbsoluteUrl", () => {
  it("detects http(s) URLs", () => {
    expect(isAbsoluteUrl("https://a.b/c")).toBe(true);
    expect(isAbsoluteUrl("/c")).toBe(false);
  });
});
