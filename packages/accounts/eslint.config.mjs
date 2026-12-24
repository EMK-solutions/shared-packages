import config from "../../eslint.base.mjs";

const anyWorkspacePackage = {
  regex: "^@emk/",
  message: "Only cli/ and __tests__/ import another workspace package, @emk/sql-tools. Import this package's own files by relative path.",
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
  restrictImports(["cli/**/*.{ts,tsx}"], [packagesExcept("node:|@emk/sql-tools/cli/", "cli/ imports only node: modules and the command of @emk/sql-tools."), outsideFolder]),
  restrictImports(
    ["cli/**/*.test.{ts,tsx}"],
    [packagesExcept("node:|@emk/sql-tools/cli/|vitest$", "Tests in cli/ import only node: modules, the command of @emk/sql-tools and vitest."), outsideFolder],
  ),
  restrictImports(
    ["__tests__/**/*.{ts,tsx}"],
    [
      packagesExcept(
        "node:|@emk/sql-tools/testing/|(pg|vitest)(/|$)",
        "Database tests import only pg, vitest, node: modules and the test helpers of @emk/sql-tools.",
      ),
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
