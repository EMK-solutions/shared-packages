import { describe, expect, it } from "vitest";
import { AUTH_ERROR_KEYS } from "../core/auth-error";
import { authMessages, authMessagesFor } from "./index";

/** Each message path with its sorted placeholders, for example "field.passwordHint" and ["{min}"]. */
function placeholders(messages: object): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(messages).flatMap(([group, texts]) =>
      Object.entries(texts as Record<string, string>).map(([key, text]) => [
        `${group}.${key}`,
        (text.match(/\{[^}]*\}/g) ?? []).sort(),
      ]),
    ),
  );
}

describe("auth messages", () => {
  it("has the same keys and placeholders in both languages", () => {
    const english = placeholders(authMessages.en);
    expect(english["field.passwordHint"]).toEqual(["{min}"]);
    expect(placeholders(authMessages.fr)).toEqual(english);
  });

  it.each(["en", "fr"] as const)("has a text for every error key in %s", (locale) => {
    expect(Object.keys(authMessages[locale].errors).sort()).toEqual([...AUTH_ERROR_KEYS].sort());
    expect(Object.values(authMessages[locale].errors).every((text) => text.length > 0)).toBe(true);
  });
});

describe("authMessagesFor", () => {
  it("returns the locale, and English for an unknown one", () => {
    expect(authMessagesFor("fr")).toBe(authMessages.fr);
    expect(authMessagesFor("en")).toBe(authMessages.en);
    expect(authMessagesFor("de")).toBe(authMessages.en);
    expect(authMessagesFor("toString")).toBe(authMessages.en);
  });
});
