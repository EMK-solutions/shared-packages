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

const COPY_NAME = /^(\d+)_emk_accounts_(\d{4}_[a-z0-9_]+\.sql)$/;
const MIGRATION_NAME = /^(\d+)_.*\.sql$/;

/** Reads the copies in a migrations folder, sorted by file name. It leaves out all other migrations. */
export function readProductCopies(dir: string): ProductCopy[] {
  const copies: ProductCopy[] = [];
  for (const file of readdirSync(dir).sort()) {
    const [, version, name] = COPY_NAME.exec(file) ?? [];
    if (version === undefined || name === undefined) continue;
    copies.push({ file, version, name, content: readFileSync(join(dir, file), "utf8") });
  }
  return copies;
}

/** The versions of all migrations in the folder, the copies included. */
export function migrationVersions(dir: string): string[] {
  return readdirSync(dir).flatMap((file) => MIGRATION_NAME.exec(file)?.[1] ?? []);
}
