import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { defineConfig } from "vite";

const rootDir = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
	build: {
		outDir: "dist",
		emptyOutDir: true,

		lib: {
			entry: {
				index: resolve(rootDir, "index.ts"),
				date: resolve(rootDir, "date/index.ts"),
				mapping: resolve(rootDir, "mapping/index.ts"),
				"mapping/mergeDeep": resolve(rootDir, "mapping/mergeDeep.ts"),
				text: resolve(rootDir, "text/index.ts"),
				// Historical subpath of `function/debounce`.
				debounce: resolve(rootDir, "function/debounce.ts"),
				// Historical subpath of `collection/page`.
				withPagination: resolve(rootDir, "collection/page.ts"),
				collection: resolve(rootDir, "collection/index.ts"),
				math: resolve(rootDir, "math/index.ts"),
				format: resolve(rootDir, "format/index.ts"),
				function: resolve(rootDir, "function/index.ts"),
				evidence: resolve(rootDir, "evidence/index.ts"),
				similarity: resolve(rootDir, "similarity/index.ts"),
				algos: resolve(rootDir, "algos/index.ts"),
				node: resolve(rootDir, "node/index.ts"),
				"node/file-index": resolve(rootDir, "node/file-index.ts"),
				"node/index-cache": resolve(rootDir, "node/index-cache.ts"),
				"node/index-warm": resolve(rootDir, "node/index-warm.ts"),
				"node/files": resolve(rootDir, "node/files.ts"),
				"node/json": resolve(rootDir, "node/json.ts"),
				"node/logger": resolve(rootDir, "node/logger.ts"),
			},
			formats: ["es"],
			fileName: (_format, entryName) => `${entryName}.js`,
		},

		rolldownOptions: {
			external: [/^node:/, /^react($|\/)/, /^react-dom($|\/)/, /^styled-components($|\/)/, /^@md\//],
			treeshake: true,
		},
	},
});
