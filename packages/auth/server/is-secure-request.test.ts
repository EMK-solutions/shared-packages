import { describe, expect, it } from "vitest";
import { isSecureRequest } from "./is-secure-request";

describe("isSecureRequest", () => {
  it.each([
    ["https", true],
    ["http", false],
    ["https,http", true],
    ["http, https", false],
  ])("reads the first value of the header: %s", (value, secure) => {
    const headers = new Headers({ "x-forwarded-proto": value });
    expect(isSecureRequest(headers)).toBe(secure);
    // The proxy knows what the browser used; the protocol of the inner request does not count.
    expect(isSecureRequest(headers, secure ? "http:" : "https:")).toBe(secure);
  });

  it("falls back to the protocol without the header", () => {
    expect(isSecureRequest(new Headers(), "https:")).toBe(true);
    expect(isSecureRequest(new Headers(), "http:")).toBe(false);
    expect(isSecureRequest(new Headers())).toBe(false);
  });
});
