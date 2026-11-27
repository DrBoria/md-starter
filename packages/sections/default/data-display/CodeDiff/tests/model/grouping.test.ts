import { describe, expect, it } from "vitest";
import { groupBlocks, wallBounds } from "@md-code/sections/default/data-display/CodeDiff/ribbon/grouping.js";
import type {
	GroupingContext,
	GroupingFold,
	GroupingLane,
	RowInterval,
} from "@md-code/sections/default/data-display/CodeDiff/ribbon/grouping.js";
import type { RibbonNatural } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";

// ── ONE GROUPING LAW ───────────────────────────────────────────────────────
//
// A block = (wall, key). A wall is a maximal run of REAL row intervals (all
// units, both columns, one vertical axis) whose neighbours leave fewer than
// RIBBON.WallGapRows uncovered rows between them; a fold hiding `count` rows
// adds `count - 1` uncovered rows beyond the one row its button takes. The key
// is the FULL caption (percent suffix included) + tone; an unlabeled unit never
// groups. No windows, no reordering, no cap.

const H = 14;
/** A row box ends this many px above the next row's top (the inter-line gap). */
const ROW_INSET = 2;

/** A natural covering the given ROW indices on one column (14px pitch). */
const natural = (rows: readonly number[], column = "0"): RibbonNatural => {
	const top = Math.min(...rows) * H;
	const bottom = Math.max(...rows) * H + H - ROW_INSET;
	const span = { column, top, bottom };
	return { center: (top + bottom) / 2, hug: (top + bottom) / 2, top, bottom, thickness: H, spans: [span] };
};

const lane = (at: number, rows: readonly number[], column = "0"): GroupingLane => ({
	at,
	natural: natural(rows, column),
});

const intervalsOf = (lanes: readonly GroupingLane[]): RowInterval[] =>
	lanes.flatMap((entry) =>
		entry.natural.spans.map((span) => ({ top: span.top, bottom: span.bottom, column: span.column, at: entry.at })),
	);

const ctxOf = (
	lanes: readonly GroupingLane[],
	keys: readonly (string | null)[],
	folds: Readonly<Record<string, readonly GroupingFold[]>> = {},
): GroupingContext => ({
	keyOf: (at) => keys[at] ?? null,
	rowHeight: H,
	intervals: intervalsOf(lanes),
	foldsOf: (column) => folds[column] ?? [],
});

describe("groupBlocks: alternating name/type fuses per key, never per row", () => {
	// 6 rows, each emitting a name unit and a type unit: 12 units, alternating.
	const build = (): { lanes: GroupingLane[]; keys: string[] } => {
		const lanes: GroupingLane[] = [];
		const keys: string[] = [];
		for (let row = 0; row < 6; row += 1) {
			lanes.push(lane(lanes.length, [row], "0"));
			keys.push("name\u0000duplicate");
			lanes.push(lane(lanes.length, [row], "1"));
			keys.push("type\u0000duplicate");
		}
		return { lanes, keys };
	};

	it("groups 12 alternating units into exactly TWO blocks of 6", () => {
		const { lanes, keys } = build();
		const blocks = groupBlocks(lanes, ctxOf(lanes, keys));
		expect(blocks.length).toBe(2);
		expect(blocks.map((block) => block.lanes.length)).toEqual([6, 6]);
		for (const block of blocks)
			expect(new Set(block.lanes.map((entry) => keys[entry.at]))).toEqual(new Set([keys[block.lanes[0]!.at]]));
	});
});

describe("groupBlocks: the 20-name + 10-type pattern yields TWO blocks", () => {
	it("never splits one wall into arbitrary windows (the old 6-block bug)", () => {
		const lanes: GroupingLane[] = [];
		const keys: string[] = [];
		for (let row = 0; row < 20; row += 1) {
			lanes.push(lane(lanes.length, [row], "0"));
			keys.push("property\u0000duplicate");
			if (row < 10) {
				lanes.push(lane(lanes.length, [row], "1"));
				keys.push("property type\u0000duplicate");
			}
		}
		expect(lanes.length).toBe(30);
		const blocks = groupBlocks(lanes, ctxOf(lanes, keys));
		expect(blocks.length).toBe(2);
		expect(blocks.map((block) => block.lanes.length)).toEqual([20, 10]);
	});
});

describe("groupBlocks: twin stubs over the same rows share ONE plateau", () => {
	it("merges 16 identical units spanning the same 6 rows into one block", () => {
		const lanes = Array.from({ length: 16 }, (_, i) => lane(i, [2, 3, 4, 5, 6, 7], i % 2 === 0 ? "0" : "1"));
		const keys = Array.from({ length: 16 }, () => "value\u0000duplicate");
		const blocks = groupBlocks(lanes, ctxOf(lanes, keys));
		expect(blocks.length).toBe(1);
		expect(blocks[0]?.lanes.length).toBe(16);
	});
});

describe("groupBlocks: uncovered rows decide the wall", () => {
	it("keeps 4 intervals on rows 5,6,8,9 (row 7 uncovered) in ONE wall", () => {
		const lanes = [5, 6, 8, 9].map((row, at) => lane(at, [row]));
		const keys = lanes.map(() => "alpha\u0000duplicate");
		const blocks = groupBlocks(lanes, ctxOf(lanes, keys));
		expect(blocks.length).toBe(1);
		expect(blocks[0]?.lanes.length).toBe(4);
	});

	it("splits rows 5–9 from rows 12–16 (rows 10,11 uncovered) into TWO walls", () => {
		const lanes = [lane(0, [5, 6, 7, 8, 9]), lane(1, [12, 13, 14, 15, 16])];
		const keys = ["alpha\u0000duplicate", "alpha\u0000duplicate"];
		const blocks = groupBlocks(lanes, ctxOf(lanes, keys));
		expect(blocks.length).toBe(2);
		expect(blocks.map((block) => block.lanes.length)).toEqual([1, 1]);
	});
});

describe("groupBlocks: the key is label + tone, and null never groups", () => {
	it("keeps different percent suffixes apart", () => {
		const lanes = [lane(0, [0]), lane(1, [1])];
		const blocks = groupBlocks(lanes, ctxOf(lanes, ["label · 50%\u0000duplicate", "label · 80%\u0000duplicate"]));
		expect(blocks.length).toBe(2);
	});

	it("keeps different tones apart", () => {
		const lanes = [lane(0, [0]), lane(1, [1])];
		const blocks = groupBlocks(lanes, ctxOf(lanes, ["label\u0000duplicate", "label\u0000unique"]));
		expect(blocks.length).toBe(2);
	});

	it("gives every unlabeled unit a block of its own", () => {
		const lanes = [lane(0, [0]), lane(1, [1]), lane(2, [2])];
		const blocks = groupBlocks(lanes, ctxOf(lanes, [null, null, null]));
		expect(blocks.length).toBe(3);
		for (const block of blocks) expect(block.lanes.length).toBe(1);
	});
});

describe("groupBlocks: a fold counts the rows it hides", () => {
	// Rows 5 and 7: ONE uncovered row (row 6) — below the wall gap on its own.
	const lanes = [lane(0, [5]), lane(1, [7])];
	const keys = ["alpha\u0000duplicate", "alpha\u0000duplicate"];
	const fold = (count: number): GroupingFold => ({ top: 5 * H + H - ROW_INSET, bottom: 7 * H, count });

	it("a fold hiding ONE row does not break the wall", () => {
		const blocks = groupBlocks(lanes, ctxOf(lanes, keys, { "0": [fold(1)] }));
		expect(blocks.length).toBe(1);
		expect(blocks[0]?.lanes.length).toBe(2);
	});

	it("a fold hiding TWO rows adds an uncovered row and breaks the wall", () => {
		const blocks = groupBlocks(lanes, ctxOf(lanes, keys, { "0": [fold(2)] }));
		expect(blocks.length).toBe(2);
	});
});

describe("groupBlocks: blocks are ordered by the top of their topmost unit", () => {
	it("sorts by top, then by the unit's input index", () => {
		const lanes = [lane(0, [10]), lane(1, [0]), lane(2, [5])];
		const keys = ["late\u0000duplicate", "early\u0000duplicate", "middle\u0000duplicate"];
		const blocks = groupBlocks(lanes, ctxOf(lanes, keys));
		expect(blocks.map((block) => block.lanes[0]!.at)).toEqual([1, 2, 0]);
	});

	it("keeps input order for blocks that start on the same row", () => {
		const lanes = [lane(0, [3]), lane(1, [3], "1")];
		const keys = ["first\u0000duplicate", "second\u0000duplicate"];
		const blocks = groupBlocks(lanes, ctxOf(lanes, keys));
		expect(blocks.map((block) => block.lanes[0]!.at)).toEqual([0, 1]);
	});
});

describe("wallBounds: one entry per wall, and every block names its wall", () => {
	it("returns the real [top, bottom] of each wall (rows 5–9 and 12–16)", () => {
		const lanes = [lane(0, [5, 6, 7, 8, 9]), lane(1, [12, 13, 14, 15, 16])];
		const keys = ["alpha\u0000duplicate", "alpha\u0000duplicate"];
		const ctx = ctxOf(lanes, keys);
		expect(wallBounds(ctx)).toEqual([
			{ top: 5 * H, bottom: 9 * H + H - ROW_INSET },
			{ top: 12 * H, bottom: 16 * H + H - ROW_INSET },
		]);
		// The blocks come back in first-row order, so their wall indices follow.
		expect(groupBlocks(lanes, ctx).map((block) => block.wall)).toEqual([0, 1]);
	});

	it("puts every block of one wall on the same wall index", () => {
		const lanes = [lane(0, [5], "0"), lane(1, [6], "1"), lane(2, [12], "0")];
		const keys = ["alpha\u0000duplicate", "beta\u0000duplicate", "alpha\u0000duplicate"];
		const blocks = groupBlocks(lanes, ctxOf(lanes, keys));
		expect(blocks.map((block) => block.wall)).toEqual([0, 0, 1]);
	});
});
