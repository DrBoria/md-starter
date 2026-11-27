// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { renderBoard, codeColumn } from "./helpers.js";
import {
	layoutColumn,
	layoutLookup,
	layoutRowBoxes,
} from "@md-code/sections/default/data-display/CodeDiff/surface/measure.js";
import { anchorKey } from "@md-code/sections/default/data-display/CodeDiff/surface/types.js";
import type {
	AnchorLookup,
	FoldBox,
	SurfaceLayout,
} from "@md-code/sections/default/data-display/CodeDiff/surface/types.js";
import { measureRibbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure.js";
import type { RibbonColumnBox } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure.js";
import type {
	MeasuredRibbon,
	Ribbon,
	RibbonConnector,
} from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";
import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";

// ── FOLLOW: THE BACKDROP HAS NO SCROLL OF ITS OWN, IT FOLLOWS EVERY COLUMN ─
//
// The ribbon layer is a FIXED overlay inside the frame (`overflow: hidden`): it
// never scrolls and owns no scroll range. The only scrollers are the columns'
// inner panes, and a repaint reads EACH pane's own `scrollTop` — so a ribbon end
// that names column X moves by exactly column X's scroll. Two columns scrolled
// by different amounts keep two different ends, each on its own rows.

const ROW_HEIGHT = 16;
/** The corridor's edges: the left end lives at x ≤ 200, the right one at x ≥ 300. */
const LEFT_END_MAX_X = 200;
const RIGHT_END_MIN_X = 300;

const box = (top: number, bottom: number, left: number, right: number): Box => ({ top, bottom, left, right });

/** The surface measured by hand, in content coordinates: what `measureLayout`
 *  reports for two 1000px panes, each holding one 16px row (`r1`) at y=100. */
const surfaceOf = (): SurfaceLayout => ({
	columns: new Map([
		["0", box(0, 1000, 0, 200)],
		["1", box(0, 1000, 300, 500)],
	]),
	anchors: new Map([
		[anchorKey("0", "r1"), box(100, 116, 0, 200)],
		[anchorKey("1", "r1"), box(100, 116, 300, 500)],
	]),
	folds: new Map<string, readonly FoldBox[]>(),
});

/** The columns' extents as the ribbon measure wants them, read from the layout. */
const ribbonColumnsOf = (layout: SurfaceLayout): RibbonColumnBox[] =>
	[...layout.columns.entries()].map(([id, column]) => ({ id, box: column }));

const LONE: Ribbon = {
	id: "r",
	label: "x",
	tone: "duplicate",
	ends: [
		{ column: "0", rows: ["r1"] },
		{ column: "1", rows: ["r1"] },
	],
};

const measuredOf = (lookup: AnchorLookup, columns: readonly RibbonColumnBox[]): MeasuredRibbon => {
	const measured = measureRibbon({ ribbon: LONE, columns, lookup, rowHeight: ROW_HEIGHT });
	if (measured === null) throw new Error("the ribbon must be on screen");
	return measured;
};

const connectorOf = (shape: MeasuredRibbon): RibbonConnector => {
	const first = shape.connectors[0];
	if (first === undefined) throw new Error(`ribbon ${shape.id} has no connector`);
	return first;
};

interface Pt {
	readonly x: number;
	readonly y: number;
}

/** The absolute coordinate pairs of an SVG `d`, in order: a `d` alternates x, y,
 *  so every second number (from index 1) is a y-coordinate. Command letters are
 *  dropped by `Number` (they read as NaN). */
const pointsOf = (d: string): Pt[] => {
	const numbers = d
		.split(/\s+/)
		.map(Number)
		.filter((n) => !Number.isNaN(n));
	const points: Pt[] = [];
	for (let i = 0; i + 1 < numbers.length; i += 2) {
		const x = numbers[i];
		const y = numbers[i + 1];
		if (x === undefined || y === undefined) break;
		points.push({ x, y });
	}
	return points;
};

/** The y-range of the points inside ONE end's own column. The cubic controls
 *  live in the corridor, so this reads the row coverage only. */
const endSpread = (points: readonly Pt[], side: "left" | "right"): { min: number; max: number } => {
	const ys = points.filter((p) => (side === "left" ? p.x <= LEFT_END_MAX_X : p.x >= RIGHT_END_MIN_X)).map((p) => p.y);
	return { min: Math.min(...ys), max: Math.max(...ys) };
};

interface OverflowStyle {
	readonly shorthand: string;
	readonly x: string;
	readonly y: string;
}

/** The computed overflow of an element: the shorthand and both longhands
 *  (jsdom's cssstyle expands the shorthand, so the axes are readable). */
const overflowOf = (element: Element): OverflowStyle => {
	const style = getComputedStyle(element);
	return { shorthand: style.overflow, x: style.overflowX, y: style.overflowY };
};

const frameOf = (container: HTMLElement): HTMLElement => {
	const frame = container.firstElementChild;
	if (!(frame instanceof HTMLElement)) throw new Error("the board has no frame");
	return frame;
};

/** Every column's inner pane: the ONE scroller of that column. */
const panesOf = (container: HTMLElement): HTMLElement[] =>
	[...container.querySelectorAll("[data-column]")].map((cell) => {
		const pane = cell.firstElementChild;
		if (!(pane instanceof HTMLElement)) throw new Error("a column has no inner pane");
		return pane;
	});

describe("scroll follow: the backdrop has no scroll of its own and follows every column", () => {
	const ribbonsOf = (count: number): Ribbon[] =>
		Array.from({ length: count }, (_, i) => ({
			id: `r${i}`,
			label: `lane ${i}`,
			tone: "duplicate",
			ends: [
				{ column: "0", rows: ["1"] },
				{ column: "1", rows: ["1"] },
			],
		}));

	const renderTwoColumns = (count: number) =>
		render(
			renderBoard({
				columns: [codeColumn("0", ["a", "b", "c"]), codeColumn("1", ["a", "b", "c"])],
				ribbons: ribbonsOf(count),
				config: { boardHeight: "300px", foldUnconnected: false },
			}),
		);

	it("A1 — the frame hosts no backdrop scroll container: no sync pane, no scroll backdrop, hidden overflow, SVG as a direct child", () => {
		const { container } = renderTwoColumns(4);
		expect(container.querySelector("[data-sync-pane]")).toBeNull();
		expect(container.querySelector("[data-scroll-backdrop]")).toBeNull();
		const frame = frameOf(container);
		expect(overflowOf(frame).shorthand).toBe("hidden");
		const svg = container.querySelector("svg");
		expect(svg).not.toBeNull();
		expect(svg?.parentElement).toBe(frame);
	});

	it("A2 — each column's inner pane is the only scroller and scrolls vertically", () => {
		const { container } = renderTwoColumns(3);
		const panes = panesOf(container);
		expect(panes.length).toBe(2);
		for (const pane of panes) {
			expect(pane).toBeInstanceOf(HTMLElement);
			expect(overflowOf(pane).y).toBe("auto");
		}
	});

	it("B1 — each end is shifted by ITS OWN column's scrollTop (40 → y 60, 90 → y 10)", () => {
		const layout = surfaceOf();
		const lookup = layoutLookup(
			layout,
			new Map([
				["0", 40],
				["1", 90],
			]),
		);
		expect(lookup("0", "r1")).toEqual(box(60, 76, 0, 200));
		expect(lookup("1", "r1")).toEqual(box(10, 26, 300, 500));
		const points = pointsOf(connectorOf(measuredOf(lookup, ribbonColumnsOf(layout))).path);
		expect(points[0]).toEqual({ x: 0, y: 60 });
		expect(endSpread(points, "left")).toEqual({ min: 60, max: 76 });
		expect(endSpread(points, "right")).toEqual({ min: 10, max: 26 });
	});

	it("B2 — with both panes unscrolled every end sits on its own row (100..116)", () => {
		const layout = surfaceOf();
		const lookup = layoutLookup(
			layout,
			new Map([
				["0", 0],
				["1", 0],
			]),
		);
		const points = pointsOf(connectorOf(measuredOf(lookup, ribbonColumnsOf(layout))).path);
		expect(points[0]).toEqual({ x: 0, y: 100 });
		expect(endSpread(points, "left")).toEqual({ min: 100, max: 116 });
		expect(endSpread(points, "right")).toEqual({ min: 100, max: 116 });
	});

	it("B3 — the board's row bounds are the SHIFTED row boxes, while a column box stays the whole pane", () => {
		const layout = surfaceOf();
		const boxes = layoutRowBoxes(
			layout,
			new Map([
				["0", 40],
				["1", 90],
			]),
		);
		expect(boxes.map((b) => b.top).sort((a, b) => a - b)).toEqual([10, 60]);
		expect(boxes.map((b) => b.bottom).sort((a, b) => a - b)).toEqual([26, 76]);
		expect(layoutColumn(layout, "0")).toEqual(box(0, 1000, 0, 200));
		expect(layoutColumn(layout, "missing")).toBeNull();
	});

	it("B4 — an end moves by exactly its own column's scrollTop", () => {
		const layout = surfaceOf();
		const columns = ribbonColumnsOf(layout);
		for (const scrollTop of [0, 17, 250]) {
			const lookup = layoutLookup(
				layout,
				new Map([
					["0", scrollTop],
					["1", scrollTop],
				]),
			);
			const points = pointsOf(connectorOf(measuredOf(lookup, columns)).path);
			expect(endSpread(points, "left").min).toBe(100 - scrollTop);
			expect(endSpread(points, "right").min).toBe(100 - scrollTop);
		}
	});

	it("C1 — the frame is not a scroll container on either axis", () => {
		const { container } = renderTwoColumns(3);
		const overflow = overflowOf(frameOf(container));
		expect(overflow.x).toBe("hidden");
		expect(overflow.y).toBe("hidden");
	});
});
