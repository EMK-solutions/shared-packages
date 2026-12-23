import { describe, expect, it } from "vitest";
import { cn } from "./utils";

describe("cn", () => {
  it("joins class names and drops false values", () => {
    expect(cn("flex", false, undefined, null, "", ["gap-2", { "font-medium": true, hidden: false }])).toBe(
      "flex gap-2 font-medium",
    );
  });

  it("keeps the last of two classes that clash", () => {
    expect(cn("px-4 py-2", "px-2")).toBe("py-2 px-2");
  });
});
