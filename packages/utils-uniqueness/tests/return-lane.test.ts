import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";

const require = createRequire(import.meta.url);
const { whenReady, parseFunctions } = require("../dist/playgrounds/typescript.js");
const { buildCandidate } = require("../dist/normalize/candidate.js");
const { collectOverviewData, segmentPairs } = require("../dist/report/user-report/data/collect.js");

// The returns lane used to be ONE connection whose ends were the flat list of
// every matched return line. The ribbon then spanned min..max of each end, so
// the whole body BETWEEN two returns was painted as if it had matched.
//
// The fix: matched return pairs are grouped into MAXIMAL CONTIGUOUS SEGMENTS
// per side (adjacent rows glue, a gap splits), and the connection carries that
// segment list so the board draws one ribbon per segment, branching where the
// correspondence diverges.

const writeFixture = (source: string) => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "return-lane-"));
	const file = path.join(dir, "sample.ts");
	fs.writeFileSync(file, source, "utf8");
	return file;
};

const pairOf = ({ leftFile, rightFile, leftName, rightName, line }: any) => {
	const rel = (abs: string) => path.relative(os.tmpdir(), abs).split(path.sep).join("/");
	const appDesc = parseFunctions(leftFile).find((entry: any) => entry.name === leftName);
	const canonDesc = parseFunctions(rightFile).find((entry: any) => entry.name === rightName);
	if (!appDesc || !canonDesc) throw new Error("fixture function not found");
	const appCand = { ...buildCandidate(appDesc, {}), path: rel(leftFile) };
	const canonCand = { ...buildCandidate(canonDesc, {}), path: rel(rightFile) };
	const finding = {
		id: `duplicate:${rel(leftFile)}#${leftName}=>${rel(rightFile)}#${rightName}`,
		kind: "duplicate",
		confidence: 0.9,
		left: { path: rel(leftFile), name: leftName, line },
		right: { path: rel(rightFile), name: rightName, line: 1 },
	};
	const data = collectOverviewData({
		comp: { findings: [finding], appUtils: [appCand], canonUtils: [canonCand] },
		repoRoot: os.tmpdir(),
		config: {},
	});

	return data.pairs[0];
};

const returnLaneOf = (pair: any) => pair?.connections?.find((conn: any) => conn.connectionId === "same:return") ?? null;

describe("segmentPairs — adjacent rows glue, a gap splits", () => {
	it("glues consecutive return pairs into ONE segment", () => {
		const segments = segmentPairs([
			{ left: { line: 3 }, right: { line: 35 } },
			{ left: { line: 4 }, right: { line: 36 } },
			{ left: { line: 5 }, right: { line: 37 } },
		]);
		expect(segments).toEqual([{ left: ["3", "4", "5"], right: ["35", "36", "37"] }]);
	});

	it("splits where either side skips a row", () => {
		// The user's pattern: 19–20 then 21–39. Both the left row and the right row
		// jump, so this is a BRANCH, not one block.
		const segments = segmentPairs([
			{ left: { line: 19 }, right: { line: 20 } },
			{ left: { line: 21 }, right: { line: 39 } },
		]);
		expect(segments).toEqual([
			{ left: ["19"], right: ["20"] },
			{ left: ["21"], right: ["39"] },
		]);
	});

	it("never glues across a gap on only one side", () => {
		const segments = segmentPairs([
			{ left: { line: 5 }, right: { line: 10 } },
			{ left: { line: 6 }, right: { line: 11 } },
			{ left: { line: 8 }, right: { line: 20 } },
			{ left: { line: 9 }, right: { line: 21 } },
		]);
		expect(segments).toEqual([
			{ left: ["5", "6"], right: ["10", "11"] },
			{ left: ["8", "9"], right: ["20", "21"] },
		]);
	});
});

describe("the returns lane carries segments, not a min..max span", () => {
	it("one connection with a single segment when returns are adjacent", async () => {
		await whenReady({});
		const left = writeFixture(`export function pick(flag: boolean, n: number): number {
	if (flag) return n;
	logIt(n);
	return 0;
}`);
		const right = writeFixture(`export function choose(flag: boolean, n: number): number {
	if (flag) return n;
	for (let i = 0; i < n; i += 1) logIt(i);
	logIt(n);
	logIt(n);
	return 0;
}`);
		const pair = pairOf({ leftFile: left, rightFile: right, leftName: "pick", rightName: "choose", line: 1 });
		const lane = returnLaneOf(pair);
		expect(lane).toBeTruthy();
		// left returns on 2 and 4 (line 3 skipped); right returns on 2 and 6. Two
		// segments, one connection, so nothing between 2 and 6 is glued.
		expect(lane.segments).toEqual([
			{ left: ["2"], right: ["2"] },
			{ left: ["4"], right: ["6"] },
		]);
		// The flat union stays for readers that only want the matched rows.
		expect(lane.ends).toEqual([
			{ column: "0", items: ["2", "4"] },
			{ column: "1", items: ["2", "6"] },
		]);
	});
});

describe("no lane when the returns do not correspond", () => {
	it("draws no returns lane when every return pair differs", async () => {
		await whenReady({});
		const left = writeFixture(`export function buildBox(n: number) {
	if (n > 0) return { value: n };
	return { value: 0 };
}`);
		const right = writeFixture(`export function labelOf(n: number): string {
	if (n > 0) return "pos";
	return "zero";
}`);
		const pair = pairOf({ leftFile: left, rightFile: right, leftName: "buildBox", rightName: "labelOf", line: 1 });
		expect(pair).toBeTruthy();
		// An object return is not a string return: nothing corresponds, so the lane
		// that painted a 0% correspondence must not exist.
		expect(returnLaneOf(pair)).toBeNull();
	});
});

describe("return expression highlight data", () => {
	it("carries the expression text and its column range for each matched return", async () => {
		await whenReady({});
		const left = writeFixture(`export function boundNumber(n: number, lo: number, hi: number): number {
	if (n < lo) return lo;
	if (n > hi) return hi;
	return n;
}`);
		const right = writeFixture(`export function clampValue(value: number, min: number, max: number): number {
	if (value < min) return min;
	if (value > max) return max;
	return value;
}`);
		const pair = pairOf({
			leftFile: left,
			rightFile: right,
			leftName: "boundNumber",
			rightName: "clampValue",
			line: 1,
		});
		const values = pair.analysis.signature.returnValues;
		expect(values.pairs.length).toBe(3);
		for (const entry of values.pairs) {
			// DISPLAY data, not score data: the exact expression and where it starts.
			expect(typeof entry.left.text).toBe("string");
			expect(entry.left.text.length).toBeGreaterThan(0);
			expect(entry.left.expressionLine).toBe(entry.left.line);
			expect(entry.left.column).toBeGreaterThan(0);
			expect(entry.left.columnEnd).toBeGreaterThan(entry.left.column);
			expect(typeof entry.right.text).toBe("string");
			expect(entry.right.column).toBeGreaterThan(0);
		}
		// The expressions really are the returned identifiers.
		expect(values.pairs.map((entry: any) => entry.left.text)).toEqual(["lo", "hi", "n"]);
		expect(values.pairs.map((entry: any) => entry.right.text)).toEqual(["min", "max", "value"]);
	});
});
