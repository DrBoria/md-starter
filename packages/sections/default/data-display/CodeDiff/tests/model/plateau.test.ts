import { describe, expect, it } from "vitest";
import { measureRibbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure.js";
import type { RibbonColumnBox } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure.js";
import { positionRibbons } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/position.js";
import type { Ribbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";
import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import type { AnchorLookup } from "@md-code/sections/default/data-display/CodeDiff/surface/types.js";

// ONE PLATEAU PER BLOCK: adjacent lanes with the SAME caption + tone share ONE
// plateau and ONE caption. They keep their own chains (ids, ends, connectors) —
// the pairing law is untouched. Different captions never merge.

const ROW = 18;
const columns: RibbonColumnBox[] = [
	{ id: "0", box: { top: 0, bottom: 1000, left: 0, right: 100 } },
	{ id: "1", box: { top: 0, bottom: 1000, left: 200, right: 300 } },
];

const rowBox = (row: number, column: string): Box => ({
	top: row * ROW,
	bottom: row * ROW + ROW - 2,
	left: column === "0" ? 0 : 200,
	right: column === "0" ? 100 : 300,
});
const lookup: AnchorLookup = (column, id) => {
	const n = Number(id);
	return Number.isInteger(n) && n >= 1 && n <= 8 ? rowBox(n - 1, column) : null;
};

const lane = (id: string, row: string, over: Partial<Ribbon> = {}): Ribbon => ({
	id,
	tone: "duplicate",
	label: "return",
	ends: [
		{ column: "0", rows: [row] },
		{ column: "1", rows: [row] },
	],
	...over,
});

const measure = (ribbon: Ribbon, shift: number, thickness?: number, plateau?: number) =>
	measureRibbon({
		ribbon,
		columns,
		lookup,
		rowHeight: ROW,
		shift,
		...(thickness === undefined ? {} : { thickness }),
		...(plateau === undefined ? {} : { plateau }),
	});

const placedOf = (ribbons: readonly Ribbon[]) =>
	// ONE grouping law: walls and keys decide the blocks (no modes, no folds
	// here), so these cases assert the PLATEAU GEOMETRY contract (one plateau
	// per block, hug its rows, never bridge a wall).
	positionRibbons(
		ribbons.map((ribbon) => ({ ribbon, shape: measure(ribbon, 0)! })),
		measure,
		ROW,
		undefined,
		() => [],
	);

describe("(c) three adjacent lanes with the same caption share ONE plateau + ONE caption", () => {
	const ribbons = [lane("a", "1"), lane("b", "2"), lane("c", "3")];
	const placed = placedOf(ribbons);

	it("assigns all three the SAME slot (one plateau, never stacked)", () => {
		const first = placed[0]!.slot;
		for (const p of placed) {
			expect(p.slot.top).toBe(first.top);
			expect(p.slot.bottom).toBe(first.bottom);
		}
	});

	it("paints exactly ONE caption for the block", () => {
		expect(placed.filter((p) => p.shape.caption !== null).length).toBe(1);
	});

	it("centres the ONE caption in the shared plateau, not at its top edge", () => {
		const caption = placed.find((p) => p.shape.caption !== null)?.shape.caption;
		const slot = placed[0]!.slot;
		expect(caption).toBeTruthy();
		const centre = (slot.top + slot.bottom) / 2;
		// The glyph box is centred on the shared slot (baseline ≈ centre + (ascent−descent)/2).
		expect(Math.abs(caption!.y - centre)).toBeLessThanOrEqual(6);
		// The old bug put the baseline at slot.top + 11 — for a 3-row plateau that
		// hugged the top edge over the sleeves. It must now sit well below that.
		expect(caption!.y).toBeGreaterThan(slot.top + 11);
	});

	it("keeps every chain's ends and id unchanged (per-chain connectors)", () => {
		expect(placed.map((p) => p.ribbon.id)).toEqual(["a", "b", "c"]);
		placed.forEach((p, i) => {
			expect(p.ribbon.ends).toEqual(ribbons[i]!.ends);
			expect(p.shape.connectors.length).toBe(1);
		});
	});
});

describe("a different caption between two same-caption lanes does not split the block", () => {
	const ribbons = [
		lane("a", "1", { label: "return" }),
		lane("b", "2", { label: "throw" }),
		lane("c", "3", { label: "return" }),
	];
	const placed = placedOf(ribbons);

	it("groups by (wall, key) — 'return' shares one plateau, 'throw' keeps its own", () => {
		// ONE grouping law: the key is the caption, not row adjacency. a and c are
		// twins inside one wall even with b between them; b is a block of its own.
		expect(placed.filter((p) => p.shape.caption !== null).length).toBe(2);
		expect(placed[0]!.slot.top).toBe(placed[2]!.slot.top);
		expect(placed[1]!.slot.top).not.toBe(placed[0]!.slot.top);
	});
});

describe("same caption but non-adjacent lanes stay separate plateaus", () => {
	const ribbons = [lane("a", "1"), lane("b", "6")];
	const placed = placedOf(ribbons);

	it("does not merge lanes whose rows are far apart", () => {
		expect(placed[0]!.slot.top).not.toBe(placed[1]!.slot.top);
		expect(placed.filter((p) => p.shape.caption !== null).length).toBe(2);
	});
});

// ── THE PLATEAU HUGS ITS ROWS ──────────────────────────────────────────────
//
// A shared plateau is exactly as tall as the rows it covers. It must never grow
// a headroom band of its own (the packing band adds headroom OUTSIDE it), and
// two lanes may only share it when their rows are truly adjacent — no skipped
// row, and no gap on either side.

/** Full-height row boxes: the union of two adjacent rows is exactly 2×ROW. */
const tallBox = (index: number, column: string): Box => ({
	top: index * ROW,
	bottom: index * ROW + ROW,
	left: column === "0" ? 0 : 200,
	right: column === "0" ? 100 : 300,
});
const tallLookup: AnchorLookup = (column, id) => {
	const n = Number(id);
	return Number.isInteger(n) && n >= 1 && n <= 8 ? tallBox(n - 1, column) : null;
};
const tallMeasure = (ribbon: Ribbon, shift: number, thickness?: number, plateau?: number) =>
	measureRibbon({
		ribbon,
		columns,
		lookup: tallLookup,
		rowHeight: ROW,
		shift,
		...(thickness === undefined ? {} : { thickness }),
		...(plateau === undefined ? {} : { plateau }),
	});
const tallPlaced = (ribbons: readonly Ribbon[]) =>
	positionRibbons(
		ribbons.map((ribbon) => ({ ribbon, shape: tallMeasure(ribbon, 0)! })),
		tallMeasure,
		ROW,
		undefined,
		() => [],
	);

describe("(Z2) a shared plateau is exactly as tall as its member rows", () => {
	const ribbons = [lane("a", "1"), lane("b", "2")];
	const placed = tallPlaced(ribbons);
	const height = placed[0]!.slot.bottom - placed[0]!.slot.top;

	it("a 2-row group's plateau height is 2×rowHeight (±1), never more", () => {
		expect(placed[0]!.slot.top).toBe(placed[1]!.slot.top);
		expect(placed[0]!.slot.bottom).toBe(placed[1]!.slot.bottom);
		expect(Math.abs(height - 2 * ROW)).toBeLessThanOrEqual(1);
		expect(height).toBeLessThanOrEqual(2 * ROW + 1);
	});

	it("paints ONE caption, centred in the plateau", () => {
		const captions = placed.filter((p) => p.shape.caption !== null);
		expect(captions.length).toBe(1);
		const centre = (placed[0]!.slot.top + placed[0]!.slot.bottom) / 2;
		expect(Math.abs(captions[0]!.shape.caption!.y - centre)).toBeLessThanOrEqual(6);
	});
});

describe("(Z2) ONE uncovered row does not split a wall; TWO do", () => {
	// The wall law: fewer than RIBBON.WallGapRows (2) uncovered rows keep lanes
	// in one wall, so they may share a plateau.
	it("rows 1 and 3 (one uncovered row) share one plateau and one caption", () => {
		const placed = tallPlaced([lane("a", "1"), lane("b", "3")]);
		expect(placed[0]!.slot.top).toBe(placed[1]!.slot.top);
		expect(placed.filter((p) => p.shape.caption !== null).length).toBe(1);
	});

	it("rows 1 and 4 (two uncovered rows) get two distinct plateaus", () => {
		const placed = tallPlaced([lane("a", "1"), lane("b", "4")]);
		expect(placed[0]!.slot.top).not.toBe(placed[1]!.slot.top);
		expect(placed.filter((p) => p.shape.caption !== null).length).toBe(2);
	});
});

describe("(Z2) the wall follows a unit's FIRST interval, not its widest column", () => {
	// Column 0 rows 1↔2 are adjacent; column 1 rows 1↔6 are six rows apart. The
	// wall is one shared vertical axis, so b starts in the same wall as a: both
	// share ONE plateau, measured from their REAL rows.
	const a: Ribbon = {
		id: "a",
		tone: "duplicate",
		label: "return",
		ends: [
			{ column: "0", rows: ["1"] },
			{ column: "1", rows: ["1"] },
		],
	};
	const b: Ribbon = {
		id: "b",
		tone: "duplicate",
		label: "return",
		ends: [
			{ column: "0", rows: ["2"] },
			{ column: "1", rows: ["6"] },
		],
	};
	const placed = tallPlaced([a, b]);

	it("shares one plateau and paints one caption", () => {
		expect(placed[0]!.slot.top).toBe(placed[1]!.slot.top);
		expect(placed.filter((p) => p.shape.caption !== null).length).toBe(1);
	});
});

describe("(Z2) a synthetic gap tip does not inflate the plateau", () => {
	// A ONE-SIDED lane's synthetic gap end can sit far from its real row (it hugs
	// the opposite block). The shared plateau must be measured from the REAL
	// rows only, so two adjacent one-sided lanes give a 2-row-tall plateau.
	const laneOne: Ribbon = { id: "one", tone: "unique", label: "property", ends: [{ column: "0", rows: ["1"] }] };
	const laneTwo: Ribbon = { id: "two", tone: "unique", label: "property", ends: [{ column: "0", rows: ["2"] }] };
	// Column 1 has a far block (rows 1..8) the gap tips hug.
	const blockLookup: AnchorLookup = (column, id) => {
		const n = Number(id);
		return Number.isInteger(n) && n >= 1 && n <= 8 ? tallBox(n - 1, column) : null;
	};
	const measureWith = (ribbon: Ribbon, shift: number, thickness?: number, plateau?: number) =>
		measureRibbon({
			ribbon,
			columns,
			lookup: blockLookup,
			rowHeight: ROW,
			shift,
			placed: new Map<string, readonly string[]>([["1", ["1", "2", "3", "4", "5", "6", "7", "8"]]]),
			...(thickness === undefined ? {} : { thickness }),
			...(plateau === undefined ? {} : { plateau }),
		});
	const placed = positionRibbons(
		[laneOne, laneTwo].map((ribbon) => ({ ribbon, shape: measureWith(ribbon, 0)! })),
		measureWith,
		ROW,
		undefined,
		() => [],
	);

	it("heights the plateau from the real rows, not the gap tips", () => {
		const height = placed[0]!.slot.bottom - placed[0]!.slot.top;
		expect(Math.abs(height - 2 * ROW)).toBeLessThanOrEqual(1);
	});
});
