import { defineConfig } from "tsdown";

/** Builds `dist/` for the package file. The packages of this repository use the source, apps the built files. */
export default defineConfig({
  entry: ["{core,cli}/*.ts", "!**/*.test.*"],
  format: "esm",
  platform: "node",
  // Without it, the files for Node end in .mjs, and the exports map and `bin` name .js files.
  fixedExtension: false,
  target: "es2022",
  // One output file per source file, as the exports map expects.
  unbundle: true,
  // Keeps the folder in the path of each file, also while only one folder has files.
  root: ".",
  dts: true,
  clean: true,
  copy: ["sql"],
  // Copies no other package into dist/. An import that is not a dependency or a peer fails the build.
  deps: { onlyBundle: [] },
});
