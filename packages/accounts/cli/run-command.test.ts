import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runCommand } from "./run-command";

vi.mock("./released-files", () => ({
  readReleasedFiles: () => [{ number: "0001", name: "0001_accounts.sql", content: "-- one\nselect 1;\n" }],
}));

const COPY = "20270104101500_emk_accounts_0001_accounts.sql";

let cwd: string;
let migrations: string;

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), "run-command-"));
  migrations = join(cwd, "supabase", "migrations");
  mkdirSync(migrations, { recursive: true });
});
afterEach(() => rmSync(cwd, { recursive: true, force: true }));

function run(...args: string[]): { code: number; log: string; error: string } {
  const log: string[] = [];
  const error: string[] = [];
  const code = runCommand(args, {
    cwd,
    now: new Date("2027-01-04T10:15:00Z"),
    log: (line) => log.push(line),
    error: (line) => error.push(line),
  });
  return { code, log: log.join("\n"), error: error.join("\n") };
}

describe("copy", () => {
  it("copies into the default folder and prints the names", () => {
    expect(run("copy")).toEqual({ code: 0, log: `Copied ${COPY}`, error: "" });
    expect(readdirSync(migrations)).toEqual([COPY]);
    expect(run("copy")).toMatchObject({ code: 0, log: expect.stringContaining("Nothing to copy"), error: "" });
  });

  it("accepts a relative and an absolute --dir", () => {
    for (const name of ["relative", "absolute"]) mkdirSync(join(cwd, name));
    expect(run("copy", "--dir", "relative").code).toBe(0);
    expect(run("copy", "--dir", join(cwd, "absolute")).code).toBe(0);
    expect(readdirSync(join(cwd, "relative"))).toEqual([COPY]);
    expect(readdirSync(join(cwd, "absolute"))).toEqual([COPY]);
    expect(readdirSync(migrations)).toEqual([]);
  });

  it("refuses with an edited copy", () => {
    writeFileSync(join(migrations, COPY), "-- one\nselect 2;\n");
    expect(run("copy")).toMatchObject({ code: 1, log: "", error: expect.stringContaining("Nothing is copied.") });
  });
});

describe("check", () => {
  it("passes after a copy", () => {
    run("copy");
    expect(run("check")).toMatchObject({ code: 0, log: expect.stringContaining("complete and unchanged"), error: "" });
  });

  it("reports a missing copy and writes nothing", () => {
    const result = run("check");
    expect(result).toMatchObject({ code: 1, log: "" });
    expect(result.error).toContain('0001_accounts.sql has no copy in this folder. Run "emk-accounts copy".');
    expect(readdirSync(migrations)).toEqual([]);
  });

  it("says what to do about an edited copy", () => {
    writeFileSync(join(migrations, COPY), "-- one\nselect 2;\n");
    const { code, error } = run("check");
    expect(code).toBe(1);
    expect(error).toContain(`${COPY} differs from the released file in line 2`);
    expect(error).toContain("Restore the file. For a change, write a migration of your own.");
  });
});

it.each(["copy", "check"])("%s refuses a folder that does not exist", (command) => {
  expect(run(command, "--dir", "missing")).toMatchObject({ code: 1, error: expect.stringContaining("does not exist") });
});

it.each([
  [["copy", "--dir", ""]],
  [["copy", "--dir="]],
  [["copy", "--dir", " "]],
  [["check", "--dir", ""]],
])("refuses an empty folder name in %j", (args) => {
  expect(run(...args)).toMatchObject({
    code: 1,
    log: "",
    error: expect.stringContaining("--dir needs the name of a folder."),
  });
  expect(readdirSync(cwd)).toEqual(["supabase"]);
});

it.each([[[]], [["remove"]], [["copy", "check"]], [["copy", "--force"]], [["copy", "--dir"]]])(
  "prints the usage as an error for %j",
  (args) => {
    expect(run(...args)).toMatchObject({ code: 1, log: "", error: expect.stringContaining("Usage: emk-accounts") });
    expect(readdirSync(migrations)).toEqual([]);
  },
);

it("prints the usage for --help", () => {
  expect(run("--help")).toMatchObject({ code: 0, log: expect.stringContaining("Usage: emk-accounts"), error: "" });
});
