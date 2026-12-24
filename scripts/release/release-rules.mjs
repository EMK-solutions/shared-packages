// The rules for a release tag. Reads no files and runs no commands.
const REPOSITORY = "https://github.com/EMK-solutions/shared-packages";
const TAG = /^(ui-kit|auth|app-nav|accounts|billing)-v((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))$/;
/** The packages that ask for the version of ui-kit in the repository. */
const NEEDS_UI_KIT = ["auth", "app-nav"];

/** @typedef {"ui-kit" | "auth" | "app-nav" | "accounts" | "billing"} PackageName */

/**
 * The package and the version of a tag such as `auth-v0.1.0`.
 * @param {string} tag
 * @returns {{ name: PackageName, version: string } | null}
 */
export function parseTag(tag) {
  const match = TAG.exec(tag);
  return match ? { name: match[1], version: match[2] } : null;
}

/**
 * Where an app installs a release from.
 * @param {{ name: PackageName, version: string }} release
 * @returns {string}
 */
export function releaseAddress({ name, version }) {
  return `${REPOSITORY}/releases/download/${name}-v${version}/emk-${name}-${version}.tgz`;
}

/**
 * How an app installs a release. app-nav does not work without ui-kit, so its command names both. The range of the
 * packed peer starts at the version of ui-kit in the repository, and `releaseErrors` checks that this one is released.
 * @param {{ name: PackageName, version: string }} release
 * @param {string} uiKitVersion
 * @returns {string}
 */
export function installCommand(release, uiKitVersion) {
  if (release.name !== "app-nav") return `pnpm add ${releaseAddress(release)}`;
  return ["pnpm add", releaseAddress({ name: "ui-kit", version: uiKitVersion }), releaseAddress(release)].join(" \\\n  ");
}

/**
 * The text under `## <version>`. Null without that heading.
 * @param {string} changelog
 * @param {string} version
 * @returns {string | null}
 */
export function changelogSection(changelog, version) {
  const lines = changelog.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trimEnd() === `## ${version}`);
  if (start === -1) return null;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line.startsWith("## "));
  return (end === -1 ? rest : rest.slice(0, end)).join("\n").trim();
}

/**
 * What is wrong with a release. An empty list means that it can go out.
 * @param {object} release
 * @param {string} release.tag
 * @param {Record<PackageName, string>} release.versions The version of each package.
 * @param {string} release.changelog The changelog of the package that the tag names.
 * @param {string[]} release.tags All tags of the repository.
 * @param {boolean} release.onMain Whether the commit is on `main`.
 * @returns {string[]}
 */
export function releaseErrors({ tag, versions, changelog, tags, onMain }) {
  const release = parseTag(tag);
  if (!release) return [`${tag} is no release tag. Use ui-kit-v<x.y.z>, auth-v<x.y.z>, app-nav-v<x.y.z>, accounts-v<x.y.z> or billing-v<x.y.z>.`];

  const { name, version } = release;
  const errors = [];
  if (versions[name] !== version) {
    errors.push(`${tag} does not match version ${versions[name]} in packages/${name}/package.json.`);
  }
  const section = changelogSection(changelog, version);
  if (section === null) errors.push(`packages/${name}/CHANGELOG.md has no section "## ${version}".`);
  if (section === "") errors.push(`The section "## ${version}" of packages/${name}/CHANGELOG.md is empty.`);
  if (!onMain) errors.push("The commit is not on main.");
  const uiKitTag = `ui-kit-v${versions["ui-kit"]}`;
  if (NEEDS_UI_KIT.includes(name) && !tags.includes(uiKitTag)) {
    errors.push(`${name} needs the release of ui-kit first: the tag ${uiKitTag} does not exist.`);
  }
  return errors;
}
