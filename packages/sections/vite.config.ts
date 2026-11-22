import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vite';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

/**
 * One entry per public subpath declared in package.json `exports`.
 * Entry name MUST match the kebab-case subpath (`@md/sections/<name>`).
 */
const libEntries: Record<string, string> = {
  'not-found-section': 'default/feedback/NotFoundSection/index.tsx',
  'hamburger-menu': 'default/navigation/HamburgerMenu/index.tsx',
  // code-diff: the contract-aware SECTION, the pure model helpers, and the
  // types-only interface entry (mirrors the original package's three subpaths).
  'code-diff': 'default/data-display/CodeDiff/CodeDiff.tsx',
  'code-diff-model': 'default/data-display/CodeDiff/index.ts',
  'code-diff-interface': 'default/data-display/CodeDiff/interface-types.ts',
};

const entry = Object.fromEntries(
  Object.entries(libEntries).map(([name, file]) => [name, resolve(rootDir, file)]),
);

export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: true,

    lib: {
      entry,
      formats: ['es'],
      fileName: (_format, entryName) => `${entryName}.js`,
    },

    rolldownOptions: {
      external: [
        /^react($|\/)/,
        /^react-dom($|\/)/,
        /^styled-components($|\/)/,
        /^@md\//,
      ],
      treeshake: true,
    },
  },
});
