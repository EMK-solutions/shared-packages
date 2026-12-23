import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

function sizeLimit(files, max) {
  return { files, rules: { "max-lines": ["error", { max, skipBlankLines: true, skipComments: true }] } };
}

/** The rules of the whole repository. Each package adds its import rules in its own config. */
const eslintConfig = [
  { ignores: ["**/dist/**", "**/node_modules/**", "**/release/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
  {
    rules: {
      // TypeScript finds undefined names.
      "no-undef": "off",
      // A leading underscore marks a name that is unused on purpose, e.g. a field left out of a rest copy.
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
          destructuredArrayIgnorePattern: "^_",
          ignoreRestSiblings: true,
        },
      ],
    },
  },
  sizeLimit(["**/*.ts"], 200),
  sizeLimit(["**/*.tsx"], 300),
  { files: ["**/*.test.*"], rules: { "max-lines": "off" } },
];

export default eslintConfig;
