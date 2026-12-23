import { describe, expect, it } from "vitest";
import { offersProvider } from "./offered-methods";

describe("offersProvider", () => {
  it("finds a provider of the site", () => {
    expect(offersProvider("google", { providers: ["google"] })).toBe(true);
    expect(offersProvider("github", { providers: ["google", "github"] })).toBe(true);
  });

  it.each(["github", "email", "toString", ""])("refuses %j, which the site does not offer", (provider) => {
    expect(offersProvider(provider, { providers: ["google"] })).toBe(false);
  });

  it("refuses every provider of a site without one", () => {
    expect(offersProvider("google", { providers: [] })).toBe(false);
  });
});
