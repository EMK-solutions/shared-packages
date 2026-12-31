import { defineConfig } from "tsdown";

/** Builds `dist/` for the package file. The packages of this repository use the source, apps the built files. */
export default defineConfig({
  entry: ["{cli,core,messages,server,stripe,ui}/*.{ts,tsx}", "!**/*.test.*"],
  format: "esm",
  platform: "node",
  // Without it, the files for Node end in .mjs, and the exports map and `bin` name .js files.
  fixedExtension: false,
  target: "es2022",
  // One output file per source file, so each keeps its own "use client".
  unbundle: true,
  // Keeps the folder in the path of each file, also while only one folder has files.
  root: ".",
  dts: true,
  clean: true,
  copy: ["sql", "*.css"],
  // Copies no installed package into dist/. An import that is not a dependency or a peer fails the build. The shared
  // command of @emk/sql-tools is source of this workspace, so it is built like the files here.
  deps: { onlyBundle: [] },
  // The warning says that "use client" gets lost. It stays: `pnpm test:packages` checks the packed files.
  inputOptions: { checks: { moduleLevelDirective: false } },
});
