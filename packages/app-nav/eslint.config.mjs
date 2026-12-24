import config from "../../eslint.base.mjs";

const HOST_MESSAGE = "The panel has no sign-in, translation, framework or router import. The app passes its texts, link, path and data.";

const eslintConfig = [
  ...config,
  {
    files: ["**/*.ts", "**/*.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(@/|@repo/|@supabase/|@tanstack/|(next|next-auth|next-intl|use-intl|react-intl|react-i18next|react-router|react-router-dom|wouter)(/|$))",
              message: HOST_MESSAGE,
            },
            {
              regex: "^@emk/(?!ui-kit/(ui|lib)/)",
              message: "The panel uses only the ui/ and lib/ modules of ui-kit. Import this package's own files by relative path.",
            },
            {
              // The folders are one level deep, so one level up reaches only another folder of this package.
              regex: "^(\\.\\./(?!(hooks|panel|ui)/)|\\.{1,2}/(.*/)?\\.\\.(/|$))",
              message: "Do not import outside the package by relative path.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["ui/**/*.{ts,tsx}", "hooks/**/*.{ts,tsx}"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        { patterns: [{ regex: "^\\.\\./panel/", message: "ui/ and hooks/ know nothing about the panel that is built on them." }] },
      ],
    },
  },
];

export default eslintConfig;
