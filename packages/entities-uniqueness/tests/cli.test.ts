import { afterAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const pluginDir = path.resolve(__dirname, "..");
const mainJs = path.join(pluginDir, "dist", "main.js");
const tmpRoot = mkdtempSync(path.join(os.tmpdir(), "eu-cli-"));

afterAll(() => {
	rmSync(tmpRoot, { recursive: true, force: true });
});

const runCli = (args, opts = {}) => {
	const { spawnSync } = require("node:child_process");
	const res = spawnSync(process.execPath, [mainJs, ...args], {
		cwd: opts.cwd || pluginDir,
		encoding: "utf8",
		timeout: 240000,
	});
	if (res.error) throw res.error;
	// The tool reports on stderr, but a failed run must carry stdout too: some
	// sentences are written by the plain reporter, not by `warn`.
	if (res.status !== 0) throw new Error(`CLI exited ${res.status}: ${res.stderr}${res.stdout || ""}`);

	return `${res.stdout || ""}${res.stderr || ""}`;
};

const readReport = (report) => readFileSync(path.isAbsolute(report) ? report : path.join(pluginDir, report), "utf8");

// Full pipeline runs take minutes under a loaded parallel test run — 60 s per test.
describe("CLI", () => {
	it("prints usage and exits 0 on --help", () => {
		const out = runCli(["--help"]);

		expect(out).toContain("Usage: entities-uniqueness");
		expect(out).toContain("--thresholds");
	});

	it("fails on an unknown argument", () => {
		expect(() => runCli(["--nope"])).toThrow();
	});

	it("requires --roots", () => {
		// --no-config: nothing in scope supplies roots, so the command line must.
		expect(() => runCli(["--no-config", "--repo-root", tmpRoot])).toThrow(/--roots is required/);
	});

	it("rejects a --repo-root that disagrees with the rule root of the config", () => {
		expect(() => runCli(["--repo-root", "."])).toThrow(/conflicts with the rule root/);
	});

	it("rejects a roots entry that does not exist instead of scanning nothing", () => {
		expect(() => runCli(["--roots", "does/not/exist"])).toThrow(/roots not found: does\/not\/exist/);
	});

	it("runs the full pipeline and writes a report + catalog", () => {
		const report = path.join(tmpRoot, "cli-report.md");
		runCli(["--roots", "packages/entities-uniqueness/tests/duplicates", "--report", report, "--verbose"]);
		const md = readReport(report);

		expect(md).toContain("# Entity similarity report");
		expect(md).toContain("## Error (confidence ≥ error threshold)");
		expect(md).toContain("| UserService |");
		expect(md).toContain("| userSchema |");
		expect(md).toContain("## Cross-file copies");
		expect(md).toContain("DocumentStoreModel");
		expect(md).toContain("## Refactor suggestions");
		expect(md).toContain("shared-type");
		// The rich report carries every tab the page draws, with locations and
		// each matcher's own lines — like utils, not a prose summary.
		expect(md).toContain("## Aliases / inheritance");
		expect(md).toContain("### Why each one matched");
		expect(md).toMatch(/Properties\s+\d+%/);
	}, 60_000);

	it("applies a --thresholds override (very high threshold removes duplicates)", () => {
		const report = path.join(tmpRoot, "cli-thresholds.md");
		const out = runCli([
			"--roots",
			"packages/entities-uniqueness/tests/duplicates",
			"--thresholds",
			"0.99:0.98:0.97",
			"--report",
			report,
		]);
		const md = readReport(report);

		// The forced fast-path pairs (store-model-copy, identical shape) are
		// structural facts and survive any threshold. One pair — one verdict, with
		// extract outranking duplicate: a surviving pair that is an extraction fact
		// is reported as extract, so 15 error-tier pairs split into 6 duplicate and
		// 9 extraction candidates. The alias is an `alias` verdict (reuse), never a
		// duplicate, so it is not counted here.
		expect(md).toContain("Found 6 duplicate pair(s), 9 extraction candidate pair(s), and 0 weakly-similar pair(s)");
		// An extract is an ERROR in the CLI too: the error counter is by severity.
		expect(out).toContain("15 error pair(s) (6 duplicate, 9 extraction candidate)");
	}, 60_000);

	it("--check fails on an extract verdict, not only on a duplicate", () => {
		// Two identical files: the pair is an extraction candidate, never a
		// `duplicate`, and it must still fail `--check` — extract is an error.
		const root = mkdtempSync(path.join(tmpRoot, "extract-only-"));
		const shape = ["export interface DupShape {", "  alpha: number;", "  beta: string;", "}", ""].join("\n");
		for (const rel of ["a/one.ts", "b/two.ts"]) {
			mkdirSync(path.join(root, path.dirname(rel)), { recursive: true });
			writeFileSync(path.join(root, rel), shape, "utf8");
		}

		expect(() => runCli(["--repo-root", root, "--roots", ".", "--check"])).toThrow(/found 1 error pair\(s\)/);
	}, 60_000);

	it("writes a JSONL stage log with --log", () => {
		const logFile = path.join(tmpRoot, "stage.log");
		runCli(["--roots", "packages/entities-uniqueness/tests/duplicates", "--log", logFile]);

		expect(existsSync(logFile)).toBe(true);
		const lines = readFileSync(logFile, "utf8").trim().split("\n").filter(Boolean);
		expect(lines.length).toBeGreaterThan(0);
		expect(() => JSON.parse(lines[0])).not.toThrow();
	}, 60_000);

	it("--files scans only the listed files without --roots and skips the catalog", () => {
		const report = path.join(tmpRoot, "cli-files.md");
		const catalog = path.join(pluginDir, "reports", "entities-catalog.json");
		const before = existsSync(catalog) ? readFileSync(catalog, "utf8") : null;
		const out = runCli(["--files", "packages/entities-uniqueness/tests/duplicates/users/UserService.ts", "--report", report]);
		const md = readReport(report);

		expect(out).toContain("scanned 1 file(s), 1 entity");
		expect(md).toContain("Scanned 1 file(s), found 1 entity");
		// a single-file scan must not clobber the folder-based catalog
		expect(existsSync(catalog) ? readFileSync(catalog, "utf8") : null).toBe(before);
		expect(out).not.toContain("export →");
	}, 60_000);

	it("--files silently skips missing files", () => {
		const report = path.join(tmpRoot, "cli-files-missing.md");
		const out = runCli(["--files", "packages/entities-uniqueness/tests/duplicates/does-not-exist.ts", "--report", report]);

		expect(out).toContain("scanned 0 file(s)");
	}, 60_000);
});
