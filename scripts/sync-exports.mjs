#!/usr/bin/env node
// Writes the `exports` maps of the packages from their source files.
// With --check, changes nothing and fails when a package.json map is out of date.
import { findStaleExports, PACKAGES, writeExports } from "./exports-map.mjs";

const root = process.cwd();

if (process.argv.includes("--check")) {
  const stale = findStaleExports(root);
  if (stale.length > 0) {
    console.error("The exports maps of the packages are out of date. Run `pnpm sync:exports`.");
    for (const dir of stale) console.error(`  ${dir}/package.json`);
    process.exit(1);
  }
  console.log("The exports maps of the packages match their source files.");
} else {
  writeExports(root);
  console.log(`Wrote the exports maps of ${PACKAGES.join(", ")}.`);
}
