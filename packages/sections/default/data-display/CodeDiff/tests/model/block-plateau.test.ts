import { describe, expect, it } from "vitest";
import { measureRibbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure.js";
import type { RibbonColumnBox } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure.js";
import { positionRibbons } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/position.js";
import type { Positioned } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/position.js";
import { RIBBON } from "@md-code/sections/default/data-display/CodeDiff/constants.js";
import type { Ribbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";
import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import type { AnchorLookup } from "@md-code/sections/default/data-display/CodeDiff/surface/types.js";

// ── ONE BLOCK, ONE FLAT BAND ───────────────────────────────────────────────
//
// Six units with the SAME caption and tone over six adjacent rows form ONE
// block. THE LAW: every unit of the block paints the SAME flat plateau — one
// `nodeY` and one `half` — and only its first member carries the caption,
// centred in the block's slot. Each unit's own ends never leave their rows.
//
// The old geometry shifted every unit by its own natural centre; units whose
// `center` was not the midpoint of their ends (plus `round()` noise) fanned out
// over dozens of pixels. An ABSOLUTE plateau erases that: the spread is 0.

const ROW = 18;
/** A row box's painted height (the inter-line gap keeps the last 2px free). */
const ROW_BODY = ROW - 2;
const UNITS = 6;
const CORRIDOR_LEFT = 100;
const CORRIDOR_RIGHT = 200;
/** The middle third of the corridor: where the flat plateau runs. */
const MIDDLE_FROM = (2 * CORRIDOR_LEFT + CORRIDOR_RIGHT) / 3;
const MIDDLE_TO = (CORRIDOR_LEFT + 2 * CORRIDOR_RIGHT) / 3;
/** Baseline offset that centres a caption glyph box in its slot. */
const GLYPH_DROP = (RIBBON.CaptionBaseline - RIBBON.CaptionDescent) / 2;
/** Samples taken along each path segment (so a range of x sees the flat run). */
const STEPS_PER_SEGMENT = 16;

const columns: RibbonColumnBox[] = [
	{ id: "0", box: { top: 0, bottom: 1000, left: 0, right: CORRIDOR_LEFT } },
	{ id: "1", box: { top: 0, bottom: 1000, left: CORRIDOR_RIGHT, right: 300 } },
];

const columnBoxOf = (column: string): Box =>
	columns.find((entry) => entry.id === column)?.box ?? { top: 0, bottom: 0, left: 0, right: 0 };

/** Row `n` (1-based) sits at `(n − 1) * ROW`; every column spans its own box. */
const rowBox = (row: number, column: string): Box => {
	const columnBox = columnBoxOf(column);
	return { top: (row - 1) * ROW, bottom: (row - 1) * ROW + ROW_BODY, left: columnBox.left, right: columnBox.right };
};

const lookup: AnchorLookup = (column, id) => {
	const row = Number(id);
	return Number.isInteger(row) && row >= 1 && row <= UNITS ? rowBox(row, column) : null;
};

/** Unit `i` ties row `i + 1` on both columns. */
const unit = (i: number): Ribbon => ({
	id: `x${i}`,
	tone: "duplicate",
	label: "x",
	ends: [
		{ column: "0", rows: [String(i + 1)] },
		{ column: "1", rows: [String(i + 1)] },
	],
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

const ribbons = Array.from({ length: UNITS }, (_, i) => unit(i));
const natural = ribbons.map((ribbon) => ({ ribbon, shape: measure(ribbon, 0)! }));
const placed = positionRibbons(natural, measure, ROW, undefined, () => []);

type Point = { x: number; y: number };

const lerp = (from: Point, to: Point, t: number): Point => ({
	x: from.x + (to.x - from.x) * t,
	y: from.y + (to.y - from.y) * t,
});

const cubicAt = (from: Point, c1: Point, c2: Point, to: Point, t: number): Point => {
	const u = 1 - t;
	const a = u * u * u;
	const b = 3 * u * u * t;
	const c = 3 * u * t * t;
	const d = t * t * t;
	return { x: a * from.x + b * c1.x + c * c2.x + d * to.x, y: a * from.y + b * c1.y + c * c2.y + d * to.y };
};

const sampled = (pointAt: (t: number) => Point): Point[] =>
	Array.from({ length: STEPS_PER_SEGMENT }, (_, i) => pointAt((i + 1) / STEPS_PER_SEGMENT));

/** Every point ALONG a path (lines and cubics sampled, not just vertices). */
const sampledPoints = (path: string): Point[] => {
	// Whitespace-separated tokens: a command letter, then its numbers.
	const tokens = path.trim().split(/\s+/);
	const points: Point[] = [];
	const number = (index: number): number => Number(tokens[index] ?? 0);
	let at: Point = { x: 0, y: 0 };
	let cursor = 0;
	while (cursor < tokens.length) {
		const command = tokens[cursor];
		cursor += 1;
		if (command === "M" || command === "L") {
			const next: Point = { x: number(cursor), y: number(cursor + 1) };
			cursor += 2;
			// An "M" JUMPS to its point; only an "L" draws a segment.
			points.push(...(command === "M" ? [next] : sampled((t) => lerp(at, next, t))));
			at = next;
			continue;
		}
		if (command === "C") {
			const c1: Point = { x: number(cursor), y: number(cursor + 1) };
			const c2: Point = { x: number(cursor + 2), y: number(cursor + 3) };
			const next: Point = { x: number(cursor + 4), y: number(cursor + 5) };
			cursor += 6;
			points.push(...sampled((t) => cubicAt(at, c1, c2, next, t)));
			at = next;
			continue;
		}
		// "Z" only closes the sampled shape: no new geometry to read.
	}
	return points;
};

const pathOf = (entry: Positioned): string => entry.shape.connectors[0]?.path ?? "";
const centreOf = (entry: Positioned): number => (entry.slot.top + entry.slot.bottom) / 2;

describe("one block → one flat plateau (the fan is gone)", () => {
	it("gives all six units ONE slot", () => {
		const first = placed[0]!.slot;
		for (const entry of placed) {
			expect(entry.slot.top).toBe(first.top);
			expect(entry.slot.bottom).toBe(first.bottom);
		}
	});

	it("paints the SAME flat band in the middle third of the corridor for every unit", () => {
		const band = (entry: Positioned): { top: number; bottom: number } => {
			const ys = sampledPoints(pathOf(entry))
				.filter((point) => point.x >= MIDDLE_FROM && point.x <= MIDDLE_TO)
				.map((point) => point.y);
			expect(ys.length).toBeGreaterThan(0);
			return { top: Math.min(...ys), bottom: Math.max(...ys) };
		};
		const first = band(placed[0]!);
		for (const entry of placed) {
			const current = band(entry);
			expect(current.top).toBeCloseTo(first.top, 2);
			expect(current.bottom).toBeCloseTo(first.bottom, 2);
		}
	});

	it("carries exactly ONE caption, centred in the shared slot", () => {
		const captioned = placed.filter((entry) => entry.shape.caption !== null && entry.shape.caption.text.length > 0);
		expect(captioned.length).toBe(1);
		expect(Math.abs(captioned[0]!.shape.caption!.y - GLYPH_DROP - centreOf(placed[0]!))).toBeLessThanOrEqual(0.6);
	});

	it("keeps every unit's ends on its own rows", () => {
		placed.forEach((entry, i) => {
			const ys = sampledPoints(pathOf(entry))
				.filter((point) => point.x <= CORRIDOR_LEFT)
				.map((point) => point.y);
			expect(Math.abs(Math.min(...ys) - i * ROW)).toBeLessThanOrEqual(0.6);
			expect(Math.abs(Math.max(...ys) - (i * ROW + ROW_BODY))).toBeLessThanOrEqual(0.6);
		});
	});
});
