import { defineConfig } from "vitest/config";

/** The tests that need a database. `pnpm test:db` in the root of the repository starts one and runs them. */
export default defineConfig({
  test: {
    include: ["__tests__/database/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
