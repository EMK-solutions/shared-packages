#!/usr/bin/env node
// Compares the SQL of the packages with every release tag of this clone. A released file never changes.
// Usage: node scripts/release/check-released-sql.mjs
import { spawnSync } from "node:child_process";
import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { changedReleasedSql } from "./released-sql.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const RELEASE_TAG = /^(.+)-v\d/;

function git(...args) {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  if (result.status !== 0) throw new Error(`git ${args.join(" ")} failed\n${result.stderr ?? result.error}`);
  return result.stdout;
}

/** The SQL files of the package that the tag names, as they are in the tag. */
function readRelease(tag) {
  const folder = `packages/${RELEASE_TAG.exec(tag)[1]}/sql/`;
  const names = git("ls-tree", "-z", "--name-only", `refs/tags/${tag}`, folder).split("\0");
  const files = names.filter((name) => name.endsWith(".sql")).map((name) => [name, git("show", `refs/tags/${tag}:${name}`)]);
  return { tag, files: Object.fromEntries(files) };
}

function readPresent() {
  const files = globSync("packages/*/sql/*.sql", { cwd: root }).map((file) => file.replaceAll("\\", "/"));
  return Object.fromEntries(files.map((file) => [file, readFileSync(path.join(root, file), "utf8")]));
}

// A shallow clone can lack release tags. Their files would then look new.
if (git("rev-parse", "--is-shallow-repository").trim() !== "false") {
  console.error("This clone is shallow and does not have all releases. Run: git fetch --unshallow --tags");
  process.exit(1);
}

const tags = git("tag", "--list").split(/\r?\n/).filter((tag) => RELEASE_TAG.test(tag));
const releases = tags.map(readRelease).filter(({ files }) => Object.keys(files).length > 0);
const lines = changedReleasedSql(releases, readPresent());
for (const line of lines) console.error(line);
if (lines.length > 0) process.exitCode = 1;
else if (releases.length === 0) console.log("There is no release with SQL yet.");
else console.log(`The SQL is the same as in ${releases.map(({ tag }) => tag).join(", ")}.`);
