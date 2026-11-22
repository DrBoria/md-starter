import { defineConfig } from 'vitest/config';

// The code-diff tests travel with the section:
//   CodeDiff/tests/model/** — pure logic (diff, connections, marks, geometry).
//   CodeDiff/tests/view/**  — the React board + controller, in jsdom.
export default defineConfig({
  test: {
    include: ['default/data-display/CodeDiff/tests/**/*.test.{ts,tsx}'],
    environment: 'node',
    setupFiles: ['default/data-display/CodeDiff/tests/view/setup.ts'],
    testTimeout: 30000,
    hookTimeout: 30000,
  },
});
