import path from "node:path";
import { fileURLToPath } from "node:url";
import { workflowUiPrimitivesContent } from "@emk/workflow-ui/tailwind-preset";

const packageDir = path.dirname(fileURLToPath(import.meta.url));

/** Source globs for the forms and the controls they use; hosts add them to their Tailwind `content`. */
export const authUiContent = [
  `${packageDir.split(path.sep).join("/")}/ui/**/*.{ts,tsx}`,
  ...workflowUiPrimitivesContent(["button", "input"]),
  "!**/node_modules/**",
];
