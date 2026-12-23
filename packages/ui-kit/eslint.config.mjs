import config from "@emk/config-eslint/react.mjs";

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
              regex: "^(@emk/|@supabase/|use-intl(/|$))",
              message: "ui-kit knows no sign-in, workflows or texts. Import this package's own files by relative path.",
            },
            {
              regex: "^(@/|@repo/|(next|next-intl|react-router|react-router-dom|@tanstack/react-router|@tanstack/router-core)(/|$))",
              message: "ui-kit has no framework, router or repository root import, so any React app can use it.",
            },
            {
              // The folders are one level deep, so one level up reaches only another folder of this package.
              regex: "^(\\.\\./(?!(lib|ui)/)|\\.{1,2}/(.*/)?\\.\\.(/|$))",
              message: "Do not import outside the package by relative path.",
            },
          ],
        },
      ],
    },
  },
];

export default eslintConfig;
