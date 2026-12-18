import { defineConfig } from 'vitest/config';

// Single test configuration for the whole monorepo.
// Tests live next to each package in a "tests" folder; coverage only measures source code.
export default defineConfig({
  test: {
    include: ['packages/*/tests/**/*.test.ts', 'services/*/tests/**/*.test.ts'],
    // Allows the pipeline to pass before the first tests are written
    passWithNoTests: true,
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**/*.ts', 'services/*/src/**/*.ts'],
      // Entry points only wire things together (start, stop); their logic lives in tested modules.
      // The test helpers of the shared package are tooling for the tests, not production code.
      exclude: ['services/*/src/server.ts', 'packages/shared/src/testing.ts'],
      // "text" for the terminal, "lcov" for SonarQube Cloud
      reporter: ['text', 'lcov'],
      reportsDirectory: 'coverage',
      // Quality indicator 2: below 80 %, the tests fail, locally as in the pipeline.
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
});
