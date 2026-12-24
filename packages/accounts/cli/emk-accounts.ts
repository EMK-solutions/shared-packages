#!/usr/bin/env node
import { runCommand } from "./run-command";

process.exitCode = runCommand(process.argv.slice(2), {
  cwd: process.cwd(),
  now: new Date(),
  log: (line) => console.log(line),
  error: (line) => console.error(line),
});
