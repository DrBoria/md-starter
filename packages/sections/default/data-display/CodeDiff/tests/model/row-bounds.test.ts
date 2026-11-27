// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { sceneOf } from "@md-code/sections/default/data-display/CodeDiff/ribbon/scene.js";
import type { RibbonContext } from "@md-code/sections/default/data-display/CodeDiff/ribbon/context.js";
import type { RibbonColumnBox } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure.js";
import type { ToneApi } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/tone.js";
import type { Column } from "@md-code/sections/default/data-display/CodeDiff/columns/types.js";
import type { Ribbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";
import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import type { AnchorLookup, SurfaceLayout } from "@md-code/sections/default/data-display/CodeDiff/surface/types.js";
import { layoutRowBoxes } from "@md-code/sections/default/data-display/CodeDiff/surface/measure.js";

// THE BOARD'S BOUNDS ARE THE VISIBLE ROWS, not the column pane. The pane is the
// whole scrollable area (1078px tall in the real board); the rows are only the
// first..last rendered line. A crowded corridor packs its slots AND captions
// inside [firstRowTop, lastRowBottom] — never into the empty pane below the code.

const ROW = 14;
const ROWS = 8;
const firstRowTop = 0;
const lastRowBottom = (ROWS - 1) * ROW + ROW - 2; // 110
const PANE_BOTTOM = 1078;

const rowBox = (row: number, column: string): Box => ({
	top: row * ROW,
	bottom: row * ROW + ROW - 2,
	left: column === "0" ? 0 : 200,
	right: column === "0" ? 100 : 300,
});

const columnCells: RibbonColumnBox[] = [
	{ id: "0", box: { top: 0, bottom: PANE_BOTTOM, left: 0, right: 100 } },
	{ id: "1", box: { top: 0, bottom: PANE_BOTTOM, left: 200, right: 300 } },
];

/** Every rendered row is an anchor; the lookup hands back its screen box. */
const lookup: AnchorLookup = (column, id) => {
	const row = Number(id) - 1;
	if (column !== "0" && column !== "1") return null;
	if (!Number.isInteger(row) || row < 0 || row >= ROWS) return null;
	return rowBox(row, column);
};

/** The bounds INPUT: the rendered rows' extents (never the pane). */
const rowBoxes: Box[] = [];
for (const column of ["0", "1"]) for (let row = 0; row < ROWS; row += 1) rowBoxes.push(rowBox(row, column));

const rows = Array.from({ length: ROWS }, (_, i) => ({ id: String(i + 1), text: `line ${i + 1}` }));
const columns: Column[] = [
	{ id: "0", rows },
	{ id: "1", rows },
];

/** Six LABELED lanes all spanning the SAME rows: a maximally crowded corridor. */
const crowded = (id: string): Ribbon => ({
	id,
	label: id,
	tone: "duplicate",
	ends: [
		{ column: "0", rows: rows.map((r) => r.id) },
		{ column: "1", rows: rows.map((r) => r.id) },
	],
});
const ribbons = Array.from({ length: 6 }, (_, i) => crowded(`c${i}`));

const colour = { fill: "rgba(1,2,3,0.2)", hot: "rgba(1,2,3,0.4)" };
const tone: ToneApi = {
	toneOf: () => "duplicate",
	colorOfKey: () => colour,
	fillOf: () => colour.fill,
	hotOf: () => colour.hot,
};

const ctxWith = (
	cells: RibbonColumnBox[],
	boxes: readonly Box[] = rowBoxes,
	lanes: readonly Ribbon[] = ribbons,
): RibbonContext => ({
	ribbons: lanes,
	columns,
	columnBoxes: cells,
	lookup,
	rowBoxes: boxes,
	rowHeight: ROW,
	tone,
	hotRibbon: null,
	hotBlock: null,
	hotRows: new Set<string>(),
	foldsOf: () => [],
});

describe("board bounds come from the VISIBLE ROWS, not the column pane", () => {
	const scene = sceneOf(ctxWith(columnCells));

	it("every slot stays inside [firstRowTop, lastRowBottom]", () => {
		expect(scene.measured.length).toBe(ribbons.length);
		for (const p of scene.measured) {
			expect(p.slot.top).toBeGreaterThanOrEqual(firstRowTop);
			expect(p.slot.bottom).toBeLessThanOrEqual(lastRowBottom);
		}
	});

	it("every caption rides inside [firstRowTop, lastRowBottom]", () => {
		for (const p of scene.measured) {
			expect(p.shape.caption).not.toBeNull();
			expect(p.shape.caption?.y).toBeGreaterThanOrEqual(firstRowTop);
			expect(p.shape.caption?.y).toBeLessThanOrEqual(lastRowBottom);
		}
	});

	it("the pane height is NOT the bounds: a taller pane changes no slot", () => {
		expect(PANE_BOTTOM).toBeGreaterThan(lastRowBottom);
		const taller = sceneOf(
			ctxWith(columnCells.map((c) => ({ id: c.id, box: c.box === null ? null : { ...c.box, bottom: 5000 } }))),
		);
		expect(taller.measured.map((p) => p.slot)).toEqual(scene.measured.map((p) => p.slot));
	});

	it("using the column pane as bounds (the old input) would leak slots below the last row", () => {
		// The leak needs a stack that OVERFLOWS its wall: 12 blocks cannot hold 14px
		// caption slots inside 8 rows, so a taller bound lets them paint below the rows.
		const lanes = Array.from({ length: 12 }, (_, i) => crowded(`p${i}`));
		const paneBoxes = columnCells.flatMap((c) => (c.box === null ? [] : [c.box]));
		const leaky = sceneOf(ctxWith(columnCells, paneBoxes, lanes));
		expect(Math.max(...leaky.measured.map((p) => p.slot.bottom))).toBeGreaterThan(lastRowBottom);
	});
});

describe("W1a-contain: the scene's painted extent NEVER exceeds the real rows (10 labeled lanes / 5 rows)", () => {
	// The band is the rows' own extent and never grows: the one fit law keeps
	// the first k captions readable and degrades the overflow to thin lanes.
	// The painted extent therefore never exceeds the code's own content — a
	// synced scroll can never detach a ribbon from its rows.
	const FIVE = 5;
	const BROW = 18;
	const FIRST = 100;
	const LAST_ROW_BOTTOM = FIRST + FIVE * BROW - 2;
	const rows5 = Array.from({ length: FIVE }, (_, i) => ({ id: String(i + 1), text: `line ${i + 1}` }));
	const cols5: Column[] = [
		{ id: "0", rows: rows5 },
		{ id: "1", rows: rows5 },
	];
	const fbox = (n: number, column: string): Box => ({
		top: FIRST + (n - 1) * BROW,
		bottom: FIRST + (n - 1) * BROW + BROW - 2,
		left: column === "0" ? 0 : 200,
		right: column === "0" ? 100 : 300,
	});
	const fLookup: AnchorLookup = (column, id) => {
		const n = Number(id);
		if (column !== "0" && column !== "1") return null;
		return n >= 1 && n <= FIVE ? fbox(n, column) : null;
	};
	const cells: RibbonColumnBox[] = [
		{ id: "0", box: { top: 0, bottom: PANE_BOTTOM, left: 0, right: 100 } },
		{ id: "1", box: { top: 0, bottom: PANE_BOTTOM, left: 200, right: 300 } },
	];
	const boxes: Box[] = [];
	for (const column of ["0", "1"]) for (let n = 1; n <= FIVE; n += 1) boxes.push(fbox(n, column));
	const many = Array.from({ length: 10 }, (_, i) => ({
		id: `m${i}`,
		label: `m${i}`,
		tone: "duplicate",
		ends: [
			{ column: "0", rows: ["1"] },
			{ column: "1", rows: [String((i % FIVE) + 1)] },
		],
	}));
	const scene = sceneOf({
		ribbons: many,
		columns: cols5,
		columnBoxes: cells,
		lookup: fLookup,
		rowBoxes: boxes,
		rowHeight: BROW,
		tone,
		hotRibbon: null,
		hotBlock: null,
		hotRows: new Set<string>(),
		foldsOf: () => [],
	});

	it("extent.top never rises above the first row", () => {
		expect(scene.extent).not.toBeNull();
		expect(scene.extent!.top).toBeGreaterThanOrEqual(FIRST);
		for (const p of scene.measured) expect(p.slot.top).toBeGreaterThanOrEqual(FIRST);
	});

	it("extent.bottom NEVER exceeds the last row; every caption rides inside the rows", () => {
		expect(scene.extent!.bottom).toBeLessThanOrEqual(LAST_ROW_BOTTOM);
		for (const p of scene.measured) {
			expect(p.slot.bottom).toBeLessThanOrEqual(LAST_ROW_BOTTOM);
			if (p.shape.caption !== null) expect(p.shape.caption.y + 3).toBeLessThanOrEqual(LAST_ROW_BOTTOM);
		}
		const captioned = scene.measured.filter((p) => p.shape.caption !== null);
		expect(captioned.length).toBeGreaterThan(0);
		expect(captioned.length).toBeLessThan(scene.measured.length);
	});
});

describe("a zero-height anchor above the first visible row never lowers the band", () => {
	// A folded row renders a width:0;height:0 data-anchor: a measurement POINT, not
	// a visible row. It must not extend the bounds, or a lane's caption slot is
	// packed above the first visible row.
	const FIRST = 345;
	const ANCHOR = 327;
	const at = (row: number, column: string): Box => ({
		top: FIRST + row * ROW,
		bottom: FIRST + row * ROW + ROW - 2,
		left: column === "0" ? 0 : 200,
		right: column === "0" ? 100 : 300,
	});
	const shifted: AnchorLookup = (column, id) => {
		const row = Number(id) - 1;
		if (column !== "0" && column !== "1") return null;
		if (!Number.isInteger(row) || row < 0 || row >= ROWS) return null;
		return at(row, column);
	};
	const anchors = new Map<string, Box>();
	for (const column of ["0", "1"]) {
		for (let row = 0; row < ROWS; row += 1) anchors.set(`${column}::${row + 1}`, at(row, column));
		// Folded-head anchors: zero height, ABOVE the first visible row.
		anchors.set(`${column}::folded`, { top: ANCHOR, bottom: ANCHOR, left: 0, right: 0 });
	}
	const layout: SurfaceLayout = { columns: new Map(), anchors };
	const visibleOnly: SurfaceLayout = {
		columns: new Map(),
		anchors: new Map([...anchors].filter(([key]) => !key.endsWith("::folded"))),
	};
	const shiftedCtx = (boxes: readonly Box[]): RibbonContext => ({
		ribbons,
		columns,
		columnBoxes: columnCells,
		lookup: shifted,
		rowBoxes: boxes,
		rowHeight: ROW,
		tone,
		hotRibbon: null,
		hotBlock: null,
		hotRows: new Set<string>(),
		foldsOf: () => [],
	});

	it("layoutRowBoxes drops the zero-height anchor: bounds.top is the first real row", () => {
		expect(Math.min(...[...anchors.values()].map((b) => b.top))).toBe(ANCHOR);
		const boxes = layoutRowBoxes(layout, new Map());
		expect(boxes.length).toBe(ROWS * 2);
		expect(boxes.every((b) => b.bottom - b.top > 0.5)).toBe(true);
		expect(Math.min(...boxes.map((b) => b.top))).toBe(FIRST);
	});

	it("slots and captions stay at or below the first visible row", () => {
		const scene = sceneOf(shiftedCtx(layoutRowBoxes(layout, new Map())));
		expect(scene.measured.length).toBe(ribbons.length);
		for (const p of scene.measured) {
			expect(p.slot.top).toBeGreaterThanOrEqual(FIRST);
			expect(p.shape.caption).not.toBeNull();
			expect(p.shape.caption?.y).toBeGreaterThanOrEqual(FIRST);
		}
	});

	it("the folded anchor changes nothing: same slots as a layout without it", () => {
		const withAnchor = sceneOf(shiftedCtx(layoutRowBoxes(layout, new Map())));
		const without = sceneOf(shiftedCtx(layoutRowBoxes(visibleOnly, new Map())));
		expect(withAnchor.measured.map((p) => p.slot)).toEqual(without.measured.map((p) => p.slot));
	});
});
