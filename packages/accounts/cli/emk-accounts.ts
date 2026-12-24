#!/usr/bin/env node
import { fileURLToPath } from "node:url";
import { runCommand } from "@emk/sql-tools/cli/run-command";

// The same path from the source file and from the built file in dist/.
const sqlFolder = fileURLToPath(new URL("../sql", import.meta.url));

process.exitCode = runCommand({ name: "accounts", sqlFolder }, process.argv.slice(2), {
  cwd: process.cwd(),
  now: new Date(),
  log: (line) => console.log(line),
  error: (line) => console.error(line),
});
