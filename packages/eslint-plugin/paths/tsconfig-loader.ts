"use strict";

// packages/eslint-plugin/paths/tsconfig-loader.ts — the ONE tsconfig discovery of
// the plugin (§1.2, the row `paths/{canonical-paths,tsconfig-loader}.ts`). The
// discovery walks upward from the root and stops at the nearest `tsconfig.json`;
// parsing and resolution stay in the single resolver @md-code/utils/fs/imports.

import fs from "node:fs";
import path from "node:path";

/**
 * The tsconfig paths in effect for a root: the nearest `tsconfig.json` found walking
 * upward, or an empty list when no project config exists. The array shape matches the
 * resolver's list-of-configs input.
 */
export const loadTsconfigs = (rootDir: string): readonly string[] => {
	let dir = path.resolve(rootDir);
	for (;;) {
		const found = path.join(dir, "tsconfig.json");
		if (fs.existsSync(found)) return [found];
		const parent = path.dirname(dir);
		if (parent === dir) return [];
		dir = parent;
	}
};
