import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Minimatch, minimatch } from "minimatch";
import { describe, expect, it } from "vitest";

import { IGNORE_PATHS } from "../../ignore";
import { collectFiles } from "../../utils/files";
import { DEFAULT_EXTS, DEFAULT_IGNORE_DIRS, DEFAULT_IGNORE_PATHS } from "../../utils/pattern";
import { getRuleState } from "../../config-state";

// THE SCOPE OF THE ARCHITECTURE CONTRACT, in one list. `IGNORE_PATHS` says which
// repo-relative places the tool does not read yet — the deployable apps, the
// platform packages only they consume, the tooling scripts, every JS file — and
// three consumers must agree on it: the CLI scan, the ESLint rule state and the
// flat config's global `ignores`. A drift between them is paid twice: a lint run
// scanning what a CLI run skips, and findings nobody can act on.
//
// The patterns are PATHS, not folder names (`IGNORE_DIRS` is the name list), so
// `packages/follow-architecture/tests/cli/` and the report modules stay in scope
// while a package named the same way would not.

const matched = (rel: string): boolean => IGNORE_PATHS.some((pattern) => minimatch(rel, pattern));

describe("IGNORE_PATHS: the out-of-scope places", () => {
	it("states every entry as a pattern that compiles", () => {
		expect(IGNORE_PATHS.length).toBeGreaterThan(0);
		for (const entry of IGNORE_PATHS) expect(() => new Minimatch(entry)).not.toThrow();
	});

	it("drops the apps and the packages only they consume", () => {
		const outOfScope = [
			"apps/_template-landing/app/page.tsx",
			"apps/_template-keystone/schema/schema.ts",
			"packages/api/schema.ts",
			"packages/native/index.ts",
			"packages/cli/main.ts",
			"packages/infrastructure/deploy.ts",
			"packages/stylelint/index.ts",
			"scripts/eslint-tarball-test/run.ts",
		];
		for (const rel of outOfScope) expect([rel, matched(rel)]).toEqual([rel, true]);
	});

	it("drops every JS file, wherever it sits", () => {
		const jsFiles = [
			"test-regex.js",
			"packages/config/eslint/base.js",
			"packages/follow-architecture/eslint.config.mjs",
			"apps/_template-landing/next.config.mjs",
			"packages/components/eslint.config.cjs",
		];
		for (const rel of jsFiles) expect([rel, matched(rel)]).toEqual([rel, true]);
	});

	it("keeps the packages and folders the contract does cover", () => {
		const inScope = [
			"architecture.yaml",
			"packages/utils/index.ts",
			"packages/utils-uniqueness/main.ts",
			"packages/entities-uniqueness/main.ts",
			"packages/component-uniqueness/main.ts",
			"packages/follow-architecture/main.ts",
			"packages/follow-architecture/tests/cli/cli.test.ts",
			"packages/follow-architecture/report/user-report/cli-report.ts",
			"packages/tsconfig/base.json",
			"packages/sections/default/index.tsx",
			"packages/components/atoms/Link/index.tsx",
			"packages/styles/index.ts",
		];
		for (const rel of inScope) expect([rel, matched(rel)]).toEqual([rel, false]);
	});

	it("is the same list the scan defaults read", () => {
		// One constant, not a copy: `utils/pattern` only renames it for the readers
		// that never import from the package root.
		expect(DEFAULT_IGNORE_PATHS).toBe(IGNORE_PATHS);
	});
});

// The list is only worth its name if the walkers really apply it — a pattern
// that compiles but never matches would look identical from the outside.
describe("the scan scope on this repository", () => {
	const here = path.dirname(fileURLToPath(import.meta.url));
	const repoRoot = path.resolve(here, "../../../..");
	const rel = (abs: string): string => path.relative(repoRoot, abs).split(path.sep).join("/");
	const scanned = collectFiles(repoRoot, {
		exts: [...DEFAULT_EXTS],
		ignoreDirs: [...DEFAULT_IGNORE_DIRS],
		ignoreGlobs: [...DEFAULT_IGNORE_PATHS],
	}).map(rel);

	it("walks the contract packages and none of the apps", () => {
		expect(scanned).toContain("packages/utils/index.ts");
		expect(scanned).toContain("packages/follow-architecture/ignore.ts");
		expect(scanned).toContain("packages/follow-architecture/tests/cli/cli.test.ts");
		expect(scanned.filter((file) => file.startsWith("apps/"))).toEqual([]);
	});

	it("leaves out files that are there on disk: every JS file, every out-of-scope path", () => {
		expect(fs.existsSync(path.join(repoRoot, "packages/config/eslint/base.js"))).toBe(true);
		expect(scanned).not.toContain("packages/config/eslint/base.js");
		expect(scanned.filter(matched)).toEqual([]);
	});

	it("gives the ESLint rule the same file list", () => {
		const state = getRuleState(repoRoot, { config: "architecture.yaml", indexPath: false });
		expect(state.repoFiles).toContain("packages/utils/index.ts");
		expect(state.repoFiles.filter(matched)).toEqual([]);
	});
});
