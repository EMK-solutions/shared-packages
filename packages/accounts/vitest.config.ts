import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["**/*.test.{ts,tsx}"],
    // The tests in __tests__/ need a database. `test:db` runs them.
    exclude: ["**/node_modules/**", "__tests__/**"],
  },
});
