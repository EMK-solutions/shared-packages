#!/usr/bin/env node
// Checks the checked-out commit against a release tag, and writes the notes of the release.
// Usage: node scripts/release/check-release.mjs <tag> --notes <file>
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { changelogSection, installCommand, parseTag, releaseErrors } from "./release-rules.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (...parts) => readFileSync(path.join(root, ...parts), "utf8");
const versionOf = (name) => JSON.parse(read("packages", name, "package.json")).version;

const { positionals, values } = parseArgs({ allowPositionals: true, options: { notes: { type: "string" } } });
const [tag] = positionals;
if (positionals.length !== 1 || !values.notes) {
  console.error("Usage: node scripts/release/check-release.mjs <tag> --notes <file>");
  process.exit(1);
}

/** Runs git. A status that is not in `allowed` is a failure of the check itself. */
function git(args, allowed = [0]) {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  if (!allowed.includes(result.status)) throw new Error(`git ${args.join(" ")} failed\n${result.stderr ?? result.error}`);
  return result;
}

/** A clone knows `main` of GitHub as `origin/main`. Its own `main` can hold commits that nobody has reviewed. */
function isOnMain() {
  const hasRemote = git(["rev-parse", "--verify", "--quiet", "refs/remotes/origin/main"], [0, 1]).status === 0;
  const main = hasRemote ? "refs/remotes/origin/main" : "refs/heads/main";
  return git(["merge-base", "--is-ancestor", "HEAD", main], [0, 1]).status === 0;
}

const release = parseTag(tag);
const changelog = release ? read("packages", release.name, "CHANGELOG.md") : "";
const errors = releaseErrors({
  tag,
  versions: {
    "ui-kit": versionOf("ui-kit"),
    auth: versionOf("auth"),
    "app-nav": versionOf("app-nav"),
    accounts: versionOf("accounts"),
    billing: versionOf("billing"),
  },
  changelog,
  tags: git(["tag", "--list"]).stdout.split(/\r?\n/).filter(Boolean),
  onMain: isOnMain(),
});
if (errors.length > 0) {
  for (const error of errors) console.error(error);
  process.exit(1);
}

const notes = `${changelogSection(changelog, release.version)}\n\n## Install\n\n\`\`\`bash\n${installCommand(release, versionOf("ui-kit"))}\n\`\`\`\n`;
mkdirSync(path.dirname(path.resolve(values.notes)), { recursive: true });
writeFileSync(values.notes, notes);
console.log(`${tag} is ready. The notes are in ${values.notes}.`);
