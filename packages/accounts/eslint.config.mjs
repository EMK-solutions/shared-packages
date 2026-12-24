import config from "../../eslint.base.mjs";

const anyWorkspacePackage = {
  regex: "^@emk/",
  message: "accounts imports no other workspace package. Import this package's own files by relative path.",
};
const hostFrameworks = {
  regex: "^(@/|@repo/|(react|react-dom|next|next-intl|react-router|react-router-dom|@tanstack/react-router|@tanstack/router-core)(/|$))",
  message: "accounts has no React, framework, router or repository root import, so any app and any script can use it.",
};
const anySupabase = {
  regex: "^@supabase/",
  message: "accounts has no Supabase client. The app reads the roles and passes them.",
};
// Going up may reach only a folder of this package. A path that goes down and up again could hide where it ends.
function outsidePackage(folders) {
  return {
    regex: `^(\\.\\./)+(?!\\.\\./|(${folders.join("|")})(/|$))|(^|/)[^./][^/]*/(.*/)?\\.\\.(/|$)`,
    message: "Do not import outside the package by relative path.",
  };
}
const outsideFolder = {
  regex: "(^|/)\\.\\.(/|$)",
  message: "core/ and cli/ import only files of their own folder.",
};
const anyPackage = {
  regex: "^[^.]",
  message: "core/ imports no package.",
};

/** Refuses every package that the expression does not name. */
function packagesExcept(allowed, message) {
  return { regex: `^(?!\\.|${allowed})`, message };
}

const FOLDERS = ["core", "cli", "__tests__"];
const everywhere = [hostFrameworks, anyWorkspacePackage, anySupabase];

/** A later block replaces the rule of an earlier one, so each block lists all its patterns. */
function restrictImports(files, patterns) {
  return { files, rules: { "no-restricted-imports": ["error", { patterns }] } };
}

const eslintConfig = [
  ...config,
  restrictImports(["**/*.{ts,tsx}"], [...everywhere, outsidePackage(FOLDERS)]),
  restrictImports(["core/**/*.{ts,tsx}"], [anyPackage, outsideFolder]),
  restrictImports(["core/**/*.test.{ts,tsx}"], [packagesExcept("vitest$", "Tests in core/ import only vitest."), outsideFolder]),
  restrictImports(["cli/**/*.{ts,tsx}"], [packagesExcept("node:", "cli/ imports only node: modules."), outsideFolder]),
  restrictImports(
    ["cli/**/*.test.{ts,tsx}"],
    [packagesExcept("node:|vitest$", "Tests in cli/ import only node: modules and vitest."), outsideFolder],
  ),
  restrictImports(
    ["__tests__/**/*.{ts,tsx}"],
    [
      packagesExcept("node:|(pg|vitest)(/|$)", "Database tests import only pg, vitest and node: modules."),
      outsidePackage([...FOLDERS, "database", "testing"]),
    ],
  ),
  {
    // The rules above read only static imports.
    files: ["{core,cli}/**/*.{ts,tsx}"],
    ignores: ["**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        { selector: "ImportExpression", message: "Use a static import, so the import rules of this package apply." },
      ],
    },
  },
];

export default eslintConfig;
