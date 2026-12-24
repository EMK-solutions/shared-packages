import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { copyReleasedFiles } from "./copy-files";
import type { ReleasedFile } from "./released-files";

const NOW = new Date("2027-01-04T10:15:00Z");
const FIRST: ReleasedFile = { number: "0001", name: "0001_accounts.sql", content: "-- één\nselect 1;\n" };
const SECOND: ReleasedFile = { number: "0002", name: "0002_more.sql", content: "select 2;\n" };
const FIRST_COPY = "20270104101500_emk_accounts_0001_accounts.sql";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "copy-files-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("copyReleasedFiles", () => {
  it("copies a file byte by byte", () => {
    expect(copyReleasedFiles({ dir, now: NOW, name: "accounts", released: [FIRST] })).toEqual([FIRST_COPY]);
    expect(readFileSync(join(dir, FIRST_COPY))).toEqual(Buffer.from(FIRST.content, "utf8"));
  });

  it("writes nothing in a second run", () => {
    copyReleasedFiles({ dir, now: NOW, name: "accounts", released: [FIRST] });
    expect(copyReleasedFiles({ dir, now: NOW, name: "accounts", released: [FIRST] })).toEqual([]);
    expect(readdirSync(dir)).toEqual([FIRST_COPY]);
  });

  it("copies all missing files in their order, after the newest migration", () => {
    writeFileSync(join(dir, "20270201000000_own.sql"), "");
    expect(copyReleasedFiles({ dir, now: NOW, name: "accounts", released: [FIRST, SECOND] })).toEqual([
      "20270201000001_emk_accounts_0001_accounts.sql",
      "20270201000002_emk_accounts_0002_more.sql",
    ]);
  });

  it("adds only the file of a later version", () => {
    copyReleasedFiles({ dir, now: NOW, name: "accounts", released: [FIRST] });
    expect(copyReleasedFiles({ dir, now: NOW, name: "accounts", released: [FIRST, SECOND] })).toEqual([
      "20270104101501_emk_accounts_0002_more.sql",
    ]);
    expect(readdirSync(dir)).toHaveLength(2);
  });

  it("puts the copies of a second package after those of the first, and leaves them alone", () => {
    const billing: ReleasedFile = { number: "0001", name: "0001_billing.sql", content: "select 3;\n" };
    const billingCopy = "20270104101501_emk_billing_0001_billing.sql";
    copyReleasedFiles({ dir, now: NOW, name: "accounts", released: [FIRST] });
    expect(copyReleasedFiles({ dir, now: NOW, name: "billing", released: [billing] })).toEqual([billingCopy]);
    expect(copyReleasedFiles({ dir, now: NOW, name: "accounts", released: [FIRST] })).toEqual([]);
    expect(copyReleasedFiles({ dir, now: NOW, name: "billing", released: [billing] })).toEqual([]);
    expect(readdirSync(dir)).toEqual([FIRST_COPY, billingCopy]);
  });

  it("refuses with an edited copy and leaves it alone", () => {
    writeFileSync(join(dir, FIRST_COPY), "select 9;\n");
    expect(() => copyReleasedFiles({ dir, now: NOW, name: "accounts", released: [FIRST, SECOND] })).toThrow(`${FIRST_COPY} differs`);
    expect(readdirSync(dir)).toEqual([FIRST_COPY]);
    expect(readFileSync(join(dir, FIRST_COPY), "utf8")).toBe("select 9;\n");
  });

  it("refuses when an earlier file is missing", () => {
    const later = "20270104101500_emk_accounts_0002_more.sql";
    writeFileSync(join(dir, later), SECOND.content);
    expect(() => copyReleasedFiles({ dir, now: NOW, name: "accounts", released: [FIRST, SECOND] })).toThrow("0001_accounts.sql has no copy");
    expect(readdirSync(dir)).toEqual([later]);
  });

  it("refuses a folder that does not exist", () => {
    const missing = join(dir, "missing");
    expect(() => copyReleasedFiles({ dir: missing, now: NOW, name: "accounts", released: [FIRST] })).toThrow(/does not exist.* or create it\./);
  });
});
