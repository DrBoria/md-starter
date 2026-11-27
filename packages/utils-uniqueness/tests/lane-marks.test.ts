import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { segmentMarksOf } = require("../dist/report/user-report/data/lane-marks.js");

// Y4 — "hover lights the whole bundle". A lane with SEVERAL segments (e.g. three
// returns on three different rows, each its own ribbon) used to hand its whole
// flat mark list to EVERY ribbon. Each ribbon therefore carried the ranges of all
// the other rows, so hovering one row lit them all. The fix filters the lane's
// marks to each segment's OWN rows and re-pairs twins within that segment.

const mark = (column, line, from, to) => ({ column, line, from, to });

// A 3-return lane: three different texts mean three segments, one per row.
const threeReturnSegments = [
	{ left: ["10"], right: ["20"] },
	{ left: ["12"], right: ["22"] },
	{ left: ["14"], right: ["24"] },
];
const threeReturnMarks = [
	mark("0", "10", 8, 9), // return min
	mark("1", "20", 8, 9),
	mark("0", "12", 8, 12), // return max
	mark("1", "22", 8, 12),
	mark("0", "14", 8, 13), // return value
	mark("1", "24", 8, 13),
];

const covering = (anchors, column, line, char) =>
	anchors.find(
		(anchor) =>
			anchor.column === column && String(anchor.line) === String(line) && anchor.from <= char && char < anchor.to,
	);

describe("segmentMarksOf — each segment ribbon carries ONLY its own row's ranges", () => {
	const perSegment = segmentMarksOf(threeReturnMarks, threeReturnSegments);

	it("returns one mark list per segment", () => {
		expect(perSegment).toHaveLength(3);
	});

	it("each segment holds only the two ranges written on its own row", () => {
		expect(perSegment[0].map((m) => m.line)).toEqual(["10", "20"]);
		expect(perSegment[1].map((m) => m.line)).toEqual(["12", "22"]);
		expect(perSegment[2].map((m) => m.line)).toEqual(["14", "24"]);
	});

	it("the max-row ribbon (#2) does NOT carry the min/value ranges (the bug)", () => {
		const lines = perSegment[1].map((m) => m.line);
		expect(lines).not.toContain("10");
		expect(lines).not.toContain("14");
	});

	it("pairs the twin WITHIN the segment (row 12 ↔ row 22, never min/value)", () => {
		const maxLeft = perSegment[1].find((m) => m.column === "0");
		expect(maxLeft.twin).toEqual({ column: "1", line: "22", from: 8, to: 12 });
	});

	it("hovering a word in row N lights only row N's ranges + twin", () => {
		// Simulate the pointer: find the ONE segment whose anchor covers the word.
		const rowLine = "12";
		const char = 9;
		const hits = perSegment.filter((anchors) => covering(anchors, "0", rowLine, char) !== undefined);
		expect(hits).toHaveLength(1);
		const anchor = covering(hits[0], "0", rowLine, char);
		expect(anchor.twin).toEqual({ column: "1", line: "22", from: 8, to: 12 });
		// Nothing from the other two rows leaks into the surfaced chain.
		expect(hits[0].some((m) => String(m.line) === "10" || String(m.line) === "14")).toBe(false);
	});

	it("does not mutate the shared lane marks", () => {
		expect(threeReturnMarks.every((m) => m.twin === undefined)).toBe(true);
	});
});

describe("segmentMarksOf — a multi-row segment pairs the k-th row with the k-th", () => {
	it("pairs left[k] ↔ right[k] inside the segment, not across the flat lane", () => {
		const marks = [mark("0", "5", 4, 5), mark("0", "6", 4, 5), mark("1", "15", 4, 5), mark("1", "16", 4, 5)];
		const [segment] = segmentMarksOf(marks, [{ left: ["5", "6"], right: ["15", "16"] }]);
		const [first, second] = segment.filter((m) => m.column === "0");
		expect(first.twin.line).toBe("15");
		expect(second.twin.line).toBe("16");
	});
});
