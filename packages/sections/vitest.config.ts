import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

const rootDir = fileURLToPath(new URL(".", import.meta.url));

// The section tests travel with their section:
//   CodeDiff/tests/model/**       — pure logic (diff, connections, marks, geometry).
//   CodeDiff/tests/view/**        — the React board + controller, in jsdom.
//   ConnectionsGraph/tests/model/** — the graph layout (lanes, labels, readability).
//   ConnectionsGraph/tests/view/**  — the graph section, in jsdom.
//   FolderStructure/tests/model/** — the by-folder tree helpers (pure).
//   FolderStructure/tests/view/**  — the folder section, in jsdom.
//   report/tests/model/**         — the report payload logic (board, marks, text).
export default defineConfig({
	// Mirrors `vite.config.ts`: the package's own `@md-code/sections/*` subpaths
	// resolve to this package's source, so internal imports need no `../`.
	resolve: {
		alias: { "@md-code/sections": rootDir },
	},
	test: {
		include: [
			"default/data-display/CodeDiff/tests/**/*.test.{ts,tsx}",
			"default/data-display/ConnectionsGraph/tests/**/*.test.{ts,tsx}",
			"default/data-display/FolderStructure/tests/**/*.test.{ts,tsx}",
			"default/report/tests/**/*.test.{ts,tsx}",
		],
		environment: "node",
		setupFiles: ["default/data-display/CodeDiff/tests/view/setup.ts"],
		testTimeout: 30000,
		hookTimeout: 30000,
	},
});
