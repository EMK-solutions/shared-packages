import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** A copy of a released file in the migrations of a product. */
export interface ProductCopy {
  file: string;
  /** The digits in front of the file name. They give the order of the migrations. */
  version: string;
  /** The released name, for example `0001_accounts.sql`. */
  name: string;
  content: string;
}

const PACKAGE_NAME = /^[a-z-]+$/i;
const MIGRATION_NAME = /^(\d+)_.*\.sql$/;

/** The file names of the copies of one package. Its name goes into the expression, so it may hold no special character. */
function copyNamePattern(name: string): RegExp {
  if (!PACKAGE_NAME.test(name)) throw new Error(`"${name}" is not a valid package name. Use letters and "-" only.`);
  return new RegExp(`^(\\d+)_emk_${name}_(\\d{4}_[a-z0-9_]+\\.sql)$`);
}

/**
 * Reads the copies of the package `name` in a migrations folder, sorted by file name. It leaves out all other
 * migrations, also the copies of another package.
 */
export function readProductCopies(dir: string, name: string): ProductCopy[] {
  const pattern = copyNamePattern(name);
  const copies: ProductCopy[] = [];
  for (const file of readdirSync(dir).sort()) {
    const [, version, releasedName] = pattern.exec(file) ?? [];
    if (version === undefined || releasedName === undefined) continue;
    copies.push({ file, version, name: releasedName, content: readFileSync(join(dir, file), "utf8") });
  }
  return copies;
}

/** The versions of all migrations in the folder, the copies included. */
export function migrationVersions(dir: string): string[] {
  return readdirSync(dir).flatMap((file) => MIGRATION_NAME.exec(file)?.[1] ?? []);
}
