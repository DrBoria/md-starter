import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";

const require = createRequire(import.meta.url);
const { whenReady, parseFunctions } = require("../dist/playgrounds/typescript.js");
const { buildCandidate } = require("../dist/normalize/candidate.js");
const { collectOverviewData, segmentPairs } = require("../dist/report/user-report/data/collect.js");

// ── W2 — THE ONE PAIRING LAW ────────────────────────────────────────────────
//
// "Two rows correspond IF AND ONLY IF their TEXT is the same (whitespace-
//  normalized). Adjacent corresponding rows glue into ONE segment. Different-
//  text rows NEVER correspond, no matter their position."
//
// These lock the two reported bugs: (a) a `variable declarations` lane used to
// fuse `let total = 0;` (left) with `for (const x of xs) {` (right) because it
// zipped positions; (b) a matched function name broke into pieces because the
// shared-word range was not one continuous range.

const writeFixture = (source: string, name = "sample.ts") => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "w2-glue-"));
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

const pairOf = ({ leftFile, rightFile, leftName, rightName }: any) => {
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

describe("(a) the ONE pairing law — identical text glues, different text never does", () => {
	it("segmentPairs splits two different-text pairs instead of zipping them into one rope", () => {
		// The `totalUp`/`safeSum` shape: left rows 4,5 and right rows 6,7 — positionally
		// the k-th left is the k-th right, but row 4 and row 5 have DIFFERENT text.
		const left = new Map([
			["4", "let total = 0;"],
			["5", "for (const x of xs) {"],
		]);
		const right = new Map([
			["6", "let total = 0;"],
			["7", "for (const x of xs) {"],
		]);
		const segments = segmentPairs(
			[
				{ left: 4, right: 6 },
				{ left: 5, right: 7 },
			],
			{},
			[left, right],
		);
		// Two segments: `let total` and `for` NEVER share one segment.
		expect(segments).toEqual([
			{ left: ["4"], right: ["6"] },
			{ left: ["5"], right: ["7"] },
		]);
	});

	it("segmentPairs glues identical-text adjacent rows into ONE segment", () => {
		const left = new Map([
			["10", "return a + b;"],
			["11", "return a + b;"],
		]);
		const right = new Map([
			["20", "return a + b;"],
			["21", "return a + b;"],
		]);
		const segments = segmentPairs(
			[
				{ left: 10, right: 20 },
				{ left: 11, right: 21 },
			],
			{},
			[left, right],
		);
		expect(segments).toEqual([{ left: ["10", "11"], right: ["20", "21"] }]);
	});

	it("the variable-declarations lane never fuses `let total` with `for` (real fixture)", async () => {
		await whenReady({});
		const left = writeFixture(`export function totalUp(xs: (number | null | undefined)[]): number {
	let total = 0;
	for (const x of xs) {
		if (x === null || x === undefined) continue;
		total += x;
	}
	return total;
}`);
		const right = writeFixture(`export function safeSum(xs: (number | null | undefined)[]): number {
	let total = 0;
	for (const x of xs) {
		if (x === null || x === undefined) continue;
		total += x;
	}
	return total;
}`);
		const pair = pairOf({ leftFile: left, rightFile: right, leftName: "totalUp", rightName: "safeSum" });
		const lane = pair.connections.find((conn: any) => String(conn.connectionId).startsWith("same:var-decl"));
		expect(lane).toBeTruthy();
		// Every segment is a SINGLE row per side: `let total` and `for` are separate.
		for (const segment of lane.segments) {
			expect(segment.left.length).toBe(1);
			expect(segment.right.length).toBe(1);
		}
	});
});

describe("(b) a shared word is ONE continuous segment through the whole matched name", () => {
	it("bridges the unshared middle word so the name ribbon never breaks", async () => {
		await whenReady({});
		const left = writeFixture(`export const createPlainAdapter = (input: string): string => input.trim();`);
		const right = writeFixture(`export const createDifficultAdapter = (input: string): string => input.trim();`);
		const pair = pairOf({
			leftFile: left,
			rightFile: right,
			leftName: "createPlainAdapter",
			rightName: "createDifficultAdapter",
		});
		const lane = pair.connections.find((conn: any) => conn.connectionId === "same:name-word");
		expect(lane).toBeTruthy();
		// ONE continuous segment through the name.
		expect(lane.segments.length).toBe(1);
		// ONE mark per side, and it spans from the first shared word (`create`) to the
		// last shared word (`Adapter`) — bridging `Plain`/`Difficult` in between.
		const leftMarks = lane.marks.filter((mark: any) => mark.column === "0");
		const rightMarks = lane.marks.filter((mark: any) => mark.column === "1");
		expect(leftMarks.length).toBe(1);
		expect(rightMarks.length).toBe(1);
		const rowText = (column: number, line: string) => {
			const cell = pair.rows.find((row: any) => String(row.cells?.[column]?.no) === String(line))?.cells?.[column];
			if (!cell) return "";
			return cell.words ? cell.words.map((word: any) => word.text).join("") : (cell.text ?? "");
		};
		const leftRange = rowText(0, leftMarks[0].line).slice(leftMarks[0].from, leftMarks[0].to);
		expect(leftRange).toBe("createPlainAdapter");
		const rightRange = rowText(1, rightMarks[0].line).slice(rightMarks[0].from, rightMarks[0].to);
		expect(rightRange).toBe("createDifficultAdapter");
	});
});
