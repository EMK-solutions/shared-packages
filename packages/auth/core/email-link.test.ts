import { describe, expect, it } from "vitest";
import { parseEmailLinkType, readEmailLink } from "./email-link";
import type { EmailLink } from "./email-link";

function read(query: string): EmailLink {
  return readEmailLink(new URLSearchParams(query));
}

describe("readEmailLink", () => {
  it.each(["signup", "email", "recovery", "invite", "magiclink", "email_change"])("reads a %s token", (type) => {
    expect(read(`token_hash=abc&type=${type}`)).toEqual({ kind: "token", tokenHash: "abc", type });
  });

  it("reads a code, and a link without anything", () => {
    expect(read("next=%2Fen&code=xyz")).toEqual({ kind: "code", code: "xyz" });
    expect(read("next=%2Fen")).toEqual({ kind: "none" });
  });

  it("prefers a token to a code", () => {
    expect(read("code=xyz&token_hash=abc&type=email")).toMatchObject({ kind: "token" });
  });

  it("prefers error_code to error", () => {
    expect(read("error=access_denied&error_code=otp_expired")).toEqual({ kind: "failed", reason: "linkExpired" });
    expect(read("error=access_denied")).toEqual({ kind: "failed", reason: "signInCancelled" });
    expect(read("error=server_error")).toEqual({ kind: "failed", reason: "unexpected" });
  });

  it("prefers an error to a code and to a token", () => {
    expect(read("code=xyz&error_code=otp_expired")).toEqual({ kind: "failed", reason: "linkExpired" });
    expect(read("token_hash=abc&type=email&error_code=otp_expired")).toEqual({ kind: "failed", reason: "linkExpired" });
  });

  it.each(["token_hash=abc", "token_hash=abc&type=", "token_hash=abc&type=sms", "token_hash=abc&type=toString&code=xyz"])(
    "fails a token without a known type: %s",
    (query) => {
      expect(read(query)).toEqual({ kind: "failed", reason: "linkExpired" });
    },
  );

  it("treats empty values as missing", () => {
    expect(read("error=&error_code=&token_hash=&type=&code=")).toEqual({ kind: "none" });
    expect(read("error_code=&error=access_denied")).toEqual({ kind: "failed", reason: "signInCancelled" });
    expect(read("token_hash=&type=email&code=xyz")).toEqual({ kind: "code", code: "xyz" });
  });
});

describe("parseEmailLinkType", () => {
  it("accepts only a known type", () => {
    expect(parseEmailLinkType("recovery")).toBe("recovery");
    expect(["toString", "Recovery", "", null].map(parseEmailLinkType)).toEqual([null, null, null, null]);
  });
});
