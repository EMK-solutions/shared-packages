import { defineConfig } from "vitest/config";

/** The tests that need stripe-mock. `pnpm test:stripe` in the root of the repository starts it and runs them. */
export default defineConfig({
  test: {
    include: ["__tests__/stripe/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
