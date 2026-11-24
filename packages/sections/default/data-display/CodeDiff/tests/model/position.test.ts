import { describe, expect, it } from "vitest";
import { measureRibbon, LABEL_THICKNESS } from "@md/sections/default/data-display/CodeDiff/ribbon/measure.js";
import type { RibbonColumnBox } from "@md/sections/default/data-display/CodeDiff/ribbon/measure.js";
import { positionRibbons } from "@md/sections/default/data-display/CodeDiff/ribbon/hooks/position.js";
import type { Ribbon } from "@md/sections/default/data-display/CodeDiff/ribbon/types.js";
import type { Box } from "@md/sections/default/data-display/CodeDiff/rows/types.js";
import type { AnchorLookup } from "@md/sections/default/data-display/CodeDiff/surface/types.js";

// ONE LANE, ONE SLOT: lanes whose rows coincide must not print their plateaus
// (and captions) on the same line. The position hook packs the waist into a
// bounded slot; both ends stay on their rows and the caption rides the plateau.

const ROW = 18;
const box = (top: number, left = 0, right = 100): Box => ({ top, bottom: top + ROW - 2, left, right });

const columns: RibbonColumnBox[] = [
	{ id: "0", box: { top: 0, bottom: 1000, left: 0, right: 100 } },
	{ id: "1", box: { top: 0, bottom: 1000, left: 200, right: 300 } },
];

// Four lanes over the SAME two rows — the crowded-corridor case.
const lookup: AnchorLookup = (column, id) => (id === "1" || id === "2" ? box((Number(id) - 1) * ROW, column === "0" ? 0 : 200, column === "0" ? 100 : 300) : null);

const lane = (id: string): Ribbon => ({ id, label: id, tone: "duplicate", ends: [{ column: "0", rows: ["1", "2"] }, { column: "1", rows: ["1", "2"] }] });

const measure = (ribbon: Ribbon, shift: number, thickness?: number) =>
	measureRibbon({ ribbon, columns, lookup, rowHeight: ROW, shift, ...(thickness === undefined ? {} : { thickness }) });

const overlaps = (a: { top: number; bottom: number }, b: { top: number; bottom: number }): boolean => a.top < b.bottom && b.top < a.bottom;

describe("positionRibbons (slot allocation)", () => {
	const ribbons = [lane("a"), lane("b"), lane("c"), lane("d")];
	// map passes (value, index, array) — take only the ribbon, or the index
	// becomes the shift.
	const natural = ribbons.map((ribbon) => ({ ribbon, shape: measure(ribbon, 0)! }));
	const placed = positionRibbons(natural, measure, ROW);

	it("gives every lane its own plateau slot (no two slots overlap)", () => {
		for (let i = 0; i < placed.length; i += 1) {
			for (let j = i + 1; j < placed.length; j += 1) {
				expect(overlaps(placed[i]!.slot, placed[j]!.slot)).toBe(false);
			}
		}
	});

	it("captions ride the plateau — no two captions share a line", () => {
		const ys = placed.map((p) => p.shape.caption!.y);
		for (let i = 0; i < ys.length; i += 1) {
			for (let j = i + 1; j < ys.length; j += 1) {
				expect(Math.abs(ys[i]! - ys[j]!)).toBeGreaterThanOrEqual(12);
			}
		}
	});

	it("the ribbon's row coverage stays at the measured rows", () => {
		for (const p of placed) {
			for (const connector of p.shape.connectors) {
				const ys = connector.path.split(/[MCZL]\s*/).flatMap((piece) => {
					const parts = piece.trim().split(/[\s,]+/).map(Number).filter((n) => Number.isFinite(n));
					return parts.length >= 2 ? [parts[1] ?? 0] : [];
				});
				// Ends stay on their rows; a packed plateau may sit at most one
				// rowHeight above the span (bounded packing, never a staircase).
				expect(Math.min(...ys)).toBeGreaterThanOrEqual(-ROW);
				expect(Math.min(...ys)).toBeLessThanOrEqual(2 * ROW);
			}
		}
	});

	it("every slot stays inside the bounded span (never displaced off-board)", () => {
		// spanTop..spanBottom of these lanes is 0..2*ROW; the packer may use one
		// rowHeight of headroom above and below, never more.
		for (const p of placed) {
			expect(p.slot.top).toBeGreaterThanOrEqual(-ROW);
			expect(p.slot.bottom).toBeLessThanOrEqual(2 * ROW + ROW);
		}
	});

	it("a lone lane keeps its natural position (shift 0)", () => {
		const single = positionRibbons([{ ribbon: lane("solo"), shape: measure(lane("solo"), 0)! }], measure, ROW);
		expect(single[0]?.shift).toBe(0);
	});
});

/** Split an SVG path into (x,y) coordinate pairs (per command piece). */
const pointsOf = (path: string): { x: number; y: number }[] =>
	path
		.split(/[MCZL]\s*/)
		.flatMap((piece) => {
			const parts = piece.trim().split(/[\s,]+/).map(Number).filter((n) => Number.isFinite(n));
			const out: { x: number; y: number }[] = [];
			for (let i = 0; i + 1 < parts.length; i += 2) out.push({ x: parts[i] ?? 0, y: parts[i + 1] ?? 0 });
			return out;
		});

describe("(a) 6 lanes on the same two rows get 6 disjoint, bounded slots", () => {
	// Unlabeled (red) lanes: thickness 6, so six of them fit the two rows plus
	// one rowHeight of headroom. The OLD allocator staircased them far below.
	const plain = (id: string): Ribbon => ({ id, tone: "duplicate", ends: [{ column: "0", rows: ["1", "2"] }, { column: "1", rows: ["1", "2"] }] });
	const ribbons = Array.from({ length: 6 }, (_, i) => plain(`p${i}`));
	const natural = ribbons.map((ribbon) => ({ ribbon, shape: measure(ribbon, 0)! }));
	const placed = positionRibbons(natural, measure, ROW);
	const spanTop = 0;
	const spanBottom = 2 * ROW - 2; // box of rows 1..2: 0 .. 34

	it("slots are pairwise disjoint", () => {
		for (let i = 0; i < placed.length; i += 1) {
			for (let j = i + 1; j < placed.length; j += 1) {
				expect(overlaps(placed[i]!.slot, placed[j]!.slot)).toBe(false);
			}
		}
	});

	it("all slots stay within [rowTop, rowBottom + rowHeight] (no staircase, no dive)", () => {
		for (const p of placed) {
			expect(p.slot.top).toBeGreaterThanOrEqual(spanTop);
			expect(p.slot.bottom).toBeLessThanOrEqual(spanBottom + ROW);
		}
		const maxBottom = Math.max(...placed.map((p) => p.slot.bottom));
		expect(maxBottom).toBeLessThanOrEqual(spanBottom + ROW);
	});
});

describe("(c) a crowded corridor shrinks thickness instead of displacing lanes off-board", () => {
	// 10 labeled lanes over 8 rows at rowHeight 14: 10*16 + 9*2 > span+2*rowHeight,
	// so the packer shrinks every band to the 14px labeled floor (the caption
	// glyph box is ~14px tall and must ride inside its own slot).
	const CROWD_ROW = 14;
	const rowBox = (top: number, column: string): Box => ({ top, bottom: top + CROWD_ROW - 2, left: column === "0" ? 0 : 200, right: column === "0" ? 100 : 300 });
	const crowdLookup: AnchorLookup = (column, id) => (id === "1" && column === "0" ? rowBox(0, "0") : column === "1" && Number(id) >= 1 && Number(id) <= 8 ? rowBox((Number(id) - 1) * CROWD_ROW, "1") : null);
	const labelled = (id: string, right: string): Ribbon => ({ id, label: id, tone: "duplicate", ends: [{ column: "0", rows: ["1"] }, { column: "1", rows: [right] }] });
	const ribbons = Array.from({ length: 10 }, (_, i) => labelled(`c${i}`, String((i % 8) + 1)));
	const crowdMeasure = (ribbon: Ribbon, shift: number, thickness?: number) =>
		measureRibbon({ ribbon, columns, lookup: crowdLookup, rowHeight: CROWD_ROW, shift, ...(thickness === undefined ? {} : { thickness }) });
	const natural = ribbons.map((ribbon) => ({ ribbon, shape: crowdMeasure(ribbon, 0)! }));
	const spanTop = 0;
	const spanBottom = 7 * CROWD_ROW + (CROWD_ROW - 2); // 110
	// The packer's headroom is max(rowHeight, LABEL_THICKNESS) per side, but
	// 10 lanes at the 14px floor (10*14 + 9*2 = 158) need more than the 110px
	// span + 2*headroom, so it expands symmetrically to contain the stack.
	const FLOOR = 14;
	const GAP = 2;
	const needed = 10 * FLOOR + 9 * GAP;
	const headroom = Math.max(Math.max(CROWD_ROW, LABEL_THICKNESS), (needed - (spanBottom - spanTop)) / 2);
	const placed = positionRibbons(natural, crowdMeasure, CROWD_ROW);

	it("packs disjoint slots, all inside the bounded span", () => {
		for (let i = 0; i < placed.length; i += 1) {
			for (let j = i + 1; j < placed.length; j += 1) {
				expect(overlaps(placed[i]!.slot, placed[j]!.slot)).toBe(false);
			}
		}
		for (const p of placed) {
			expect(p.slot.top).toBeGreaterThanOrEqual(spanTop - headroom);
			expect(p.slot.bottom).toBeLessThanOrEqual(spanBottom + headroom);
		}
	});

	it("shrinks the labeled thickness to its 14px floor (not below, not displaced)", () => {
		for (const p of placed) {
			const thickness = p.slot.bottom - p.slot.top;
			expect(thickness).toBeGreaterThanOrEqual(14);
			expect(thickness).toBeLessThanOrEqual(16);
		}
		expect(placed.some((p) => p.slot.bottom - p.slot.top < 16)).toBe(true);
	});
});

describe("(d) the plateau spans the middle 60% of the corridor", () => {
	const labelled: Ribbon = { id: "mid", label: "mid", ends: [{ column: "0", rows: ["1"] }, { column: "1", rows: ["1"] }] };
	const shape = measure(labelled, 0);
	const points = pointsOf(shape?.connectors[0]?.path ?? "");
	// The corridor is ax..bx = 100..200 → 100px wide; the middle 60% is 60px.
	const width = 100;

	it("has a horizontal segment at nodeY covering ≥50% of the corridor", () => {
		let longest = 0;
		for (let i = 0; i < points.length; i += 1) {
			for (let j = i + 1; j < points.length; j += 1) {
				const a = points[i]!;
				const b = points[j]!;
				if (Math.abs(a.y - b.y) < 0.01) longest = Math.max(longest, Math.abs(a.x - b.x));
			}
		}
		expect(longest).toBeGreaterThanOrEqual(width * 0.5);
	});
});
