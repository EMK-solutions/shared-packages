import config from "../../eslint.base.mjs";

const outsideFolder = {
  regex: "(^|/)\\.\\.(/|$)",
  message: "A folder imports only its own files.",
};

/** Refuses every package that the expression does not name, also every workspace package. */
function packagesExcept(allowed, message) {
  return { regex: `^(?!\\.|${allowed})`, message };
}

/** A later block replaces the rule of an earlier one, so each block lists all its patterns. */
function restrictImports(files, patterns) {
  return { files, rules: { "no-restricted-imports": ["error", { patterns }] } };
}

const eslintConfig = [
  ...config,
  restrictImports(["cli/**/*.ts"], [packagesExcept("node:", "cli/ imports only node: modules, because apps get it without its packages."), outsideFolder]),
  restrictImports(["cli/**/*.test.ts"], [packagesExcept("node:|vitest$", "Tests in cli/ import only node: modules and vitest."), outsideFolder]),
  restrictImports(["testing/**/*.ts"], [packagesExcept("node:|pg$", "testing/ imports only pg and node: modules."), outsideFolder]),
  {
    // The rules above read only static imports.
    files: ["cli/**/*.ts"],
    ignores: ["**/*.test.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        { selector: "ImportExpression", message: "Use a static import, so the import rules of this package apply." },
      ],
    },
  },
];

export default eslintConfig;
