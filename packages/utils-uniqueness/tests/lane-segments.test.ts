import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";

const require = createRequire(import.meta.url);
const { whenReady, parseFunctions } = require("../dist/playgrounds/typescript.js");
const { buildCandidate } = require("../dist/normalize/candidate.js");
const { collectOverviewData, segmentPairs } = require("../dist/report/user-report/data/collect.js");

// Every lane — returns, structure, control flow, AST, names, types — routes its
// pairs through ONE function (`segmentPairs`): adjacent pairs glue, a gap splits.
// One-sided members get a green stub (one end, the other empty), emitted by the
// SAME builders — adding a new lane never needs a new renderer.

const writeFixture = (source: string, name = "sample.ts") => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lane-segments-"));
	const file = path.join(dir, name);
	fs.writeFileSync(file, source, "utf8");

	return file;
};

const rel = (abs: string) => path.relative(os.tmpdir(), abs).split(path.sep).join("/");

const candidateOf = (file: string, name: string) => {
	const descriptor = parseFunctions(file).find((entry: any) => entry.name === name);
	if (!descriptor) throw new Error(`function ${name} not found`);
	return { ...buildCandidate(descriptor, {}), path: rel(file) };
};

const pairOf = ({
	leftFile,
	rightFile,
	leftName,
	rightName,
}: {
	leftFile: string;
	rightFile: string;
	leftName: string;
	rightName: string;
}) => {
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

	return data.pairs[0];
};

describe("structure lanes carry segments, never a min..max span", () => {
	it("splits a kind into segments where either side skips a row", async () => {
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
		const pair = pairOf({ leftFile: left, rightFile: right, leftName: "alpha", rightName: "beta" });
		const returnsLane = pair.structureConnections.find((conn: any) => conn.connectionId === "structure:return:1");
		expect(returnsLane).toBeTruthy();
		expect(Array.isArray(returnsLane.segments)).toBe(true);
		// Left returns on 3, 4 and 6; right on 3 and 5. The matching pairs (3,3)
		// and (4,5) are NOT adjacent on both sides, so they are two segments — not
		// one rope from 3 to 4.
		expect(returnsLane.segments.length).toBeGreaterThanOrEqual(2);
		for (const segment of returnsLane.segments) {
			expect(Array.isArray(segment.left)).toBe(true);
			expect(Array.isArray(segment.right)).toBe(true);
		}
		// `ends` is still the flat union legacy readers want.
		expect(returnsLane.ends.map((end: any) => end.column)).toEqual(["0", "1"]);
	});
});

describe("one-sided members are green stubs", () => {
	it("emits a one-end stub for an unmatched structure member", async () => {
		await whenReady({});
		const left = writeFixture(`export function alpha(n: number): number {
	if (n > 2) return n;
	if (n < 0) return 1;
	return 0;
}`);
		const right = writeFixture(`export function beta(n: number): number {
	if (n > 2) return n;
	return 0;
}`);
		const pair = pairOf({ leftFile: left, rightFile: right, leftName: "alpha", rightName: "beta" });
		const stubs = pair.structureConnections.filter((conn: any) => conn.tone === "diff");
		expect(stubs.length).toBeGreaterThan(0);
		for (const stub of stubs) {
			// One segment, one side empty — the shape the renderer turns into a short
			// green ribbon.
			expect(stub.segments).toHaveLength(1);
			const [segment] = stub.segments;
			expect(segment.left.length === 0 || segment.right.length === 0).toBe(true);
			expect(segment.left.length + segment.right.length).toBeGreaterThan(0);
		}
	});
});

describe("marks are one channel for every lane", () => {
	it("carries return-expression marks on the return connection, no baked strong flag, no diff ink", async () => {
		await whenReady({});
		const left = writeFixture(`export function alpha(n: number, lo: number): number {
	if (n < lo) return lo;
	return n;
}`);
		const right = writeFixture(`export function beta(n: number, min: number): number {
	if (n < min) return min;
	return n;
}`);
		const pair = pairOf({ leftFile: left, rightFile: right, leftName: "alpha", rightName: "beta" });
		const returnsLane = pair.connections.find((conn: any) => conn.connectionId === "same:return");
		expect(returnsLane).toBeTruthy();
		expect(Array.isArray(returnsLane.marks)).toBe(true);
		expect(returnsLane.marks.length).toBeGreaterThan(0);
		// `strong` is the BOARD's hover-only channel: it is added on focus, never baked
		// into the static marks (baking it painted every changed range permanently). The
		// marks themselves stay — they feed hover and the twin chain — and never carry an
		// `ink` of the opposite colour.
		for (const mark of returnsLane.marks) {
			expect(mark.strong).toBeUndefined();
			expect(mark.ink).toBeUndefined();
		}
	});
});

describe("cluster findings get diff pairs", () => {
	it("builds a pair per member and links the cluster row to its first pair", async () => {
		await whenReady({});
		const first = writeFixture(
			`export function copyOne(value: string): string {
	return value.trim().toLowerCase();
}`,
			"one.ts",
		);
		const second = writeFixture(
			`export function copyTwo(value: string): string {
	return value.trim().toLowerCase();
}`,
			"two.ts",
		);
		const one = candidateOf(first, "copyOne");
		const two = candidateOf(second, "copyTwo");
		const cluster = {
			name: "Copy",
			members: [
				{ name: "copyOne", path: one.path, line: 1, endLine: 3, confidence: 0.9 },
				{ name: "copyTwo", path: two.path, line: 1, endLine: 3, confidence: 0.9 },
			],
		};
		const data = collectOverviewData({
			comp: { appClusters: [cluster], appUtils: [one, two] },
			repoRoot: os.tmpdir(),
			config: {},
		});
		const clusterPairs = data.pairs.filter((pair: any) => pair.findingId.startsWith("clusterPair:"));
		expect(clusterPairs.length).toBe(1);
		const clusterFinding = data.findings.find((finding: any) => finding.id === "cluster:Copy#0");
		expect(clusterFinding).toBeTruthy();
		// The cluster row links to the first pair of the cluster.
		expect(clusterFinding.pairId).toBe(clusterPairs[0].findingId);
	});

	it("attaches the body of a trash one-liner so it opens without a second side", async () => {
		await whenReady({});
		const file = writeFixture(
			`export function isPositive(n: number): boolean {
	return n > 0;
}`,
			"trash.ts",
		);
		const candidate = candidateOf(file, "isPositive");
		const data = collectOverviewData({
			comp: {
				trashClusters: [{ name: "Positive", members: [{ ...candidate, trashScore: 95 }] }],
				appUtils: [candidate],
			},
			repoRoot: os.tmpdir(),
			config: {},
		});
		const trash = data.findings.find((finding: any) => finding.kind === "trash");
		expect(trash).toBeTruthy();
		expect(typeof trash.code).toBe("string");
		expect(trash.code).toContain("n > 0");
	});
});

// ── GLUING BY VISIBLE ADJACENCY ─────────────────────────────────────────────
// A pair of matched rows is adjacent when it is adjacent ON SCREEN. A run of rows
// folded behind a `fold` row is not shown, so a gap made only of folded rows is a
// step of 1 — the correspondence is not torn apart by the hidden equal run. A gap
// that contains a SHOWN row (a real divergence) still splits.
describe("gluing counts the rows the reader SEES", () => {
	it("treats a gap made only of folded rows as adjacency", () => {
		// left 4..8 with 5,6,7 folded; right 10..14 with 11,12,13 folded.
		const hidden = { left: new Set([5, 6, 7]), right: new Set([11, 12, 13]) };
		const segments = segmentPairs(
			[
				{ left: { line: 4 }, right: { line: 10 } },
				{ left: { line: 8 }, right: { line: 14 } },
			],
			hidden,
		);
		expect(segments).toEqual([{ left: ["4", "8"], right: ["10", "14"] }]);
	});

	it("still splits when a shown row sits in the gap", () => {
		// left row 7 is SHOWN (only 5,6 folded), so the gap is a real divergence.
		const hidden = { left: new Set([5, 6]), right: new Set([11, 12, 13]) };
		const segments = segmentPairs(
			[
				{ left: { line: 4 }, right: { line: 10 } },
				{ left: { line: 8 }, right: { line: 14 } },
			],
			hidden,
		);
		expect(segments.length).toBe(2);
	});
});
