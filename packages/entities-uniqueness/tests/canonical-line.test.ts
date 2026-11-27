import { afterAll, describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const { rules, CANON_TIE, selectCanonicalLines } = require("../dist/index.js");

// Owner's rule: the canonical line is the TOP-1 match; a runner-up within
// CANON_TIE of the best is a genuine tie, so both lines are emitted.
const rule = rules["entities-uniqueness"];

const FILE = "packages/a/one.ts";

const match = (other: string, confidence: number, sourceFile = FILE, tier = "error") => ({
	a: { name: "Shape", sourceFile, line: 1 },
	b: { name: other, sourceFile: `packages/${other.toLowerCase()}/two.ts`, line: 1 },
	confidence,
	tier,
	reason: `${other} reason`,
});

describe("selectCanonicalLines", () => {
	it("keeps the named tie band at 0.05", () => {
		expect(CANON_TIE).toBe(0.05);
	});

	it("emits only the best match when the runner-up is farther away than the band", () => {
		// 0.90 - 0.84 = 0.06 — outside the band.
		const lines = selectCanonicalLines([match("Best", 0.9), match("RunnerUp", 0.84)], FILE, "error");

		expect(lines).toHaveLength(1);
		expect(lines[0].other.name).toBe("Best");
	});

	it("emits both lines when the runner-up is inside the band", () => {
		// 0.90 - 0.86 = 0.04 — inside the band.
		const lines = selectCanonicalLines([match("Best", 0.9), match("RunnerUp", 0.86)], FILE, "error");

		expect(lines).toHaveLength(2);
		expect(lines.map((line) => line.other.name)).toEqual(["Best", "RunnerUp"]);
	});

	it("emits both lines for an exact tie", () => {
		const lines = selectCanonicalLines([match("One", 0.7), match("Two", 0.7)], FILE, "error");

		expect(lines).toHaveLength(2);
	});

	it("never emits a third line, whatever the spacing", () => {
		const lines = selectCanonicalLines([match("A", 0.9), match("B", 0.89), match("C", 0.88)], FILE, "error");

		expect(lines.map((line) => line.other.name)).toEqual(["A", "B"]);
	});

	it("ignores matches in another file and other severities", () => {
		const lines = selectCanonicalLines(
			[match("Other", 0.9, "packages/z/three.ts"), match("Weak", 0.9, FILE, "warn")],
			FILE,
			"error",
		);

		expect(lines).toHaveLength(0);
	});

	it("reports per entity LINE, not per entity name", () => {
		const first = match("Best", 0.9);
		const second = { ...match("Other", 0.9), a: { name: "Shape", sourceFile: FILE, line: 7 } };
		const lines = selectCanonicalLines([first, second], FILE, "error");

		expect(lines).toHaveLength(2);
		expect(lines.map((line) => line.self.line).sort()).toEqual([1, 7]);
	});
});

// End to end: three identical shapes in three folders. Each file's entity has
// two equally good counterparts (gap 0 — inside the band), so the rule reports
// two lines per file instead of one.
const SHAPE = ["export interface DupShape {", "  alpha: number;", "  beta: string;", "  gamma: boolean;", "}", ""].join(
	"\n",
);

const roots: string[] = [];
const rootWith = (files: Record<string, string>): string => {
	const root = mkdtempSync(path.join(os.tmpdir(), "eu-canonical-"));
	for (const [rel, text] of Object.entries(files)) {
		const abs = path.join(root, rel);
		mkdirSync(path.dirname(abs), { recursive: true });
		writeFileSync(abs, text, "utf8");
	}
	roots.push(root);

	return root;
};

afterAll(() => {
	for (const root of roots) rmSync(root, { recursive: true, force: true });
});

const findingsFor = (root: string, relPath: string) => {
	const reports: Array<{ messageId: string; data: Record<string, string> }> = [];
	const context = {
		options: [{ indexPath: "off", root, roots: ["packages"] }],
		filename: path.join(root, relPath),
		cwd: root,
		sourceCode: { text: SHAPE },
		report: (descriptor: { messageId: string; data: Record<string, string> }) => reports.push(descriptor),
	};
	rule.create(context)["Program:exit"]();

	return reports;
};

describe("rule: canonical line", () => {
	it("reports both lines of a tie", () => {
		const root = rootWith({
			"packages/a/one.ts": SHAPE,
			"packages/b/two.ts": SHAPE,
			"packages/c/three.ts": SHAPE,
		});
		const reports = findingsFor(root, "packages/a/one.ts");

		expect(reports).toHaveLength(2);
		expect(new Set(reports.map((report) => report.data.path))).toEqual(
			new Set(["packages/b/two.ts", "packages/c/three.ts"]),
		);
	});
});
