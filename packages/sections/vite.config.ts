import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { defineConfig } from "vite";

const rootDir = fileURLToPath(new URL(".", import.meta.url));

/**
 * One entry per public subpath declared in package.json `exports`.
 * Entry name MUST match the kebab-case subpath (`@md-code/sections/<name>`).
 */
const libEntries: Record<string, string> = {
	"not-found-section": "default/feedback/NotFoundSection/index.tsx",
	"hamburger-menu": "default/navigation/HamburgerMenu/index.tsx",
	// code-diff: the contract-aware SECTION, the pure model helpers, and the
	// types-only interface entry (mirrors the original package's three subpaths).
	"code-diff": "default/data-display/CodeDiff/index.tsx",
	// The RAW board (no `@md-code/styles` bridge): self-contained, explicit `theme`
	// prop. Used by the scanner report bundles that own their palette.
	"code-diff-board": "default/data-display/CodeDiff/board/index.tsx",
	"code-diff-model": "default/data-display/CodeDiff/model/index.ts",
	"code-diff-interface": "default/data-display/CodeDiff/interface/index.ts",
	// connections-graph: the generic contract-themed SECTION and its pure model
	// (the layout algorithm + types, no React / styled / @md-code/styles runtime).
	"connections-graph": "default/data-display/ConnectionsGraph/index.tsx",
	"connections-graph-model": "default/data-display/ConnectionsGraph/model/index.ts",
	// folder-structure: the by-folder report SECTION (nearest-theme, slots for
	// every rule-specific piece) and its pure tree model in the same entry.
	"folder-structure": "default/data-display/FolderStructure/index.tsx",
	// report: the scanner-report section (shell, summary, findings, groups,
	// folders, pair) plus its pure model helpers in one entry.
	"report": "default/report/index.tsx",
	// The pair ENGINES the report core does not compute: a product imports only
	// its own (`pair-lenses` for AST + control flow, `pair-snapshot` for rendered
	// snapshots), so a report never ships the board it does not draw.
	"report-pair-lenses": "default/report/pair-lenses/index.ts",
	"report-pair-snapshot": "default/report/pair-snapshot/index.ts",
};

const entry = Object.fromEntries(Object.entries(libEntries).map(([name, file]) => [name, resolve(rootDir, file)]));

export default defineConfig({
	// The package's own tsconfig declares `@md-code/sections/* -> ./*`, so internal
	// cross-folder imports (a section is one feature with subfolders) can use the
	// package subpath instead of `../` (banned by `no-restricted-imports`). The
	// alias keeps those imports OUT of the published bundle: `@md-code/sections/...`
	// resolves to this package's source and is bundled, while every OTHER `@md/*`
	// import stays external (see `external` below).
	resolve: {
		alias: { "@md-code/sections": rootDir },
	},
	build: {
		outDir: "dist",
		emptyOutDir: true,

		lib: {
			entry,
			formats: ["es"],
			fileName: (_format, entryName) => `${entryName}.js`,
		},

		rolldownOptions: {
			external: [
				/^react($|\/)/,
				/^react-dom($|\/)/,
				/^styled-components($|\/)/,
				// Every `@md-code/*` package stays external EXCEPT this package's own
				// `@md-code/sections/...` subpaths, which the alias above resolves locally.
				/^@md-code\/(?!sections($|\/))/,
				// The theme contract is its own package: external, so ONE copy of the
				// themes lands in a product bundle instead of one per package that
				// draws with it (README §6: a zone theme is data, not code).
				/^@md\/styles($|\/)/,
			],
			treeshake: true,
		},
	},
});
