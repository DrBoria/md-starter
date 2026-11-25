import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vite';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: true,

    lib: {
      entry: {
        index: resolve(rootDir, 'index.ts'),
        date: resolve(rootDir, 'date/index.ts'),
        mapping: resolve(rootDir, 'mapping/index.ts'),
        'mapping/mergeDeep': resolve(rootDir, 'mapping/mergeDeep.ts'),
        text: resolve(rootDir, 'text/index.ts'),
        hooks: resolve(rootDir, 'hooks/index.ts'),
        debounce: resolve(rootDir, 'debounce.ts'),
        withPagination: resolve(rootDir, 'withPagination.ts'),
        evidence: resolve(rootDir, 'evidence/index.ts'),
        similarity: resolve(rootDir, 'similarity/index.ts'),
      },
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
