import config from "../../eslint.base.mjs";

const anyWorkspacePackage = {
  regex: "^@emk/",
  message: "Only cli/ and __tests__/ import another workspace package, @emk/sql-tools. Import this package's own files by relative path.",
};
const hostFrameworks = {
  regex: "^(@/|@repo/|(next|next-intl|react-router|react-router-dom|@tanstack/react-router|@tanstack/router-core)(/|$))",
  message: "billing has no framework, router or repository root import, so any app can use it.",
};
const anySupabase = {
  regex: "^@supabase/",
  message: "billing has no Supabase client. The app passes its own.",
};
// Going up may reach only a folder of this package. A path that goes down and up again could hide where it ends.
function outsidePackage(folders) {
  return {
    regex: `^(\\.\\./)+(?!\\.\\./|(${folders.join("|")})(/|$))|(^|/)[^./][^/]*/(.*/)?\\.\\.(/|$)`,
    message: "This folder does not import from there. See the rules in AGENTS.md.",
  };
}
const outsideFolder = {
  regex: "(^|/)\\.\\.(/|$)",
  message: "This folder imports only its own files.",
};

/** Refuses every package that the expression does not name. */
function packagesExcept(allowed, message) {
  return { regex: `^(?!\\.|${allowed})`, message };
}
const noPackage = {
  regex: "^[^.]",
  message: "core/, server/ and messages/ import no package.",
};
const testTools = "vitest$|@testing-library/";

const FOLDERS = ["core", "cli", "messages", "server", "stripe", "ui", "__tests__"];
const everywhere = [hostFrameworks, anyWorkspacePackage, anySupabase];

/** A later block replaces the rule of an earlier one, so each block lists all its patterns. */
function restrictImports(files, patterns) {
  return { files, rules: { "no-restricted-imports": ["error", { patterns }] } };
}

/** The rule of a folder, and that of its tests, which may also import the test tools. */
function restrictFolder(folder, packages, elsewhere) {
  const tests = packagesExcept(packages ? `${packages}|${testTools}` : testTools, `Tests in ${folder}/ import no other package.`);
  return [
    restrictImports([`${folder}/**/*.{ts,tsx}`], [
      packages ? packagesExcept(packages, `${folder}/ imports no other package.`) : noPackage,
      elsewhere,
    ]),
    restrictImports([`${folder}/**/*.test.{ts,tsx}`], [tests, elsewhere]),
  ];
}

const eslintConfig = [
  ...config,
  restrictImports(["**/*.{ts,tsx}"], [...everywhere, outsidePackage(FOLDERS)]),
  ...restrictFolder("core", null, outsideFolder),
  ...restrictFolder("messages", null, outsideFolder),
  ...restrictFolder("server", null, outsidePackage(["core"])),
  // The only folder with a payment service. An app without payments does not install `stripe`.
  ...restrictFolder("stripe", "stripe$", outsidePackage(["core", "server"])),
  ...restrictFolder("cli", "node:|@emk/sql-tools/cli/", outsideFolder),
  restrictImports(["ui/**/*.{ts,tsx}"], [packagesExcept("(react|use-intl)(/|$)", "ui/ imports only react and use-intl."), outsidePackage(["core", "ui"])]),
  // The tests show the real texts.
  restrictImports(
    ["ui/**/*.test.{ts,tsx}", "ui/testing/**/*.{ts,tsx}"],
    [packagesExcept(`(react|use-intl)(/|$)|${testTools}`, "Tests in ui/ import no other package."), outsidePackage(["core", "ui", "messages"])],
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
    files: ["{core,cli,messages,server,stripe,ui}/**/*.{ts,tsx}"],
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
