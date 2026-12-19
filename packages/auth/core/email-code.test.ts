import { describe, expect, it } from "vitest";
import { EMAIL_CODE_DIGITS, EMAIL_CODE_VALID_MINUTES, normalizeEmailCode } from "./email-code";

describe("normalizeEmailCode", () => {
  it.each(["123456", "12345678", "1234567890"])("keeps the code %s", (code) => {
    expect(normalizeEmailCode(code)).toBe(code);
  });

  it.each(["12345", "12345678901"])("refuses %s, which has the wrong length", (code) => {
    expect(normalizeEmailCode(code)).toBeNull();
  });

  it.each([
    ["1234 5678", "12345678"],
    ["1234-5678", "12345678"],
    [" 12345678", "12345678"],
    ["12 34\t56 78 ", "12345678"],
  ])("removes spaces and hyphens from %j", (input, code) => {
    expect(normalizeEmailCode(input)).toBe(code);
  });

  it.each(["1234567a", "abcdefgh", "１２３４５６７８", "", "   "])("refuses %j", (input) => {
    expect(normalizeEmailCode(input)).toBeNull();
  });

  it("names the lengths Supabase allows and the expiry of the dashboard", () => {
    expect(EMAIL_CODE_DIGITS).toEqual({ min: 6, max: 10 });
    expect(EMAIL_CODE_VALID_MINUTES).toBe(10);
  });
});
