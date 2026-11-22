import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

// The code-diff tests travel with the section:
//   CodeDiff/tests/model/** — pure logic (diff, connections, marks, geometry).
//   CodeDiff/tests/view/**  — the React board + controller, in jsdom.
export default defineConfig({
  // Mirrors `vite.config.ts`: the package's own `@md/sections/*` subpaths
  // resolve to this package's source, so internal imports need no `../`.
  resolve: {
    alias: { '@md/sections': rootDir },
  },
  test: {
    include: ['default/data-display/CodeDiff/tests/**/*.test.{ts,tsx}'],
    environment: 'node',
    setupFiles: ['default/data-display/CodeDiff/tests/view/setup.ts'],
    testTimeout: 30000,
    hookTimeout: 30000,
  },
});
