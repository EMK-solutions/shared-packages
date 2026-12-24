import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** A package that releases SQL files. */
export interface SqlPackage {
  /** For example "accounts". It is in the names of the copies, in the command `emk-accounts` and in the texts. */
  name: string;
  /** The folder with its released SQL files. */
  sqlFolder: string;
}

/** An SQL file of a package. It never changes after its release. */
export interface ReleasedFile {
  /** The four digits in front of the name. */
  number: string;
  name: string;
  content: string;
}

const RELEASED_NAME = /^(\d{4})_[a-z0-9_]+\.sql$/;

/** Reads the SQL files of a package, sorted by number. */
export function readReleasedFiles(folder: string): ReleasedFile[] {
  const files = new Map<string, ReleasedFile>();
  for (const name of readdirSync(folder).sort()) {
    if (!name.toLowerCase().endsWith(".sql")) continue;
    const number = RELEASED_NAME.exec(name)?.[1];
    if (number === undefined) throw new Error(`"${name}" is not a valid name for a released SQL file.`);
    const other = files.get(number);
    if (other) throw new Error(`"${other.name}" and "${name}" have the same number.`);
    files.set(number, { number, name, content: readFileSync(join(folder, name), "utf8") });
  }
  if (files.size === 0) throw new Error("The package has no SQL files.");
  return [...files.values()];
}
