import { describe, expect, it } from "vitest";

import { buildPairBoard } from "@md-code/sections/default/report/model/pair/board.js";
import { marksFor, segmentMarksOf } from "@md-code/sections/default/report/model/pair/marks.js";
import { flatten, spanOf, textOf } from "@md-code/sections/default/report/model/pair/text.js";
import type { ReportPair } from "@md-code/sections/default/report/model/types.js";

// The pair engine, as the three domains hand it over: the board is built from
// code-diff's own alignment, so these tests state the CONTRACT the screens rely
// on — one item per real line, one lane per link, marks addressed by column and
// line, and no background wash on a row.

const pair = (over: Partial<ReportPair> = {}): ReportPair => ({
	findingId: "f1",
	left: { name: "a", path: "a.ts", startLine: 10, lines: ["const value = 1;", "return value;"] },
	right: { name: "b", path: "b.ts", startLine: 20, lines: ["const value = 2;", "return value;"] },
	columns: [{ path: "a.ts" }, { path: "b.ts" }],
	links: {
		structure: [
			{
				connectionId: "same:var-decl:value",
				leftColumn: "0",
				rightColumn: "1",
				left: { name: "value", line: 10 },
				right: { name: "value", line: 20 },
			},
		],
	},
	...over,
});

describe("textOf / spanOf / flatten", () => {
	it("joins a word list and falls back to the line", () => {
		expect(textOf({ words: [{ text: "ab" }, { text: "cd" }] })).toBe("abcd");
		expect(textOf({ text: "plain" })).toBe("plain");
		expect(textOf(undefined)).toBe("");
	});

	it("turns a side into a span with the lines as they are", () => {
		expect(spanOf(pair().left)).toEqual({ startLine: 10, lines: ["const value = 1;", "return value;"] });
		expect(spanOf(undefined)).toEqual({ startLine: 0, lines: [] });
	});

	it("flattens a fold into its inner rows", () => {
		const rows = flatten([
			{ type: "same", cells: [] },
			{ type: "fold", cells: [], rows: [{ type: "same", cells: [] }, { type: "same", cells: [] }] },
		] as never);
		expect(rows).toHaveLength(3);
	});
});

describe("buildPairBoard", () => {
	it("lists one item per real line of each column, numbered by source line", () => {
		const board = buildPairBoard(pair(), "structure");
		const [left, right] = board.columns;
		expect(left?.path).toBe("a.ts");
		expect(left?.mirrored).toBe(false);
		expect(right?.mirrored).toBe(true);
		expect(left?.items?.map((item) => item.plate)).toEqual(["10", "11"]);
		expect(right?.items?.map((item) => item.plate)).toEqual(["20", "21"]);
		expect(left?.items?.[0]?.text).toBe("const value = 1;");
	});

	it("resolves the signal's links into lanes and keeps the aligned rows", () => {
		const board = buildPairBoard(pair(), "structure");
		expect(board.connections.length).toBe(1);
		expect(board.rows.length).toBeGreaterThan(0);
		// The mark of the shared name sits on the row of the column that wrote it.
		const marks = board.columns[0]?.items?.[0]?.marks ?? [];
		expect(marks).toEqual([{ from: 6, to: 11 }]);
	});

	it("carries no other signal's links", () => {
		expect(buildPairBoard(pair(), "signature").connections).toEqual([]);
	});

	it("marks a declaration line only when the domain asks for it", () => {
		const plain = buildPairBoard(pair(), "structure");
		expect(plain.columns[0]?.items?.[0]).not.toHaveProperty("blockParent");
		const grouped = buildPairBoard(pair(), "structure", { blockParent: true });
		expect(grouped.columns[0]?.items?.[0]).toHaveProperty("blockParent", true);
		expect(grouped.columns[0]?.items?.[1]).toHaveProperty("blockParent", false);
	});
});

describe("marksFor", () => {
	const lanes = [{ anchors: [{ column: "0", line: 10, from: 2, to: 5 }, { column: "1", line: 20, from: 2, to: 5 }] }];

	it("collects the ranges sitting on one column and line", () => {
		expect(marksFor(lanes, "0", "10")).toEqual([{ from: 2, to: 5 }]);
		expect(marksFor(lanes, "1", "10")).toEqual([]);
	});

	it("reads the older `marks` spelling too", () => {
		expect(marksFor([{ marks: lanes[0]?.anchors ?? [] }], "1", "20")).toEqual([{ from: 2, to: 5 }]);
	});
});

describe("segmentMarksOf", () => {
	const marks = [
		{ column: "0", line: 1, from: 0, to: 3 },
		{ column: "0", line: 2, from: 4, to: 7 },
		{ column: "1", line: 5, from: 0, to: 3 },
		{ column: "1", line: 6, from: 4, to: 7 },
	];

	it("gives each segment only its own rows, twins paired inside it", () => {
		const [first, second] = segmentMarksOf(marks, [
			{ left: [1], right: [5] },
			{ left: [2], right: [6] },
		]);
		expect(first?.map((mark) => mark.line)).toEqual([1, 5]);
		expect(first?.[0]?.twin).toEqual({ column: "1", line: 5, from: 0, to: 3 });
		expect(second?.[0]?.twin).toEqual({ column: "1", line: 6, from: 4, to: 7 });
	});

	it("leaves the shared marks untouched", () => {
		segmentMarksOf(marks, [{ left: [1], right: [5] }]);
		expect(marks.every((mark) => !("twin" in mark))).toBe(true);
	});

	it("does not pair across segments", () => {
		const [only] = segmentMarksOf(marks, [{ left: [1], right: [] }]);
		expect(only?.map((mark) => mark.twin)).toEqual([undefined]);
	});
});
