import { readFileSync } from "node:fs";
import path from "node:path";
import tailwindcss from "@tailwindcss/postcss";
import postcss from "postcss";
import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "..");
const THEME = '@import "../packages/ui-kit/theme.css";';
const AUTH_STYLES = '@import "../packages/auth/styles.css";';

/** Compiles the stylesheet of an app with these imports. Tailwind finds classes only where a package names them. */
async function compile(...imports: string[]): Promise<string> {
  const css = ['@import "tailwindcss" source(none);', ...imports].join("\n");
  const result = await postcss([tailwindcss({ optimize: false })]).process(css, { from: path.join(root, "scripts/app.css") });
  return result.css;
}

/** The selector of a class as Tailwind writes it, without what may follow, such as `::placeholder`. */
function selector(className: string): string {
  return `.${className.replace(/[^\w-]/g, (char) => `\\${char}`)}`;
}

/** The classes the CSS does not have. A short list reads better in a failure than the whole CSS. */
function missing(css: string, classNames: string[]): string[] {
  return classNames.filter((className) => ![" {", ":"].some((next) => css.includes(`${selector(className)}${next}`)));
}

describe("the stylesheets of the packages", () => {
  it("the theme and the auth stylesheet bring the classes of the forms and the controls", async () => {
    const css = await compile(THEME, AUTH_STYLES);
    // ui/ of auth, then the button and the input
    expect(missing(css, ["gap-1.5", "bg-primary", "file:text-sm"])).toEqual([]);
  }, 30_000);

  it("the theme alone brings the classes of its controls", async () => {
    const css = await compile(THEME);
    // the button, then the input
    expect(missing(css, ["bg-primary", "file:text-sm"])).toEqual([]);
  }, 30_000);

  it("the theme sets variables only", () => {
    const theme = postcss.parse(readFileSync(path.join(root, "packages/ui-kit/theme.css"), "utf8"));
    const selectors = new Set<string>();
    const properties: string[] = [];
    theme.walkRules((rule) => void selectors.add(rule.selector));
    theme.walkDecls(({ prop }) => void properties.push(prop));
    expect([...selectors].sort()).toEqual([".dark", ":root"]);
    expect(properties.length).toBeGreaterThan(0);
    expect(properties.filter((prop) => !prop.startsWith("--"))).toEqual([]);
  });
});
