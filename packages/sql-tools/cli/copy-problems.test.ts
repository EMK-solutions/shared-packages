import { describe, expect, it } from "vitest";
import { describeCopyProblem, findCopyProblems } from "./copy-problems";
import type { ProductCopy } from "./product-copies";
import type { ReleasedFile } from "./released-files";

const FIRST: ReleasedFile = { number: "0001", name: "0001_accounts.sql", content: "-- one\nselect 1;\nselect 2;\n" };
const SECOND: ReleasedFile = { number: "0002", name: "0002_more.sql", content: "-- two\nselect 3;\n" };

function copyOf(released: ReleasedFile, version: string, content: string = released.content): ProductCopy {
  return { file: `${version}_emk_accounts_${released.name}`, version, name: released.name, content };
}

const firstCopy = copyOf(FIRST, "20270101000000");
const secondCopy = copyOf(SECOND, "20270101000001");

describe("findCopyProblems", () => {
  it("finds nothing in equal copies", () => {
    expect(findCopyProblems([FIRST, SECOND], [firstCopy, secondCopy])).toEqual([]);
  });

  it("finds a missing copy", () => {
    expect(findCopyProblems([FIRST, SECOND], [firstCopy])).toEqual([{ kind: "missing", file: SECOND.name }]);
  });

  it("finds a second copy of one file", () => {
    const again = copyOf(FIRST, "20270102000000");
    expect(findCopyProblems([FIRST], [firstCopy, again])).toEqual([{ kind: "repeated", file: again.file }]);
  });

  it("finds a copy that this version does not have", () => {
    expect(findCopyProblems([FIRST], [firstCopy, secondCopy])).toEqual([{ kind: "unknown", file: secondCopy.file }]);
  });

  it.each(["20261231000000", "20270101000000"])("finds 0002 at %s, not after 0001", (version) => {
    const early = copyOf(SECOND, version);
    expect(findCopyProblems([FIRST, SECOND], [firstCopy, early])).toEqual([{ kind: "out-of-order", file: early.file }]);
  });

  it("ignores Windows line ends on one or both sides", () => {
    const windows = FIRST.content.replaceAll("\n", "\r\n");
    const windowsRelease = { ...FIRST, content: windows };
    expect(findCopyProblems([FIRST], [copyOf(FIRST, "1", windows)])).toEqual([]);
    expect(findCopyProblems([windowsRelease], [copyOf(FIRST, "1")])).toEqual([]);
    expect(findCopyProblems([windowsRelease], [copyOf(FIRST, "1", windows)])).toEqual([]);
  });

  it.each([
    ["a byte order mark", `\uFEFF${FIRST.content}`, 1],
    ["a space at the end of a line", FIRST.content.replace("select 1;", "select 1; "), 2],
    ["a missing last line end", FIRST.content.trimEnd(), 3],
    ["a line more at the end", `${FIRST.content}select 4;\n`, 4],
    ["the text of 0002", SECOND.content, 1],
    ["an empty file", "", 1],
  ])("finds %s", (_name, content, line) => {
    const copy = copyOf(FIRST, "1", content);
    expect(findCopyProblems([FIRST], [copy])).toEqual([{ kind: "edited", file: copy.file, line }]);
  });

  it("finds two problems at once", () => {
    const edited = copyOf(FIRST, "1", "-- one\nselect 9;\n");
    expect(findCopyProblems([FIRST, SECOND], [edited])).toEqual([
      { kind: "missing", file: SECOND.name },
      { kind: "edited", file: edited.file, line: 2 },
    ]);
  });
});

it("says what to do about an edited copy", () => {
  const text = describeCopyProblem({ kind: "edited", file: firstCopy.file, line: 7 }, "accounts");
  expect(text).toContain("line 7");
  expect(text).toContain("Restore the file");
  expect(text).toContain("a migration of your own");
});

it.each(["accounts", "billing"])("names the command and the package %s", (name) => {
  expect(describeCopyProblem({ kind: "missing", file: "0001_first.sql" }, name)).toContain(`Run "emk-${name} copy".`);
  expect(describeCopyProblem({ kind: "unknown", file: "0002_more.sql" }, name)).toContain(`this version of @emk/${name}.`);
});
