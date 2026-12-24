// Builds the `exports` map of the packages from their source files.
//
// A folder whose sources share one extension gets a pattern ("./core/*"). A folder that
// mixes .ts and .tsx gets one key per file, because a pattern maps to one extension.
// An index file also answers to its folder name. Tests and tool config files are not exported.
//
// Each package also gets `publishConfig.exports`, the same map for its built files. `pnpm pack`
// puts it in place of `exports`.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

export const PACKAGES = ["packages/accounts", "packages/app-nav", "packages/auth", "packages/billing", "packages/ui-kit"];

const SOURCE = /\.(ts|tsx)$/;
const SKIPPED_DIRS = new Set(["node_modules", "__tests__", "dist"]);
const SKIPPED_ROOT_FILES = new Set(["vitest.config.ts", "eslint.config.mjs", "tsdown.config.ts"]);
const ROOT_ASSETS = [".css"];

function isTest(file) {
  return /\.test\.(ts|tsx)$/.test(file) || file.endsWith(".d.ts");
}

function sourcesUnder(dir) {
  const files = [];
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (!SKIPPED_DIRS.has(name)) files.push(...sourcesUnder(full));
    } else if (SOURCE.test(name) && !isTest(name)) {
      files.push(full);
    }
  }
  return files;
}

function posix(path) {
  return path.split(sep).join("/");
}

function withoutExtension(path) {
  return path.replace(SOURCE, "");
}

function extensionOf(path) {
  return path.slice(path.lastIndexOf("."));
}

function folderEntries(packageDir, folder) {
  const files = sourcesUnder(join(packageDir, folder)).map((file) => posix(relative(packageDir, file)));
  if (files.length === 0) return [];
  const entries = [];
  for (const file of files.filter((f) => /\/index\.(ts|tsx)$/.test(f))) {
    entries.push([`./${file.slice(0, file.lastIndexOf("/"))}`, `./${file}`]);
  }
  const extensions = new Set(files.map(extensionOf));
  if (extensions.size === 1) {
    const [extension] = extensions;
    entries.push([`./${folder}/*`, `./${folder}/*${extension}`]);
    entries.push([`./${folder}/*.test`, null]);
  } else {
    for (const file of files) entries.push([`./${withoutExtension(file)}`, `./${file}`]);
  }
  return entries;
}

export function buildExports(packageDir) {
  const entries = [];
  for (const name of readdirSync(packageDir).sort()) {
    const full = join(packageDir, name);
    if (statSync(full).isDirectory()) {
      if (!SKIPPED_DIRS.has(name)) entries.push(...folderEntries(packageDir, name));
    } else if (SOURCE.test(name) && !isTest(name) && !SKIPPED_ROOT_FILES.has(name)) {
      if (/^index\.(ts|tsx)$/.test(name)) entries.push([".", `./${name}`]);
      entries.push([`./${withoutExtension(name)}`, `./${name}`]);
    } else if (ROOT_ASSETS.some((extension) => name.endsWith(extension))) {
      entries.push([`./${name}`, `./${name}`]);
    }
  }
  entries.push(["./package.json", "./package.json"]);
  return Object.fromEntries(entries);
}

function publishTarget(target) {
  if (target === "./package.json") return target;
  const built = target.replace(/^\.\//, "./dist/");
  if (!SOURCE.test(built)) return built;
  const file = withoutExtension(built);
  return { types: `${file}.d.ts`, default: `${file}.js` };
}

/** The exports map of the packed files, from the map of the source files. Test helpers are not in the package. */
export function buildPublishExports(exportsMap) {
  return Object.fromEntries(
    Object.entries(exportsMap)
      .filter(([key, target]) => target !== null && !key.includes("/testing/"))
      .map(([key, target]) => [key, publishTarget(target)]),
  );
}

function readPackage(packageDir) {
  return JSON.parse(readFileSync(join(packageDir, "package.json"), "utf8"));
}

/** Returns the packages whose exports maps differ from their source files. */
export function findStaleExports(root, packages = PACKAGES) {
  return packages.filter((dir) => {
    const pkg = readPackage(join(root, dir));
    const expected = buildExports(join(root, dir));
    return (
      JSON.stringify(pkg.exports) !== JSON.stringify(expected) ||
      JSON.stringify(pkg.publishConfig?.exports) !== JSON.stringify(buildPublishExports(expected))
    );
  });
}

/** Writes the exports map into each package.json, after "sideEffects", and the map of the packed files. */
export function writeExports(root, packages = PACKAGES) {
  for (const dir of packages) {
    const packageDir = join(root, dir);
    const pkg = readPackage(packageDir);
    const ordered = {};
    for (const [key, value] of Object.entries(pkg)) {
      if (key === "exports") continue;
      ordered[key] = value;
      if (key === "sideEffects") ordered.exports = buildExports(packageDir);
    }
    if (!ordered.exports) ordered.exports = buildExports(packageDir);
    ordered.publishConfig = { ...ordered.publishConfig, exports: buildPublishExports(ordered.exports) };
    writeFileSync(join(packageDir, "package.json"), `${JSON.stringify(ordered, null, 2)}\n`);
  }
}
