import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";

const require = createRequire(import.meta.url);
const { whenReady, parseFunctions } = require("../dist/playgrounds/typescript.js");
const { buildCandidate } = require("../dist/normalize/candidate.js");
const { matchStructure } = require("../dist/matcher/structure.js");
const { matchControlFlow } = require("../dist/matcher/control-flow.js");
const { matchSignature } = require("../dist/matcher/signature.js");
const { collectOverviewData } = require("../dist/report/user-report/data/collect.js");

// ── FACT VISIBILITY ─────────────────────────────────────────────────────────
// Every fact the matcher scored (numerator OR denominator) must be DRAWN on its
// tab. The report builders emit their lanes and stubs from the SAME fact lists the
// matcher scores, so the count of emitted connections must equal the counted facts.

const writeFixture = (source: string) => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fact-vis-"));
	const file = path.join(dir, "sample.ts");
	fs.writeFileSync(file, source, "utf8");
	return file;
};

const rel = (abs: string) => path.relative(os.tmpdir(), abs).split(path.sep).join("/");

const candidateOf = (file: string, name: string) => {
	const descriptor = parseFunctions(file).find((entry: any) => entry.name === name);
	if (!descriptor) throw new Error(`function ${name} not found`);
	return { ...buildCandidate(descriptor, {}), path: rel(file) };
};

const pairOf = (leftFile: string, rightFile: string, leftName: string, rightName: string) => {
	const leftCandidate = candidateOf(leftFile, leftName);
	const rightCandidate = candidateOf(rightFile, rightName);
	const finding = {
		id: `duplicate:${leftCandidate.path}#${leftName}=>${rightCandidate.path}#${rightName}`,
		kind: "duplicate",
		confidence: 0.9,
		left: { path: leftCandidate.path, name: leftName, line: 1 },
		right: { path: rightCandidate.path, name: rightName, line: 1 },
	};
	const data = collectOverviewData({
		comp: { findings: [finding], appUtils: [leftCandidate], canonUtils: [rightCandidate] },
		repoRoot: os.tmpdir(),
		config: {},
	});
	return { pair: data.pairs[0], leftCandidate, rightCandidate };
};

describe("structure tab draws every scored fact (lane or stub)", () => {
	it("emitted structure connections == structFacts", async () => {
		await whenReady({});
		const left = writeFixture(`export function alpha(items: number[], n: number): number {
	const first = items[0];
	if (n > 2) return n;
	if (n < 0) return 1;
	logIt(first);
	return 0;
}`);
		const right = writeFixture(`export function beta(items: number[], n: number): number {
	const first = items[0];
	if (n > 2) return n;
	logIt(first);
	return 0;
}`);
		const { pair, leftCandidate, rightCandidate } = pairOf(left, right, "alpha", "beta");
		const scored = matchStructure(leftCandidate, rightCandidate, {}).evidence.structFacts;
		// A lane can carry several segments (two matched pairs of the same kind); a stub
		// carries one. EACH SEGMENT is one drawn fact.
		const emitted = pair.structureConnections.reduce((sum: number, conn: any) => sum + (conn.segments?.length ?? 0), 0);
		expect(emitted).toBe(scored);
		expect(scored).toBeGreaterThan(0);
	});
});

describe("control-flow tab draws every scored step (lane or stub)", () => {
	it("emitted control-flow connections == observedSteps", async () => {
		await whenReady({});
		const left = writeFixture(`export function alpha(n: number): number {
	const a = n + 1;
	if (a > 0) return a;
	logIt(a);
	return 0;
}`);
		const right = writeFixture(`export function beta(n: number): number {
	const b = n + 2;
	if (b > 0) return b;
	return b;
}`);
		const { pair, leftCandidate, rightCandidate } = pairOf(left, right, "alpha", "beta");
		const scored = matchControlFlow(leftCandidate, rightCandidate, {}).evidence.observedSteps;
		const emitted = pair.controlFlowConnections.length;
		expect(emitted).toBe(scored);
		expect(scored).toBeGreaterThan(0);
	});
});

describe("inferred types are drawn, not dropped", () => {
	// The matcher scores INFERRED types (the checker resolved them from the arrow's
	// expression), but the emitters used to draw only WRITTEN `: type` text. An
	// anonymous arrow therefore showed a signature score with an EMPTY screen. Every
	// scored signature fact must be drawn, anchored to the nearest written anchor
	// the parser has (the param name, the declaration head row, the return line).
	it("two anonymous arrows with inferred return types draw every scored signature fact", async () => {
		await whenReady({});
		const left = writeFixture(`export const alpha = (value: number) => {
	const doubled = value * 2;
	return doubled > 0;
}`);
		const right = writeFixture(`export const beta = (value: string) => {
	const doubled = value.length;
	return doubled > 0;
}`);
		const { pair, leftCandidate, rightCandidate } = pairOf(left, right, "alpha", "beta");
		const { score, evidence } = matchSignature(leftCandidate, rightCandidate, {});
		expect(score).toBeGreaterThan(0);
		expect(pair.connections.length).toBeGreaterThan(0);
		const ids: string[] = pair.connections.map((conn: any) => conn.connectionId);
		// PARAMETER TYPES: scored (one position), drawn as a stub on each side.
		expect(evidence.paramTotal).toBeGreaterThan(0);
		expect(ids.some((id) => id.startsWith("same:param-type"))).toBe(true);
		// DECLARED RETURN TYPE: inferred `boolean`, drawn as a lane on the head rows.
		expect(evidence.returnTypeTotal).toBeGreaterThan(0);
		const returnTypeLane = pair.connections.find((conn: any) => conn.connectionId === "same:return-type");
		expect(returnTypeLane).toBeTruthy();
		expect(returnTypeLane.label).toContain("inferred");
		// RETURN VALUES: drawn as a lane (matched) or a stub (one-sided).
		expect(evidence.returnValueTotal).toBeGreaterThan(0);
		expect(ids.some((id) => id === "same:return" || id.startsWith("same:return:stub"))).toBe(true);
		// NAMES: only a scored category when a body name is shared; then drawn.
		if (evidence.totalNames > 0)
			expect(
				ids.some(
					(id) => id.startsWith("same:var-decl") || id.startsWith("same:prop") || id.startsWith("same:type-prop"),
				),
			).toBe(true);
	});
});
