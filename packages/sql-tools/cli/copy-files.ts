import { statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describeCopyProblem, findCopyProblems } from "./copy-problems";
import { nextVersions } from "./next-versions";
import { migrationVersions, readProductCopies } from "./product-copies";
import type { ReleasedFile } from "./released-files";

/** Throws when the folder does not exist: the command probably runs in the wrong place. */
export function requireFolder(dir: string): void {
  if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error(`The folder "${dir}" does not exist. Run the command in the folder of the app, use --dir, or create it.`);
  }
}

/**
 * Copies the released files of the package `name` that the folder does not have yet, and returns the new file names.
 * It never writes over a file. It throws, and copies nothing, when an existing copy has a problem.
 */
export function copyReleasedFiles(options: {
  dir: string;
  now: Date;
  name: string;
  released: readonly ReleasedFile[];
}): string[] {
  const { dir, now, name: packageName, released } = options;
  requireFolder(dir);
  const copies = readProductCopies(dir, packageName);
  const problems = findCopyProblems(released, copies);

  const refused = problems
    .filter(({ kind }) => kind !== "missing")
    .map((problem) => describeCopyProblem(problem, packageName));
  const missing = released.filter(({ name }) => problems.some(({ kind, file }) => kind === "missing" && file === name));
  for (const { name } of missing) {
    const later = copies.find((copy) => copy.name > name);
    if (later) refused.push(`${name} has no copy, but the later ${later.file} is there. Restore the missing copy.`);
  }
  if (refused.length > 0) throw new Error(["Nothing is copied.", ...refused].join("\n"));
  if (missing.length === 0) return [];

  const versions = nextVersions(migrationVersions(dir), missing.length, now);
  return missing.map(({ name, content }, index) => {
    const file = `${versions[index]}_emk_${packageName}_${name}`;
    writeFileSync(join(dir, file), content, { flag: "wx" });
    return file;
  });
}
