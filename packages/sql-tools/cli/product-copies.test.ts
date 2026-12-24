import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { migrationVersions, readProductCopies } from "./product-copies";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "product-copies-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function write(...names: string[]): void {
  for (const name of names) writeFileSync(join(dir, name), "select 1;\n");
}

it("reads only the copies, with any time in front", () => {
  write(
    "20270104101500_emk_accounts_0001_accounts.sql",
    "00003_emk_accounts_0002_more.sql",
    "00001_first.sql",
    "20270101000000_before_emk_accounts_0001_accounts.sql",
    "20270101000000_emk_accounts_notes.sql",
    "20270101000000_emk_accounts_0001_accounts.sql.bak",
  );
  expect(readProductCopies(dir, "accounts")).toEqual([
    { file: "00003_emk_accounts_0002_more.sql", version: "00003", name: "0002_more.sql", content: "select 1;\n" },
    {
      file: "20270104101500_emk_accounts_0001_accounts.sql",
      version: "20270104101500",
      name: "0001_accounts.sql",
      content: "select 1;\n",
    },
  ]);
});

it("reads only the copies of the named package", () => {
  const accounts = "20270104101500_emk_accounts_0001_accounts.sql";
  const billing = "20270104101501_emk_billing_0001_billing.sql";
  const longer = "20270104101502_emk_billing-more_0001_more.sql";
  write(accounts, billing, longer);
  expect(readProductCopies(dir, "accounts").map(({ file }) => file)).toEqual([accounts]);
  expect(readProductCopies(dir, "billing").map(({ file }) => file)).toEqual([billing]);
  expect(readProductCopies(dir, "billing-more").map(({ file }) => file)).toEqual([longer]);
});

it.each(["", "a.b", "accounts|billing", "a_b", "accounts2", "../accounts", "accounts\n"])("refuses the package name %j", (name) => {
  expect(() => readProductCopies(dir, name)).toThrow("is not a valid package name");
});

it("reads the versions of all migrations", () => {
  write("00001_first.sql", "20270104101500_emk_accounts_0001_accounts.sql", "README.md", "seed.sql", "20270105000000_x.txt");
  expect(migrationVersions(dir).sort()).toEqual(["00001", "20270104101500"]);
});
