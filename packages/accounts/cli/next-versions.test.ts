import { describe, expect, it } from "vitest";
import { nextVersions } from "./next-versions";

const NOW = new Date("2027-01-04T10:15:00.750Z");

describe("nextVersions", () => {
  it.each([
    ["an empty folder", [], "20270104101500"],
    ["only short versions", ["00001", "00002"], "20270104101500"],
    ["a newest one before now", ["20270104101459", "20260101000000"], "20270104101500"],
    ["a newest one equal to now", ["20270104101500"], "20270104101501"],
    ["a newest one after now", ["20270301235959", "00001"], "20270302000000"],
    ["the end of a year", ["20271231235959"], "20280101000000"],
  ])("continues after %s", (_name, existing, expected) => {
    expect(nextVersions(existing, 1, NOW)).toEqual([expected]);
  });

  it("puts several files one second apart", () => {
    expect(nextVersions([], 3, new Date("2027-01-04T10:15:59Z"))).toEqual([
      "20270104101559",
      "20270104101600",
      "20270104101601",
    ]);
  });

  it.each(["20271399000000", "20270230000000", "20270104240000", "99999"])("refuses the newest version %s", (version) => {
    expect(() => nextVersions([version], 1, NOW)).toThrow(`"${version}"`);
  });

  it("refuses 20261399000000 when it is the newest", () => {
    expect(() => nextVersions(["20261399000000"], 1, new Date("2026-12-24T00:00:00Z"))).toThrow('"20261399000000"');
  });

  it("ignores an impossible time in the past", () => {
    expect(nextVersions(["20261399000000"], 1, NOW)).toEqual(["20270104101500"]);
  });
});
