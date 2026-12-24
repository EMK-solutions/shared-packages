import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { packageErrors } from "./package-errors.mjs";

let root = "";

function write(files: Record<string, string>): void {
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  }
}

function errors(): string[] {
  return packageErrors(path.join(root, "source"), path.join(root, "installed"));
}

const CORRECT_PACKAGE = {
  dependencies: { clsx: "^2.1.1" },
  peerDependencies: { "@emk/ui-kit": "^0.1.0" },
  devDependencies: { "@emk/config-eslint": "workspace:*" },
  exports: {
    "./core/*": { types: "./dist/core/*.d.ts", default: "./dist/core/*.js" },
    "./styles.css": "./dist/styles.css",
    "./package.json": "./package.json",
  },
};

function writePackage(changes: Record<string, unknown> = {}): void {
  write({ "installed/package.json": JSON.stringify({ ...CORRECT_PACKAGE, ...changes }) });
}

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "package-errors-"));
  write({
    "source/core/a.ts": "export {};",
    "source/core/a.test.ts": "",
    "source/ui/card.tsx": '"use client";\n',
    "source/ui/testing/render.tsx": "",
    "source/tsdown.config.ts": "",
    "source/dist/old.ts": "",
    "source/node_modules/x/index.ts": "",
    "installed/dist/core/a.js": "export {};",
    "installed/dist/core/a.d.ts": "export {};",
    "installed/dist/ui/card.js": '"use client";\n',
    "installed/dist/ui/card.d.ts": "",
    "installed/node_modules/x/index.ts": "",
  });
  writePackage();
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("packageErrors", () => {
  it("accepts a correct package", () => {
    expect(errors()).toEqual([]);
  });

  it("finds a module without its JavaScript or its types", () => {
    write({ "source/core/b.ts": "" });
    expect(errors()).toEqual(["dist/core/b.js is missing", "dist/core/b.d.ts is missing"]);
  });

  it('finds a file that lost its "use client"', () => {
    write({ "installed/dist/ui/card.js": 'import "react";\n"use client";' });
    expect(errors()).toEqual(['dist/ui/card.js lost its "use client"']);
  });

  it.each(["dist/core/a.test.js", "dist/ui/testing/render.js", "dist/core/a.ts", "core/a.ts", "dist/node_modules/x/index.js"])("finds %s in the package", (file) => {
    write({ [`installed/${file}`]: "" });
    expect(errors()).toEqual([`${file} does not belong in the package`]);
  });

  describe("with SQL files", () => {
    beforeEach(() => {
      write({ "source/sql/0001_a.sql": "select 1;\n", "installed/dist/sql/0001_a.sql": "select 1;\n" });
    });

    it("accepts equal files", () => {
      expect(errors()).toEqual([]);
    });

    it("finds a missing file", () => {
      write({ "source/sql/0002_b.sql": "select 2;\n" });
      expect(errors()).toEqual(["dist/sql/0002_b.sql is missing"]);
    });

    it.each([
      ["another text", "select 2;\n"],
      ["Windows line ends", "select 1;\r\n"],
    ])("finds a file with %s", (_name, content) => {
      write({ "installed/dist/sql/0001_a.sql": content });
      expect(errors()).toEqual(["dist/sql/0001_a.sql differs from sql/0001_a.sql"]);
    });
  });

  it("accepts a package without SQL files", () => {
    expect(existsSync(path.join(root, "source/sql"))).toBe(false);
    expect(errors()).toEqual([]);
  });

  it.each(["dependencies", "peerDependencies"])("finds a workspace range in %s", (field) => {
    writePackage({ [field]: { "@emk/ui-kit": "workspace:^" } });
    expect(errors()).toEqual([`${field} has @emk/ui-kit as workspace:^`]);
  });

  it("finds an export of a source file", () => {
    writePackage({ exports: { "./core/*": "./core/*.ts", "./ui/*": { types: "./ui/*.tsx", default: "./dist/ui/*.js" } } });
    expect(errors()).toEqual([
      'exports "./core/*" points at ./core/*.ts, outside dist/',
      'exports "./ui/*" points at ./ui/*.tsx, outside dist/',
    ]);
  });
});
