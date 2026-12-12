import { describe, expect, it } from "vitest";
import { authCookieOptions } from "./cookie-options";

describe("authCookieOptions", () => {
  it("leaves the domain key out when there is no domain", () => {
    expect(Object.keys(authCookieOptions({ secure: false })).sort()).toEqual(["path", "sameSite", "secure"]);
    expect(authCookieOptions({ domain: undefined, secure: false })).not.toHaveProperty("domain");
  });

  it("uses one setting for every app, and never httpOnly", () => {
    const options = authCookieOptions({ domain: ".example.com", secure: true });
    expect(options).toEqual({ path: "/", sameSite: "lax", secure: true, domain: ".example.com" });
    expect(options).not.toHaveProperty("httpOnly");
  });
});
