import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const pluginDir = path.resolve(__dirname, "..");
const mainJs = path.join(pluginDir, "dist", "main.js");
const tmpRoot = mkdtempSync(path.join(os.tmpdir(), "cu-cli-"));

const runCli = (args: string[], opts: { cwd?: string } = {}) => {
	const stdout = execFileSync(process.execPath, [mainJs, ...args], {
		cwd: opts.cwd || pluginDir,
		encoding: "utf8",
		stdio: ["ignore", "pipe", "pipe"],
		timeout: 240000,
	});

	return stdout;
};

const baseArgs = (report: string) => [
	"--roots",
	"packages/component-uniqueness/tests/NOT_duplicates:packages/component-uniqueness/tests/NOT_duplicates/styled:packages/component-uniqueness/tests/NOT_duplicates/mui",
	"--app-roots",
	"packages/component-uniqueness/tests/duplicates:packages/component-uniqueness/tests/NOT_duplicates",
	"--report",
	report,
	// The shared file index is a cache, so a warm run legitimately skips the
	// per-file normalizer stages these end-to-end runs assert on. The index path
	// has its own tests (tests/index-facts.test.ts); the CLI path is pinned cold.
	"--index",
	"off",
];

const readReport = (report: string) => readFileSync(path.join(pluginDir, report), "utf8");

// Full pipeline runs take minutes under a loaded parallel test run — 60 s per test.
describe("CLI", () => {
	it("prints usage and exits 0 on --help", () => {
		const out = runCli(["--help"]);

		expect(out).toContain("Usage: component-uniqueness");
		expect(out).toContain("--thresholds");
	});

	it("fails with exit 1 on unknown argument", () => {
		expect(() => runCli(["--nope"])).toThrow();
	});

	it("rejects a --repo-root that disagrees with the rule root of the config", () => {
		expect(() => runCli(["--repo-root", "."])).toThrow(/conflicts with the rule root/);
	});

	it("rejects a canon root that does not exist instead of reporting 0 components", () => {
		expect(() => runCli(["--roots", "does/not/exist"])).toThrow(/roots not found: does\/not\/exist/);
	});

	it("runs the full pipeline with CLI flags", () => {
		const report = `cli-flags.md`;
		runCli(baseArgs(report).concat(["--raw-html", "--parts", "--verbose"]));
		const md = readReport(report);

		expect(md).toContain("# Component duplicates (component-level funnel)");
		// Counts grew with the merged adversarial fixture: the two app roots now
		// hold 57 + 108 = 165 files (one exported component each after unfolding)
		// and the canon roots 109 unique components (was 31 files / 32 comps / 29).
		expect(md).toMatch(/Scanned 165 app file\(s\), 165 app component\(s\) against 109 canonical component\(s\)\./);
		expect(md).toContain("## Error (confidence ≥ error threshold) (");
		expect(md).toContain("| FullBadgeDup |");
		expect(md).toContain("| Badge |");
		expect(md).toContain("## Raw HTML outside canonical packages (");
		expect(md).toContain("raw/RawButtons.tsx");
		expect(md).toContain("## Partial duplicates (parts) (");
		expect(md).toContain("MuiFormOverrideDup");
		expect(md).toContain("## Potentially missing component (");
		expect(md).toContain("## Filtered out (");
		expect(md).toContain("MuiBadgeDup");
		// The rich report carries every tab the page draws, with locations and
		// each matcher's own lines — like utils, not a prose summary.
		expect(md).toContain("### Why each one matched");
		expect(md).toMatch(/Structure\s+\d+%/);
		expect(md).toMatch(/Styles\s+\d+%/);
	}, 60_000);

	it("applies --thresholds override (high threshold removes duplicates)", () => {
		const report = "cli-thresholds.md";
		runCli(baseArgs(report).concat(["--thresholds", "0.99:0.98"]));
		const md = readReport(report);

		expect(md).toContain("Found 0 duplicate component(s) and 0 similar component(s)");
		expect(md).not.toContain("## Error (confidence ≥ error threshold)");
		expect(md).not.toContain("## Warning (warn ≤ confidence < error)");
	}, 60_000);

	it("reads options from --config file", () => {
		const report = "cli-config.md";
		runCli([
			"--config",
			"tests/eslint.config.js",
			"--app-roots",
			"packages/component-uniqueness/tests/duplicates:packages/component-uniqueness/tests/NOT_duplicates",
			"--report",
			report,
		]);
		const md = readReport(report);

		// Canon roots now yield 109 unique components (29 before the adversarial
		// fixture merged into tests/NOT_duplicates).
		expect(md).toContain("against 109 canonical component(s)");
		expect(md).toContain("## Raw HTML outside canonical packages (");
		expect(md).toContain("## Partial duplicates (parts) (");
	}, 60_000);

	it("honors --min-cluster 2 so small clusters are detected", () => {
		const report = "cli-mincluster.md";
		runCli(baseArgs(report).concat(["--min-cluster", "2"]));
		const md = readReport(report);

		expect(md).toContain("## Potentially missing component (");
	}, 60_000);

	it("writes a JSONL stage log with --log", () => {
		const report = "cli-log.md";
		const logFile = path.join(tmpRoot, "stage.log");
		runCli(baseArgs(report).concat(["--log", logFile]));

		expect(existsSync(logFile)).toBe(true);
		const lines = readFileSync(logFile, "utf8").trim().split("\n").filter(Boolean);
		expect(lines.length).toBeGreaterThan(0);
		const stages = new Set(lines.map((l) => JSON.parse(l).stage));
		expect(stages.has("normalizer:before")).toBe(true);
		expect(stages.has("matcher:after")).toBe(true);
		expect(stages.has("decision:after")).toBe(true);
		expect(stages.has("missing-component")).toBe(true);
	}, 60_000);

	it("restricts app files with --include", () => {
		const report = "cli-include.md";
		runCli([
			"--roots",
			"packages/component-uniqueness/tests/NOT_duplicates:packages/component-uniqueness/tests/NOT_duplicates/styled:packages/component-uniqueness/tests/NOT_duplicates/mui",
			"--report",
			report,
			"--include",
			"packages/component-uniqueness/tests/duplicates/FullBadgeDup.tsx",
		]);
		const md = readReport(report);

		expect(md).toMatch(/Scanned 1 app file\(s\), 1 app component\(s\)/);
		expect(md).toContain("| FullBadgeDup |");
	}, 60_000);

	it("explicit --app-roots are not filtered out by a non-matching config include", () => {
		const report = "cli-approots-include.md";
		runCli([
			"--config",
			"tests/eslint.config.approots.js",
			"--app-roots",
			"packages/component-uniqueness/tests/duplicates:packages/component-uniqueness/tests/NOT_duplicates",
			"--report",
			report,
		]);
		const md = readReport(report);

		// Same merged-fixture counts as the full-pipeline run above.
		expect(md).toMatch(/Scanned 165 app file\(s\), 165 app component\(s\) against 109 canonical component\(s\)\./);
		expect(md).toContain("| FullBadgeDup |");
	}, 60_000);

	it("exits 1 when --check finds a stale catalog", () => {
		const stale = path.join(tmpRoot, "stale-catalog.json");
		const { writeFileSync } = require("node:fs");
		writeFileSync(stale, JSON.stringify({ components: [] }));
		expect(() =>
			runCli(["--roots", "packages/component-uniqueness/tests/NOT_duplicates", "--out", stale, "--check"]),
		).toThrow(/out of date/);
	});

	it("--files scans only the listed files without roots and skips the catalog", () => {
		const report = "cli-files.md";
		const catalog = path.join(pluginDir, "reports", "component-catalog.json");
		const { existsSync } = require("node:fs");
		const before = existsSync(catalog) ? readFileSync(catalog, "utf8") : null;
		runCli([
			"--roots",
			"packages/component-uniqueness/tests/NOT_duplicates",
			"--files",
			"packages/component-uniqueness/tests/duplicates/FullBadgeDup.tsx",
			"--report",
			report,
		]);
		const md = readReport(report);

		expect(md).toContain("Scanned 1 app file(s)");
		expect(md).toContain("| FullBadgeDup |");
		// a single-file scan must not clobber the folder-based catalog
		expect(existsSync(catalog) ? readFileSync(catalog, "utf8") : null).toBe(before);
	}, 60_000);

	it("--files silently skips missing files", () => {
		const report = "cli-files-missing.md";
		runCli([
			"--roots",
			"packages/component-uniqueness/tests/NOT_duplicates",
			"--files",
			"packages/component-uniqueness/tests/duplicates/does-not-exist.tsx",
			"--report",
			report,
		]);
		const md = readReport(report);

		expect(md).toContain("Scanned 0 app file(s)");
	}, 60_000);
});
