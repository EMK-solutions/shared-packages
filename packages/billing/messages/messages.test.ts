import { describe, expect, it } from "vitest";
import { usageMessages, usageMessagesFor } from "./index";

/** The placeholders of each text, for example "resets" and ["{date}"]. */
function placeholders(messages: Record<string, string>): Record<string, string[]> {
  return Object.fromEntries(Object.entries(messages).map(([key, text]) => [key, (text.match(/\{[^}]*\}/g) ?? []).sort()]));
}

describe("usage messages", () => {
  it("has the same keys and placeholders in both languages", () => {
    const english = placeholders(usageMessages.en);
    expect(english.used).toEqual(["{total}", "{used}"]);
    expect(placeholders(usageMessages.fr)).toEqual(english);
  });

  it.each(["en", "fr"] as const)("has no empty text in %s", (locale) => {
    expect(Object.values(usageMessages[locale]).filter((text) => text.trim() === "")).toEqual([]);
  });
});

describe("usageMessagesFor", () => {
  it("returns the locale, and English for an unknown one", () => {
    expect(usageMessagesFor("fr")).toBe(usageMessages.fr);
    expect(usageMessagesFor("en")).toBe(usageMessages.en);
    expect(usageMessagesFor("de")).toBe(usageMessages.en);
    expect(usageMessagesFor("toString")).toBe(usageMessages.en);
  });
});
