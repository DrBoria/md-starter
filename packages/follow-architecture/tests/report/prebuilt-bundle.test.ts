import { describe, expect, it } from "vitest";
import Module from "node:module";

import { getBundle, readPrebuiltBundle } from "../../report/user-report/build/bundle";

// `_load` is not part of the public typings; model it precisely instead of
// reaching for `any`.
type ModuleLoader = (request: string, parent: unknown, isMain: boolean, options?: unknown) => unknown;
const moduleWithLoader = Module as unknown as { _load: ModuleLoader };

// Phase D4: the published runtime must inline a BUILD-TIME bundle. These tests
// prove `getBundle` reads that asset and never requires esbuild when it exists.
describe("prebuilt report bundle", () => {
	it("ships the build-time asset produced by scripts/build-report-bundle.mjs", () => {
		const prebuilt = readPrebuiltBundle();
		expect(prebuilt).not.toBeNull();
		expect(prebuilt?.length ?? 0).toBeGreaterThan(100 * 1024);
	});

	it("returns the prebuilt asset without requiring esbuild at runtime", () => {
		const prebuilt = readPrebuiltBundle();
		// No build in this checkout: the dev fallback is covered by the overview
		// tests, so there is nothing to prove about the published path here.
		if (prebuilt === null) return;

		const original = moduleWithLoader._load;
		moduleWithLoader._load = function (request, parent, isMain, options) {
			if (request === "esbuild") throw new Error("esbuild must not be required at runtime");
			return original.call(this, request, parent, isMain, options);
		};

		try {
			expect(getBundle()).toBe(prebuilt);
		} finally {
			moduleWithLoader._load = original;
		}
	});
});
