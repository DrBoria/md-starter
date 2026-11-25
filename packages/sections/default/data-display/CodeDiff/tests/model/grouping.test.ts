import { describe, expect, it } from "vitest";
import { groupAdjacent, groupRuns, CROWDED_CAP_ROWS } from "@md-code/sections/default/data-display/CodeDiff/ribbon/grouping.js";
import type { GroupingLane } from "@md-code/sections/default/data-display/CodeDiff/ribbon/grouping.js";
import type { RibbonNatural } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";

// ── GROUPING ALGORITHM A ───────────────────────────────────────────────────
//
// The grouping step decides WHICH cramped lanes share one caption block. Its
// law is the OWNER'S: the grouping key is the FULL caption text INCLUDING any
// percent suffix plus the tone, so "label · 50%", "label · 80%" and the 100%
// "label" are THREE keys and never merge. Adjacent same-key lanes merge into one
// block; when the corridor is crowded a block is capped to a couple of rows and
// a longer run splits into one-caption sub-blocks. Everything fits → a block
// keeps its full member span.

const H = 14;

/** A natural covering the given ROW indices on one column (row boxes 14px pitch). */
const natural = (rows: readonly number[], column = "0"): RibbonNatural => {
	const top = Math.min(...rows) * H;
	const bottom = Math.max(...rows) * H + H - 2;
	const span = { column, top, bottom };
	return { center: (top + bottom) / 2, hug: (top + bottom) / 2, top, bottom, thickness: H, spans: [span] };
};

const lane = (at: number, rows: readonly number[]): GroupingLane => ({ at, natural: natural(rows) });

/** keyOf over an index → key table; missing = unlabeled (null). */
const keyOf = (keys: readonly (string | null)[]) => (at: number) => keys[at] ?? null;

describe("groupRuns: the percent suffix is part of the key", () => {
	const keys = ["label · 50%\u0000duplicate", "label · 80%\u0000duplicate", "label\u0000duplicate"];
	const lanes = [lane(0, [0]), lane(1, [1]), lane(2, [2])];

	it("never merges different percent suffixes (and the 100% label) into one block", () => {
		const blocks = groupRuns(lanes, { keyOf: keyOf(keys), rowHeight: H });
		expect(blocks.length).toBe(3);
		for (const block of blocks) expect(block.lanes.length).toBe(1);
	});

	it("merges lanes with an IDENTICAL full label + tone into ONE block", () => {
		const same = [lane(0, [0]), lane(1, [1])];
		const blocks = groupRuns(same, { keyOf: keyOf(["label · 50%\u0000duplicate", "label · 50%\u0000duplicate"]), rowHeight: H });
		expect(blocks.length).toBe(1);
		expect(blocks[0]?.lanes.length).toBe(2);
	});
});

describe("groupRuns: alternating labels group into one block per contiguous key run", () => {
	// rows 0–1 = "alpha", rows 2–3 = "beta": two contiguous runs.
	const keys = ["alpha\u0000duplicate", "alpha\u0000duplicate", "beta\u0000duplicate", "beta\u0000duplicate"];
	const lanes = [lane(0, [0]), lane(1, [1]), lane(2, [2]), lane(3, [3])];

	it("produces one block per key, each with its members", () => {
		const blocks = groupRuns(lanes, { keyOf: keyOf(keys), rowHeight: H });
		expect(blocks.length).toBe(2);
		expect(blocks.map((block) => block.lanes.length)).toEqual([2, 2]);
		const firstKeys = new Set(blocks[0]?.lanes.map((entry) => keyOf(keys)(entry.at)));
		expect(firstKeys).toEqual(new Set(["alpha\u0000duplicate"]));
	});

	it("does not merge same-key lanes whose rows are NOT adjacent", () => {
		// alpha at row 0 and row 2 (a "beta" row between them).
		const spread = [lane(0, [0]), lane(1, [2])];
		const spreadKeys = keyOf(["alpha\u0000duplicate", "alpha\u0000duplicate"]);
		// "off" (historical adjacent-only) keeps them apart …
		expect(groupAdjacent(spread, { keyOf: spreadKeys, rowHeight: H }).length).toBe(2);
		// … but "runs" REORDERS then merges same-key lanes regardless of the gap
		// between them — this is the whole point of Algorithm A.
		const blocks = groupRuns(spread, { keyOf: spreadKeys, rowHeight: H });
		expect(blocks.length).toBe(1);
		expect(blocks[0]?.lanes.length).toBe(2);
	});
});

describe("groupRuns: REAL alternation — name,type,name,type per row fuses per key", () => {
	const NAME = "property\u0000duplicate";
	const TYPE = "property type\u0000duplicate";
	// 6 rows, each emitting a name lane and a type lane (12 lanes, alternating).
	const build = () => {
		const lanes: GroupingLane[] = [];
		const keys: string[] = [];
		for (let row = 0; row < 6; row += 1) {
			lanes.push(lane(lanes.length, [row])); // name
			keys[keys.length] = NAME;
			lanes.push(lane(lanes.length, [row])); // type
			keys[keys.length] = TYPE;
		}
		return { lanes, keys };
	};

	it("uncrowded: collapses 12 alternating lanes into exactly TWO blocks (one per key)", () => {
		const { lanes, keys } = build();
		// A generous visible band: both full-height blocks fit.
		const blocks = groupRuns(lanes, { keyOf: keyOf(keys), rowHeight: H, bounds: { top: 0, bottom: 300 } });
		expect(blocks.length).toBe(2);
		expect(blocks.map((block) => block.lanes.length).sort()).toEqual([6, 6]);
	});

	it("crowded: every block spans ≤ CROWDED_CAP_ROWS rows; caption count == block count, NOT lane count", () => {
		const { lanes, keys } = build();
		// A tight band cannot hold two full-height plateaus → the cap splits them.
		const blocks = groupRuns(lanes, { keyOf: keyOf(keys), rowHeight: H, bounds: { top: 0, bottom: 3 * H } });
		expect(blocks.length).toBeGreaterThan(2);
		expect(blocks.length).toBeLessThan(lanes.length); // far fewer captions than 12 lanes
		for (const block of blocks) expect(block.natural.bottom - block.natural.top).toBeLessThanOrEqual(CROWDED_CAP_ROWS * H + 1e-6);
	});
});

describe("groupRuns: the mst-like 20-name + 10-type alternation yields ≤ 6 captions", () => {
	it("fuses per key within windows instead of one caption per lane", () => {
		const NAME = "property\u0000duplicate";
		const TYPE = "property type\u0000duplicate";
		const lanes: GroupingLane[] = [];
		const keys: string[] = [];
		for (let row = 0; row < 20; row += 1) {
			lanes.push(lane(lanes.length, [row])); // name on every row
			keys[keys.length] = NAME;
			if (row < 10) {
				lanes.push(lane(lanes.length, [row])); // type on the first 10
				keys[keys.length] = TYPE;
			}
		}
		expect(lanes.length).toBe(30);
		const blocks = groupRuns(lanes, { keyOf: keyOf(keys), rowHeight: H, bounds: { top: 0, bottom: 500 } });
		expect(blocks.length).toBeLessThanOrEqual(6);
		expect(blocks.length).toBeLessThan(lanes.length);
	});
});

describe("groupRuns: a crowded corridor caps a block at 2–3 rows and splits longer runs", () => {
	const keys = Array.from({ length: 6 }, () => "alpha\u0000duplicate");
	const lanes = [lane(0, [0]), lane(1, [1]), lane(2, [2]), lane(3, [3]), lane(4, [4]), lane(5, [5])];
	// Only three rows fit the visible band → crowded → cap applies.
	const ctx = { keyOf: keyOf(keys), rowHeight: H, bounds: { top: 0, bottom: 3 * H } };

	it("splits the single 6-row same-key run into several sub-blocks", () => {
		const blocks = groupRuns(lanes, ctx);
		expect(blocks.length).toBeGreaterThan(1);
		for (const block of blocks) {
			// Each sub-block spans at most the crowded cap and never exceeds it.
			expect(block.natural.bottom - block.natural.top).toBeLessThanOrEqual(CROWDED_CAP_ROWS * H + (H - 2));
			expect(block.natural.bottom - block.natural.top).toBeLessThanOrEqual(CROWDED_CAP_ROWS * H);
		}
	});
});

describe("groupRuns: when everything fits a block keeps its FULL member span", () => {
	const keys = Array.from({ length: 5 }, () => "alpha\u0000duplicate");
	const lanes = [lane(0, [0]), lane(1, [1]), lane(2, [2]), lane(3, [3]), lane(4, [4])];

	it("keeps one block spanning every member row (no split)", () => {
		const blocks = groupRuns(lanes, { keyOf: keyOf(keys), rowHeight: H });
		expect(blocks.length).toBe(1);
		expect(blocks[0]?.lanes.length).toBe(5);
	});
});

describe("off vs runs: only Algorithm A caps a crowded run", () => {
	const keys = Array.from({ length: 6 }, () => "alpha\u0000duplicate");
	const lanes = [lane(0, [0]), lane(1, [1]), lane(2, [2]), lane(3, [3]), lane(4, [4]), lane(5, [5])];
	const ctx = { keyOf: keyOf(keys), rowHeight: H, bounds: { top: 0, bottom: 3 * H } };

	it("off keeps the historical single giant block; runs splits it", () => {
		expect(groupAdjacent(lanes, ctx).length).toBe(1);
		expect(groupRuns(lanes, ctx).length).toBeGreaterThan(1);
	});
});
