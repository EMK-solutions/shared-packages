import { defineConfig } from "tsdown";

/** Builds `dist/` for the package file. The packages of this repository use the source, apps the built files. */
export default defineConfig({
  entry: ["{actions,browser,core,messages,server,ui}/*.{ts,tsx}", "!**/*.test.*"],
  format: "esm",
  platform: "neutral",
  target: "es2022",
  // One output file per source file, so each keeps its own "use client".
  unbundle: true,
  dts: true,
  clean: true,
  copy: ["*.css"],
  // Copies no other package into dist/. An import that is not a dependency or a peer fails the build.
  deps: { onlyBundle: [] },
  // The warning says that "use client" gets lost. It stays: `pnpm test:packages` checks the packed files.
  inputOptions: { checks: { moduleLevelDirective: false } },
});
