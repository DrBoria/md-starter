import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const require = createRequire(import.meta.url);
const { severityOf, KIND } = require("../dist/constants.js");

// REAL ESLint run over a tiny fixture project. This is the proof the task asks
// for: an error-tier finding comes out severity 2 (red) and a warn-tier finding
// severity 1 (yellow), through the actual ESLint engine — not a mock.
const pluginDir = path.resolve(__dirname, "..");
const fixture = path.join(pluginDir, "tests", "fixtures-severity");
const eslintBin = path.join(pluginDir, "node_modules", "eslint", "bin", "eslint.js");

const SEVERITY_OF = { error: 2, warn: 1, off: 0 } as const;

interface LintMessage {
	ruleId: string | null;
	severity: number;
	message: string;
	line: number;
}

interface LintResultFile {
	filePath: string;
	messages: LintMessage[];
	errorCount: number;
	warningCount: number;
}

const runEslint = (files: string[], extraArgs: string[] = []): LintResultFile[] => {
	// Clean any catalog the previous run wrote so each spawn is independent.
	fs.rmSync(path.join(fixture, "reports"), { recursive: true, force: true });
	let stdout: string;
	try {
		stdout = execFileSync(process.execPath, [eslintBin, ...files, "--format", "json", ...extraArgs], {
			cwd: fixture,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
		});
	} catch (err) {
		// ESLint exits 1 when it reports errors — that is the expected path here.
		const out = (err as { stdout?: string }).stdout;
		if (!out) throw err;
		stdout = out;
	}
	return JSON.parse(stdout) as LintResultFile[];
};

const messagesOf = (results: LintResultFile[], file: string): LintMessage[] =>
	results.find((r) => r.filePath.endsWith(path.join("fixtures-severity", file)))?.messages ?? [];

describe("severity fixture — real ESLint run", () => {
	it("maps the error tier to severity 2 and the warn tier to severity 1", () => {
		const results = runEslint(["app/error.ts", "app/warn.ts"]);

		const errorMessages = messagesOf(results, "app/error.ts");
		const errorTier = errorMessages.filter((m) => m.ruleId === "md-code/utils-uniqueness");
		expect(errorTier.length).toBeGreaterThan(0);
		expect(errorTier.every((m) => m.severity === 2)).toBe(true);

		const warnMessages = messagesOf(results, "app/warn.ts");
		const warnTier = warnMessages.filter((m) => m.ruleId === "md-code/utils-uniqueness-warn");
		expect(warnTier.length).toBeGreaterThan(0);
		expect(warnTier.every((m) => m.severity === 1)).toBe(true);
	});

	it("equal thresholds make every finding an error (never all-warn)", () => {
		const results = runEslint(["app/error.ts", "app/warn.ts"], ["--config", "eslint.config.equal.mjs"]);
		const all = results
			.flatMap((r) => r.messages)
			.filter((m) => m.ruleId && m.ruleId.startsWith("md-code/utils-uniqueness"));
		expect(all.length).toBeGreaterThan(0);
		expect(all.every((m) => m.severity === 2)).toBe(true);
		// The loose rewrite now clears the single cut as an ERROR, not a warning.
		const warnFile = messagesOf(results, "app/warn.ts").filter((m) => m.ruleId === "md-code/utils-uniqueness");
		expect(warnFile.length).toBeGreaterThan(0);
		expect(warnFile.every((m) => m.severity === 2)).toBe(true);
	});
});

describe("severityOf — the kind → severity map the owner ordered", () => {
	it("maps every uu kind to its ESLint severity", () => {
		const expected: Record<string, number> = {
			[KIND.Duplicate]: 2, // duplicate → error
			[KIND.Similar]: 1, // similar → warn
			[KIND.Part]: 2, // part → error
			[KIND.Missing]: 1, // missing → warn
			[KIND.Trash]: 1, // trash → warn
		};
		for (const [kind, severity] of Object.entries(expected)) {
			expect(SEVERITY_OF[severityOf(kind) as keyof typeof SEVERITY_OF]).toBe(severity);
		}
	});
});
