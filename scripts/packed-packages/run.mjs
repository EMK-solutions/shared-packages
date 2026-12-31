#!/usr/bin/env node
// Packs the packages, installs the package files in empty apps, builds the apps, and checks the result.
// Needs the network. The Next.js app answers one request, on a free port of this computer.
// --keep leaves the folder with the built apps. A failure leaves it too.
// --out <folder> copies the package files there after a success.
// --from <folder> tests the package files there, with the names of a release, and packs nothing.
// See AGENTS.md, "Packed packages".
import { spawnSync } from "node:child_process";
import { constants, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { missingClasses } from "./missing-classes.mjs";
import { packageErrors } from "./package-errors.mjs";

const PACKAGES = ["ui-kit", "auth", "app-nav", "accounts", "billing"];
const APPS = ["logic", "vite", "next"];
const TEXTS = ["Google", "GitHub", "Send code", "Start page", "Website", "Browse all", "Shelf list", "Main product", "Account", "Credits left", "Choose Small", "Renews on February 10."];
/** Stored by an earlier visit. Both apps read it before the first render. */
const PANEL_COOKIE = "packed_sidebar_layout=icon";
const PANEL_WITH_STORED_LAYOUT = 'data-layout="icon"';
/** Classes of a menu, a sheet and a tooltip. They are closed, so the HTML does not have them. */
const CLOSED_PARTS = '<i class="data-[state=open]:animate-in data-[state=open]:slide-in-from-left fade-in-0 bg-popover bg-black/80">';
/** The app `logic` has a migration of 2099-12-31 23:59:59, so each copy gets the next second. */
const EXISTING_MIGRATION = "20991231235959_first.sql";
const COPIED_MIGRATIONS = [
  "21000101000000_emk_accounts_0001_accounts.sql",
  "21000101000001_emk_billing_0001_billing.sql",
  "21000101000002_emk_billing_0002_payments.sql",
];
const FOLDER_PREFIX = "emk-packed-packages-";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, "../..");
const fixtures = path.join(scriptDir, "fixtures");
const { keep, out, from } = parseArgs({
  options: { keep: { type: "boolean" }, out: { type: "string" }, from: { type: "string" } },
}).values;

// Outside the repository, or the apps would find the packages of the repository.
const folder = mkdtempSync(path.join(tmpdir(), FOLDER_PREFIX));
const inFolder = (...parts) => path.join(folder, ...parts);

class CheckError extends Error {}

function fail(message) {
  throw new CheckError(message);
}

/** Runs a command and returns its output. Shows the output only when the command fails. */
function run(command, args, cwd) {
  // On Windows, pnpm is a .cmd file, which needs a shell. The quotes keep a path with a space or an "&" in one piece.
  const shell = process.platform === "win32" && command === "pnpm";
  const line = [command, ...args.map((arg) => (shell ? `"${arg}"` : arg))];
  const result = spawnSync(shell ? line.join(" ") : command, shell ? [] : args, {
    cwd,
    shell,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
  });
  if (result.status !== 0) {
    fail([`${line.join(" ")} failed in ${cwd}`, result.stdout, result.stderr, result.error?.message].filter(Boolean).join("\n"));
  }
  return result.stdout;
}

const pnpm = (args, cwd) => run("pnpm", args, cwd);
const node = (args, cwd) => run(process.execPath, args, cwd);

function timed(name, part) {
  const start = performance.now();
  part();
  console.log(`${name.padEnd(28)} ${((performance.now() - start) / 1000).toFixed(1)} s`);
}

/** The name of the package file of a release, such as `emk-auth-0.1.0.tgz`. */
function releaseFile(name) {
  const { version } = JSON.parse(readFileSync(path.join(repoRoot, "packages", name, "package.json"), "utf8"));
  return `emk-${name}-${version}.tgz`;
}

function pack() {
  mkdirSync(inFolder("tarballs"));
  for (const name of PACKAGES) {
    if (from !== undefined) copyFileSync(path.resolve(from, releaseFile(name)), inFolder("tarballs", `${name}.tgz`));
    else pnpm(["pack", "--out", inFolder("tarballs", `${name}.tgz`)], path.join(repoRoot, "packages", name));
  }
}

function install(app) {
  cpSync(path.join(fixtures, app), inFolder(app), { recursive: true });
  pnpm(["install", "--prefer-offline"], inFolder(app));
}

function checkPackages() {
  const errors = PACKAGES.flatMap((name) =>
    packageErrors(path.join(repoRoot, "packages", name), inFolder("vite/node_modules/@emk", name)).map((error) => `@emk/${name}: ${error}`),
  );
  if (errors.length > 0) fail(errors.join("\n"));
}

/**
 * The commands as an app runs them: from the installed packages, on the migrations of the app. The SQL of billing needs
 * the tables of accounts, so it comes second, and each check passes beside the copy of the other package.
 */
function checkSqlCommands() {
  const app = inFolder("logic");
  const commands = ["emk-accounts", "emk-billing"];
  for (const command of commands) pnpm(["exec", command, "copy"], app);
  for (const command of commands) pnpm(["exec", command, "check"], app);
  const migrations = readdirSync(path.join(app, "supabase/migrations")).sort();
  if (migrations.join() !== [EXISTING_MIGRATION, ...COPIED_MIGRATIONS].join()) {
    fail(`After both "copy" commands, the migrations are: ${migrations.join(", ")}`);
  }
}

function readCss(dir) {
  const files = readdirSync(dir, { recursive: true }).filter((file) => file.endsWith(".css"));
  return files.map((file) => readFileSync(path.join(dir, file), "utf8")).join("\n");
}

function checkPage(app, html, css) {
  const missingTexts = TEXTS.filter((text) => !html.includes(text));
  if (missingTexts.length > 0) fail(`The page of ${app} lacks the texts: ${missingTexts.join(", ")}`);
  if (!html.includes(PANEL_WITH_STORED_LAYOUT)) fail(`The page of ${app} does not show the panel in its stored layout`);
  const missing = missingClasses(html + CLOSED_PARTS, css);
  if (missing.length > 0) fail(`The CSS of ${app} has no rule for: ${missing.join(" ")}`);
}

function checkVite() {
  const app = inFolder("vite");
  pnpm(["exec", "tsc"], app);
  pnpm(["exec", "vite", "build"], app);
  pnpm(["exec", "vite", "build", "--ssr", "src/render.tsx", "--outDir", "dist-ssr"], app);
  checkPage("vite", node(["dist-ssr/render.js"], app), readCss(path.join(app, "dist")));
}

function checkNext() {
  const app = inFolder("next");
  pnpm(["exec", "next", "build"], app);
  checkPage("next", node(["request.mjs", PANEL_COOKIE], app), readCss(path.join(app, ".next/static")));
}

function runAll() {
  timed("pack", pack);
  for (const [app, target] of [["vite", "src"], ["next", "app"]]) {
    cpSync(path.join(fixtures, "shared"), inFolder(app, target), { recursive: true });
  }
  for (const app of APPS) timed(`install ${app}`, () => install(app));
  timed("package files", checkPackages);
  timed("logic without ui-kit", () => node(["check.mjs"], inFolder("logic")));
  timed("SQL commands", checkSqlCommands);
  timed("vite", checkVite);
  timed("next", checkNext);
}

/** The package files of this run and their places in the --out folder, with the version in the name. */
function outFiles() {
  return PACKAGES.map((name) => ({ source: inFolder("tarballs", `${name}.tgz`), to: path.resolve(out, releaseFile(name)) }));
}

/** Runs before the work, which takes a minute. The copy itself does not replace a file either. */
function refuseExistingOutFiles() {
  const existing = outFiles().filter(({ to }) => existsSync(to));
  if (existing.length === 0) return;
  console.error(`Not replaced, because it exists: ${existing.map(({ to }) => to).join(", ")}`);
  deleteFolder();
  process.exit(1);
}

function copyToOut() {
  mkdirSync(path.resolve(out), { recursive: true });
  for (const { source, to } of outFiles()) {
    copyFileSync(source, to, constants.COPYFILE_EXCL);
    console.log(to);
  }
}

/** Deletes only the folder that this run made. */
function deleteFolder() {
  const name = path.relative(tmpdir(), folder);
  if (path.dirname(name) !== "." || !name.startsWith(FOLDER_PREFIX)) {
    throw new Error(`Not deleted, because it is not a folder of this script: ${folder}`);
  }
  rmSync(folder, { recursive: true, maxRetries: 5, retryDelay: 200 });
}

try {
  if (out !== undefined) refuseExistingOutFiles();
  timed("total", runAll);
  if (out !== undefined) copyToOut();
} catch (error) {
  console.error(error instanceof CheckError ? `\n${error.message}` : error);
  console.error(`\nThe folder stays: ${folder}`);
  process.exit(1);
}

if (keep) console.log(`The folder stays: ${folder}`);
else deleteFolder();
