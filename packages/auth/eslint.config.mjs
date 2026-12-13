import config from "@emk/config-eslint/react.mjs";

const workspaceImports = {
  regex: "^@emk/(?!workflow-ui/(ui/|lib/|tailwind-preset$))",
  message: "auth uses only the ui/, lib/ and tailwind-preset modules of workflow-ui. Import this package's own files by relative path.",
};
const hostFrameworks = {
  regex: "^(@/|@repo/|(next|next-intl|react-router|react-router-dom|@tanstack/react-router|@tanstack/router-core)(/|$))",
  message: "auth has no framework, router or repository root import, so the website and the SPA can both use it.",
};
// `messages/` is also a folder of this package, so one level up is allowed for it.
const outsidePackage = {
  regex:
    "^((\\.\\./)+(lib|app|apps|components|packages|scripts|supabase|tests|types|auth|automation-engine|automation-logs|automation-worker|document-extraction|inbox|jobs-core|jobs-server|jobs-ui|llm-core|llm-providers|media-store|media-viewer|sdk-media-api|server-runtime|shared-contracts|workflow-contract|workflow-core|workflow-fixtures|workflow-server|workflow-ui)|(\\.\\./){2,}messages)/",
  message: "Do not import outside the package by relative path. Import another package by its name.",
};
const supabaseSsr = {
  regex: "^@supabase/ssr(/|$)",
  message: "Only browser/ and server/ create Supabase clients.",
};
const anySupabase = {
  regex: "^@supabase/",
  message: "Forms call the actions, never Supabase.",
};
const outsideCore = {
  regex: "^\\.\\./",
  message: "core/ imports only its own files.",
};
const anyPackage = {
  regex: "^[^.]",
  message: "core/ imports no package.",
};
const anyPackageButTestTools = {
  regex: "^(?!\\.|vitest$|@testing-library/)",
  message: "Tests in core/ import only the test tools.",
};

const everywhere = [workspaceImports, hostFrameworks, outsidePackage];

/** A later block replaces the rule of an earlier one, so each block lists all its patterns. */
function restrictImports(files, patterns) {
  return { files, rules: { "no-restricted-imports": ["error", { patterns }] } };
}

const eslintConfig = [
  ...config,
  restrictImports(["**/*.{ts,tsx}"], [...everywhere, supabaseSsr]),
  restrictImports(["browser/**/*.{ts,tsx}", "server/**/*.{ts,tsx}"], everywhere),
  restrictImports(["ui/**/*.{ts,tsx}"], [...everywhere, anySupabase]),
  restrictImports(["core/**/*.{ts,tsx}"], [anyPackage, outsideCore]),
  restrictImports(["core/**/*.test.{ts,tsx}"], [anyPackageButTestTools, outsideCore]),
  {
    files: ["actions/**/*.{ts,tsx}"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@supabase/*"],
              allowTypeImports: true,
              message: "actions/ receives a client. It imports only types from @supabase/supabase-js.",
            },
          ],
        },
      ],
    },
  },
];

export default eslintConfig;
