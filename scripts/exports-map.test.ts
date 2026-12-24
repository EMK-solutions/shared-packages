import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildExports, buildPublishExports, findStaleExports, writeExports } from "./exports-map.mjs";

let root = "";

function makePackage(files: string[]): string {
  root = mkdtempSync(path.join(tmpdir(), "exports-map-"));
  for (const file of files) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), "export {};\n");
  }
  return root;
}

afterEach(() => {
  if (root) rmSync(root, { recursive: true, force: true });
  root = "";
});

describe("buildExports", () => {
  it("uses one pattern for a folder whose sources share an extension, and hides its tests", () => {
    const exports = buildExports(makePackage(["core/a.ts", "core/nested/b.ts", "core/a.test.ts"]));
    expect(exports["./core/*"]).toBe("./core/*.ts");
    expect(exports["./core/*.test"]).toBeNull();
    expect(Object.keys(exports)).not.toContain("./core/a");
  });

  it("lists each file of a folder that mixes .ts and .tsx, without tests", () => {
    const exports = buildExports(makePackage(["views/Card.tsx", "views/card-model.ts", "views/Card.test.tsx"]));
    expect(exports["./views/Card"]).toBe("./views/Card.tsx");
    expect(exports["./views/card-model"]).toBe("./views/card-model.ts");
    expect(Object.keys(exports)).not.toContain("./views/Card.test");
    expect(Object.keys(exports)).not.toContain("./views/*");
  });

  it("answers a folder name with its index file and exports root sources and stylesheets", () => {
    const exports = buildExports(
      makePackage(["views/index.ts", "views/Card.tsx", "preset.ts", "styles.css", "vitest.config.ts", "eslint.config.mjs", "tsdown.config.ts"]),
    );
    expect(exports["./views"]).toBe("./views/index.ts");
    expect(exports["./preset"]).toBe("./preset.ts");
    expect(exports["./styles.css"]).toBe("./styles.css");
    expect(Object.keys(exports)).not.toContain("./vitest.config");
    expect(Object.keys(exports)).not.toContain("./tsdown.config");
    expect(exports["./package.json"]).toBe("./package.json");
  });

  it("answers the package name with a root index file", () => {
    const exports = buildExports(makePackage(["index.ts", "runner.ts"]));
    expect(exports["."]).toBe("./index.ts");
    expect(exports["./runner"]).toBe("./runner.ts");
  });
});

describe("buildPublishExports", () => {
  it("points at the built JavaScript and types, with the types first", () => {
    const published = buildPublishExports({
      "./core/*": "./core/*.ts",
      "./messages": "./messages/index.ts",
      "./ui/card": "./ui/card.tsx",
    });
    expect(published).toEqual({
      "./core/*": { types: "./dist/core/*.d.ts", default: "./dist/core/*.js" },
      "./messages": { types: "./dist/messages/index.d.ts", default: "./dist/messages/index.js" },
      "./ui/card": { types: "./dist/ui/card.d.ts", default: "./dist/ui/card.js" },
    });
    expect(Object.keys(published["./ui/card"])).toEqual(["types", "default"]);
  });

  it("points at the copy of a stylesheet, and leaves package.json in place", () => {
    expect(buildPublishExports({ "./styles.css": "./styles.css", "./package.json": "./package.json" })).toEqual({
      "./styles.css": "./dist/styles.css",
      "./package.json": "./package.json",
    });
  });

  it("leaves out hidden files and test helpers", () => {
    expect(buildPublishExports({ "./core/*.test": null, "./ui/testing/render": "./ui/testing/render.tsx" })).toEqual({});
  });
});

describe("the maps in package.json", () => {
  const AUTH = "packages/auth";
  const UI_KIT = "packages/ui-kit";
  const both = [AUTH, UI_KIT];

  function makeRepository(): string {
    const dir = makePackage([`${AUTH}/core/a.ts`, `${UI_KIT}/lib/a.ts`]);
    writePackage(AUTH, { name: "auth", sideEffects: false, publishConfig: { access: "public" } });
    writePackage(UI_KIT, { name: "ui-kit", sideEffects: false });
    return dir;
  }

  function writePackage(dir: string, content: object): void {
    writeFileSync(path.join(root, dir, "package.json"), JSON.stringify(content));
  }

  function readPackage(dir: string): { publishConfig?: Record<string, unknown> } {
    return JSON.parse(readFileSync(path.join(root, dir, "package.json"), "utf8"));
  }

  it("writes the map of the packed files into each package, and keeps its other publish settings", () => {
    const dir = makeRepository();
    expect(findStaleExports(dir, both)).toEqual(both);
    writeExports(dir, both);
    expect(findStaleExports(dir, both)).toEqual([]);
    expect(readPackage(AUTH).publishConfig).toEqual({
      access: "public",
      exports: {
        "./core/*": { types: "./dist/core/*.d.ts", default: "./dist/core/*.js" },
        "./package.json": "./package.json",
      },
    });
    expect(readPackage(UI_KIT).publishConfig).toEqual({
      exports: {
        "./lib/*": { types: "./dist/lib/*.d.ts", default: "./dist/lib/*.js" },
        "./package.json": "./package.json",
      },
    });
  });

  it("finds an old map of the packed files", () => {
    const dir = makeRepository();
    writeExports(dir, both);
    writePackage(AUTH, { ...readPackage(AUTH), publishConfig: { exports: { "./core/*": "./core/*.ts" } } });
    expect(findStaleExports(dir, both)).toEqual([AUTH]);
  });
});
