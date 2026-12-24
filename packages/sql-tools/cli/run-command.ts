import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { copyReleasedFiles, requireFolder } from "./copy-files";
import { describeCopyProblem, findCopyProblems } from "./copy-problems";
import { readProductCopies } from "./product-copies";
import { readReleasedFiles, type SqlPackage } from "./released-files";

const DEFAULT_DIR = "supabase/migrations";

function usageOf(name: string): string {
  return `Usage: emk-${name} <command> [--dir <folder>]

Commands:
  copy    Copy the SQL files of @emk/${name} that the folder does not have yet
  check   Report copies that are missing, changed or in the wrong order

Options:
  --dir <folder>   The folder of the migrations. Default: ${DEFAULT_DIR}
  --help           Show this text`;
}

export interface CommandContext {
  cwd: string;
  now: Date;
  log: (line: string) => void;
  error: (line: string) => void;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function readArguments(args: readonly string[]): { command: string | undefined; dir: string; help: boolean } {
  const { values, positionals } = parseArgs({
    args: [...args],
    options: { dir: { type: "string", default: DEFAULT_DIR }, help: { type: "boolean", default: false } },
    allowPositionals: true,
  });
  // An empty name, for example of an unset variable, would mean the current folder.
  if (values.dir.trim() === "") throw new Error("--dir needs the name of a folder.");
  return { command: positionals.length === 1 ? positionals[0] : undefined, dir: values.dir, help: values.help };
}

function copy({ name, sqlFolder }: SqlPackage, dir: string, { now, log }: CommandContext): number {
  const files = copyReleasedFiles({ dir, now, name, released: readReleasedFiles(sqlFolder) });
  for (const file of files) log(`Copied ${file}`);
  if (files.length === 0) log(`Nothing to copy. The folder has every SQL file of @emk/${name}.`);
  return 0;
}

function check({ name, sqlFolder }: SqlPackage, dir: string, { log, error }: CommandContext): number {
  requireFolder(dir);
  const problems = findCopyProblems(readReleasedFiles(sqlFolder), readProductCopies(dir, name));
  for (const problem of problems) error(describeCopyProblem(problem, name));
  if (problems.length > 0) return 1;
  log(`The SQL files of @emk/${name} are complete and unchanged.`);
  return 0;
}

/** Runs the command `emk-<name>` of a package and returns its exit code. */
export function runCommand(sqlPackage: SqlPackage, args: readonly string[], context: CommandContext): number {
  const usage = usageOf(sqlPackage.name);
  let request: ReturnType<typeof readArguments>;
  try {
    request = readArguments(args);
  } catch (error) {
    context.error(`${errorMessage(error)}\n\n${usage}`);
    return 1;
  }
  if (request.help) {
    context.log(usage);
    return 0;
  }
  if (request.command !== "copy" && request.command !== "check") {
    context.error(usage);
    return 1;
  }
  const dir = resolve(context.cwd, request.dir);
  try {
    return request.command === "copy" ? copy(sqlPackage, dir, context) : check(sqlPackage, dir, context);
  } catch (error) {
    context.error(errorMessage(error));
    return 1;
  }
}
