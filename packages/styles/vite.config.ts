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
        types: resolve(rootDir, 'types.ts'),
        themes: resolve(rootDir, 'themes/index.ts'),
        'themes/colors': resolve(rootDir, 'themes/colors.ts'),
        'themes/types': resolve(rootDir, 'themes/types.ts'),
      },
      formats: ['es'],
      fileName: (_format, entryName) => `${entryName}.js`,
    },

    rolldownOptions: {
      external: [
        /^react($|\/)/,
        /^react-dom($|\/)/,
        /^styled-components($|\/)/,
        /^styled-reset($|\/)/,
        /^@md\//,
      ],
      treeshake: true,
    },
  },
});
