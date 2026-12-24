// Compares an installed package with its source folder.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const SOURCE = /(?<!\.d)\.tsx?$/;
const TEST = /\.test\.|(^|\/)testing\//;
/** A copy of another package, which gives an app a second one. */
const BUNDLED = /^dist\/(.*\/)?node_modules\//;
const USE_CLIENT = /^["']use client["']/;
const SKIPPED_DIRS = new Set(["node_modules", "dist", ".turbo"]);

function filesUnder(dir, prefix = "") {
  return readdirSync(join(dir, prefix), { withFileTypes: true }).flatMap((entry) => {
    const path = `${prefix}${entry.name}`;
    if (entry.isDirectory()) return SKIPPED_DIRS.has(entry.name) && prefix === "" ? [] : filesUnder(dir, `${path}/`);
    return [path];
  });
}

/** The modules that belong in the package. Config files of the tools are in the root folder. */
function sourceModules(sourceDir) {
  return filesUnder(sourceDir).filter((file) => SOURCE.test(file) && !TEST.test(file) && !/^[^/]+\.config\.ts$/.test(file));
}

function moduleErrors(sourceDir, installedDir) {
  return sourceModules(sourceDir).flatMap((file) => {
    const built = `dist/${file.replace(SOURCE, "")}`;
    const errors = [`${built}.js`, `${built}.d.ts`]
      .filter((path) => !existsSync(join(installedDir, path)))
      .map((path) => `${path} is missing`);
    const startsWithUseClient = (path) => USE_CLIENT.test(readFileSync(path, "utf8"));
    if (
      existsSync(join(installedDir, `${built}.js`)) &&
      startsWithUseClient(join(sourceDir, file)) &&
      !startsWithUseClient(join(installedDir, `${built}.js`))
    ) {
      errors.push(`${built}.js lost its "use client"`);
    }
    return errors;
  });
}

/** Apps compare their copies of the SQL with these files, so also a changed line end is an error. */
function sqlErrors(sourceDir, installedDir) {
  if (!existsSync(join(sourceDir, "sql"))) return [];
  return filesUnder(sourceDir, "sql/").flatMap((file) => {
    const built = join(installedDir, "dist", file);
    if (!existsSync(built)) return [`dist/${file} is missing`];
    return readFileSync(join(sourceDir, file)).equals(readFileSync(built)) ? [] : [`dist/${file} differs from ${file}`];
  });
}

function unwantedFiles(installedDir) {
  const files = [...filesUnder(installedDir), ...(existsSync(join(installedDir, "dist")) ? filesUnder(installedDir, "dist/") : [])];
  return files.filter((file) => TEST.test(file) || SOURCE.test(file) || BUNDLED.test(file)).map((file) => `${file} does not belong in the package`);
}

function workspaceRanges(pkg) {
  return ["dependencies", "peerDependencies"].flatMap((field) =>
    Object.entries(pkg[field] ?? {})
      .filter(([, range]) => range.startsWith("workspace:"))
      .map(([name, range]) => `${field} has ${name} as ${range}`),
  );
}

function targetsOf(target) {
  return typeof target === "object" && target !== null ? Object.values(target).flatMap(targetsOf) : [target];
}

function exportErrors(pkg) {
  return Object.entries(pkg.exports ?? {}).flatMap(([key, target]) =>
    targetsOf(target)
      .filter((path) => path !== "./package.json" && !path?.startsWith("./dist/"))
      .map((path) => `exports "${key}" points at ${path}, outside dist/`),
  );
}

/** What is wrong with an installed package. An empty list means that it is fine. */
export function packageErrors(sourceDir, installedDir) {
  const pkg = JSON.parse(readFileSync(join(installedDir, "package.json"), "utf8"));
  return [
    ...moduleErrors(sourceDir, installedDir),
    ...sqlErrors(sourceDir, installedDir),
    ...unwantedFiles(installedDir),
    ...workspaceRanges(pkg),
    ...exportErrors(pkg),
  ];
}
