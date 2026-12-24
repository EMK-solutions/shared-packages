import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** An SQL file of this package. It never changes after its release. */
export interface ReleasedFile {
  /** The four digits in front of the name. */
  number: string;
  name: string;
  content: string;
}

const RELEASED_NAME = /^(\d{4})_[a-z0-9_]+\.sql$/;

/** The same path from the source file and from the built file in dist/. */
function packageSqlFolder(): string {
  return fileURLToPath(new URL("../sql", import.meta.url));
}

/** Reads the SQL files of the package, sorted by number. */
export function readReleasedFiles(folder: string = packageSqlFolder()): ReleasedFile[] {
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
