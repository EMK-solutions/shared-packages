import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

/** `@emk/ui-kit` is an optional peer, so this stands for an app that did not install it. */
const { notInstalled } = vi.hoisted(() => ({
  notInstalled: (): never => {
    throw new Error("@emk/ui-kit is not installed");
  },
}));
vi.mock("@emk/ui-kit/ui/button", notInstalled);
vi.mock("@emk/ui-kit/ui/input", notInstalled);
vi.mock("@emk/ui-kit/lib/utils", notInstalled);

const LOGIC_FOLDERS = ["actions", "browser", "core", "messages", "server"];

function modulesOf(folder: string): string[] {
  return readdirSync(path.join(import.meta.dirname, folder))
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"))
    .map((file) => `./${folder}/${file}`);
}

describe("without @emk/ui-kit", () => {
  it.each(LOGIC_FOLDERS)("every module in %s loads", async (folder) => {
    const modules = modulesOf(folder);
    expect(modules).not.toEqual([]);
    for (const file of modules) {
      await expect(import(file), file).resolves.toBeDefined();
    }
  });

  it("the forms do not load, so the mocks above work", async () => {
    await expect(import("./ui/log-in-form")).rejects.toMatchObject({
      cause: { message: "@emk/ui-kit is not installed" },
    });
  });
});
