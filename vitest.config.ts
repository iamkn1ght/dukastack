import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

/**
 * Root Vitest configuration.
 *
 * Domain packages are pure TypeScript with zero runtime dependencies, so Vitest's
 * esbuild transform runs them directly with no separate build step. Workspace
 * imports (`@dukastack/*`) are aliased straight to source so tests always exercise
 * the latest code without waiting on `tsc --build`. Coverage is gated in CI to keep
 * the critical payment/reconciliation paths honest.
 */
const pkg = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@dukastack/core": pkg("./packages/core/src/index.ts"),
      "@dukastack/payments": pkg("./packages/payments/src/index.ts"),
      "@dukastack/catalog": pkg("./packages/catalog/src/index.ts"),
      "@dukastack/reconciliation": pkg("./packages/reconciliation/src/index.ts"),
      "@dukastack/comms": pkg("./packages/comms/src/index.ts"),
      "@dukastack/postgres": pkg("./packages/postgres/src/index.ts"),
      "@dukastack/sdk": pkg("./packages/sdk/src/index.ts"),
    },
  },
  test: {
    globals: false,
    environment: "node",
    // Single worker thread keeps memory flat on constrained CI/sandbox hosts.
    pool: "threads",
    poolOptions: { threads: { singleThread: true } },
    include: ["packages/**/test/**/*.test.ts", "apps/**/test/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reports: ["text", "html", "lcov"],
      include: ["packages/*/src/**/*.ts"],
      exclude: ["**/index.ts", "**/*.types.ts", "**/types.ts"],
      thresholds: {
        // The money-touching packages carry the strictest gate.
        "packages/payments/src/**": { statements: 85, branches: 80, functions: 85, lines: 85 },
        "packages/reconciliation/src/**": {
          statements: 80,
          branches: 75,
          functions: 80,
          lines: 80,
        },
      },
    },
  },
});
