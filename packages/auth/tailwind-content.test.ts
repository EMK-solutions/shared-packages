import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { authUiContent } from "./tailwind-content";

describe("authUiContent", () => {
  it("points at this package's forms and skips node_modules", () => {
    expect(authUiContent[0]).toMatch(/packages\/auth\/ui\/\*\*\/\*\.\{ts,tsx\}$/);
    expect(authUiContent).toContain("!**/node_modules/**");
  });

  it("lists the two workflow-ui controls the forms use, and both files exist", () => {
    const controls = authUiContent.filter((entry) => entry.includes("packages/workflow-ui/"));
    expect(controls.map((file) => file.slice(file.lastIndexOf("/") + 1))).toEqual(["button.tsx", "input.tsx"]);
    for (const file of controls) {
      expect(existsSync(file)).toBe(true);
    }
  });
});
