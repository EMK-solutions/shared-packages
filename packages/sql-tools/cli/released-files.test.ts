import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readReleasedFiles } from "./released-files";

let folder: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "released-files-"));
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

function write(...names: string[]): void {
  for (const name of names) writeFileSync(join(folder, name), `-- ${name}\n`);
}

describe("readReleasedFiles", () => {
  it("reads the files in the order of their numbers", () => {
    write("0010_later.sql", "0002_invitations.sql", "0001_accounts.sql", ".gitkeep");
    const files = readReleasedFiles(folder);
    expect(files.map((file) => file.number)).toEqual(["0001", "0002", "0010"]);
    expect(files[0]).toEqual({ number: "0001", name: "0001_accounts.sql", content: "-- 0001_accounts.sql\n" });
  });

  it.each(["1_accounts.sql", "0001-accounts.sql", "0001_Accounts.sql", "0001_accounts.SQL", "accounts.sql", "0001_.sql"])(
    "refuses the name %s",
    (name) => {
      write(name);
      expect(() => readReleasedFiles(folder)).toThrow(`"${name}" is not a valid name`);
    },
  );

  it("refuses a repeated number", () => {
    write("0001_accounts.sql", "0001_other.sql");
    expect(() => readReleasedFiles(folder)).toThrow('"0001_accounts.sql" and "0001_other.sql" have the same number');
  });

  it("refuses a folder without SQL files", () => {
    write(".gitkeep");
    expect(() => readReleasedFiles(folder)).toThrow("no SQL files");
  });
});
