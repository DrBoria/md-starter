import { afterAll, describe, expect, it } from "vitest";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const pluginDir = path.resolve(__dirname, "..");
const mainJs = path.join(pluginDir, "dist", "main.js");
const tmpRoot = mkdtempSync(path.join(os.tmpdir(), "uu-cli-"));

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
	// The tool speaks on stdout (`say`) and only warnings on stderr, so a failing
	// run has to carry both for the assertion to see the sentence.
	if (res.status !== 0) throw new Error(`CLI exited ${res.status}: ${res.stderr}${res.stdout || ""}`);

	return `${res.stdout || ""}${res.stderr || ""}`;
};

const readReport = (report) => readFileSync(path.join(pluginDir, report), "utf8");

// Full pipeline runs take minutes under a loaded parallel test run — 60 s per test.
describe("CLI", () => {
	it("prints usage and exits 0 on --help", () => {
		const out = runCli(["--help"]);

		expect(out).toContain("Usage: utils-uniqueness");
	});

	it("fails on an unknown argument", () => {
		expect(() => runCli(["--nope"])).toThrow();
	});

	it("requires --roots without --files", () => {
		// --no-config: no rule options in scope, so the roots have to come from the
		// command line. This is the one case where a missing --roots is the error.
		expect(() => runCli(["--no-config", "--repo-root", tmpRoot])).toThrow(/no scan roots/);
	});

	it("rejects a --repo-root that disagrees with the rule root of the config", () => {
		// The package config resolves to the repo root; "." here is the package.
		// Merging the two silently is how this used to scan an empty folder.
		expect(() => runCli(["--repo-root", "."])).toThrow(/conflicts with the rule root/);
	});

	it("rejects a canon root that does not exist instead of reporting 0 utils", () => {
		expect(() => runCli(["--roots", "does/not/exist"])).toThrow(/roots not found: does\/not\/exist/);
	});

	it("rejects a canon root that holds no file, and writes no catalog", () => {
		const empty = mkdtempSync(path.join(tmpRoot, "empty-"));
		const out = path.join(tmpRoot, "empty-catalog.json");
		expect(() => runCli(["--no-config", "--repo-root", tmpRoot, "--roots", empty, "--out", out])).toThrow(
			/no files found under/,
		);
		expect(existsSync(out)).toBe(false);
	});

	it("--files scans only the listed files without --roots and skips the catalog", () => {
		const report = "reports/cli-files.md";
		const catalog = path.join(pluginDir, "reports", "utils-catalog.json");
		const before = existsSync(catalog) ? readFileSync(catalog, "utf8") : null;
		const out = runCli([
			"--roots",
			"packages/utils-uniqueness/tests/NOT_duplicates",
			"--files",
			"packages/utils-uniqueness/tests/duplicates/stringDups.ts",
			"--report",
			report,
		]);
		const md = readReport(report);

		expect(out).toContain("wrote report");
		expect(md).toContain("Scanned 1 app file(s)");
		// capFirst (in stringDups.ts) is a renamed copy of the canonical capitalize.
		expect(md).toContain("capitalize");
		// a single-file scan must not clobber the folder-based catalog
		expect(existsSync(catalog) ? readFileSync(catalog, "utf8") : null).toBe(before);
	}, 60_000);

	it("--files silently skips missing files", () => {
		const report = "reports/cli-files-missing.md";
		runCli(["--files", "packages/utils-uniqueness/tests/NOT_duplicates/does-not-exist.ts", "--report", report]);
		const md = readReport(report);

		expect(md).toContain("Scanned 0 app file(s)");
	});
});
