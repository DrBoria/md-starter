import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
	resolve: {
		// The sheet runner and its types live in `packages/utils`; the tests
		// import them by package alias. The reference sheets and their config are
		// read through the filesystem, so no alias points at the package itself.
		alias: {
			"@md-code/eslint-plugin/tests": fileURLToPath(new URL("./tests", import.meta.url)),
		},
	},
	test: {
		include: ["tests/**/*.test.ts"],
		testTimeout: 1_200_000,
		hookTimeout: 1_200_000,
	},
});
