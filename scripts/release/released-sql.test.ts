import { describe, expect, it } from "vitest";
import { changedReleasedSql } from "./released-sql.mjs";

const FIRST = "packages/accounts/sql/0001_accounts.sql";
const SECOND = "packages/accounts/sql/0002_invitations.sql";
const TEXT = "-- The tables.\ncreate table tenants ();\n";
const RELEASE = { tag: "accounts-v0.1.0", files: { [FIRST]: TEXT } };

const CHANGED = `${FIRST} differs from accounts-v0.1.0. Released SQL never changes.`;
const GONE = `${FIRST} is gone, and accounts-v0.1.0 has it. Released SQL never changes.`;

describe("changedReleasedSql", () => {
  it("accepts anything without a release", () => {
    expect(changedReleasedSql([], { [FIRST]: TEXT })).toEqual([]);
    expect(changedReleasedSql([{ tag: "auth-v0.1.0", files: {} }], { [FIRST]: TEXT })).toEqual([]);
  });

  it("accepts equal files and a new one", () => {
    expect(changedReleasedSql([RELEASE], { [FIRST]: TEXT })).toEqual([]);
    expect(changedReleasedSql([RELEASE], { [FIRST]: TEXT, [SECOND]: "select 1;\n" })).toEqual([]);
  });

  it.each([
    ["a changed statement", TEXT.replace("tenants", "teams")],
    ["a changed comment", TEXT.replace("The tables.", "All tables.")],
    ["an empty file", ""],
  ])("finds %s", (_name, text) => {
    expect(changedReleasedSql([RELEASE], { [FIRST]: text })).toEqual([CHANGED]);
  });

  it("finds a deleted and a renamed file", () => {
    expect(changedReleasedSql([RELEASE], {})).toEqual([GONE]);
    expect(changedReleasedSql([RELEASE], { "packages/accounts/sql/0001_tables.sql": TEXT })).toEqual([GONE]);
  });

  it("compares with every release, and names a file once", () => {
    const releases = [RELEASE, { tag: "accounts-v0.2.0", files: { [FIRST]: TEXT, [SECOND]: "select 1;\n" } }];
    expect(changedReleasedSql(releases, { [FIRST]: TEXT, [SECOND]: "select 1;\n" })).toEqual([]);
    expect(changedReleasedSql(releases, { [FIRST]: "select 1;\n", [SECOND]: "select 2;\n" })).toEqual([
      CHANGED,
      `${SECOND} differs from accounts-v0.2.0. Released SQL never changes.`,
    ]);
  });
});
