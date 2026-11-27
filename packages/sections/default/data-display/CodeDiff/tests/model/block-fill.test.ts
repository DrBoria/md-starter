// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { measureRibbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure.js";
import type { RibbonColumnBox } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure.js";
import { positionRibbons } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/position.js";
import type { Positioned } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/position.js";
import { blockPlateaus } from "@md-code/sections/default/data-display/CodeDiff/ribbon/plateau.js";
import { sceneOf } from "@md-code/sections/default/data-display/CodeDiff/ribbon/scene.js";
import { commitScene } from "@md-code/sections/default/data-display/CodeDiff/ribbon/svg.js";
import type { RibbonContext } from "@md-code/sections/default/data-display/CodeDiff/ribbon/context.js";
import type { ToneApi } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/tone.js";
import type { MeasuredRibbon, Ribbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";
import type { Column } from "@md-code/sections/default/data-display/CodeDiff/columns/types.js";
import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import type { AnchorLookup } from "@md-code/sections/default/data-display/CodeDiff/surface/types.js";
import { codeBoard } from "@md/styles/themes";

// ── ONE BLOCK BODY, N SLEEVES ──────────────────────────────────────────────
//
// A block of N units used to paint N full translucent paths whose flat parts
// coincided — alpha stacked into an opaque wall. THE LAW: the block's flat BODY
// is one layer; each unit paints only its own sleeves, cut at the plateau's
// borders. Any corridor point therefore keeps the colour of ONE ribbon.

const ROW = 18;
/** A row box's painted height (the inter-line gap keeps the last 2px free). */
const ROW_BODY = ROW - 2;
const UNITS = 6;
const CORRIDOR_LEFT = 100;
const CORRIDOR_RIGHT = 200;
/** The plateau spans the middle 60% of the corridor: 120..180 here. */
const PLATEAU_X1 = 120;
const PLATEAU_X2 = 180;
/** The union of the six rows: 0 .. (5 × 18 + 16) = 106. */
const PLATEAU_TOP = 0;
const PLATEAU_BOTTOM = (UNITS - 1) * ROW + ROW_BODY;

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

/** Unit `i` ties row `i + 1` on both columns — six units, one label, one block. */
const unit = (i: number): Ribbon => ({
	id: `x${i}`,
	tone: "duplicate",
	label: "x",
	ends: [
		{ column: "0", rows: [String(i + 1)] },
		{ column: "1", rows: [String(i + 1)] },
	],
});

const measure = (ribbon: Ribbon, shift: number, thickness?: number, plateau?: number): MeasuredRibbon | null =>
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

const placedOf = (source: readonly Ribbon[]): Positioned[] =>
	positionRibbons(
		source
			.map((ribbon) => ({ ribbon, shape: measure(ribbon, 0) }))
			.filter((entry): entry is { ribbon: Ribbon; shape: MeasuredRibbon } => entry.shape !== null),
		measure,
		ROW,
		undefined,
		() => [],
	);

const placed = placedOf(ribbons);

type Point = { readonly x: number; readonly y: number };

/** Every vertex of a path (sub-paths split, coordinate pairs kept). */
const verticesOf = (path: string): Point[] => {
	const points: Point[] = [];
	for (const piece of path.split(/[MCZL]/)) {
		const parts = piece
			.trim()
			.split(/[\s,]+/)
			.map(Number)
			.filter((n) => Number.isFinite(n));
		for (let i = 0; i + 1 < parts.length; i += 2) points.push({ x: parts[i] ?? 0, y: parts[i + 1] ?? 0 });
	}
	return points;
};

describe("a block paints ONE body and each unit only its sleeves", () => {
	it("gives all six units the SAME non-null plateau (one block, one band)", () => {
		const first = placed[0]?.shape.plateau;
		expect(first).not.toBeNull();
		for (const entry of placed) {
			expect(entry.shape.plateau).toEqual(first);
		}
		expect(first).toEqual({ x1: PLATEAU_X1, x2: PLATEAU_X2, top: PLATEAU_TOP, bottom: PLATEAU_BOTTOM });
	});

	it("folds the six units into exactly ONE block body with six members", () => {
		const blocks = blockPlateaus(placed, { hotRibbon: null, hotBlock: null });
		expect(blocks.length).toBe(1);
		expect(blocks[0]?.members.length).toBe(UNITS);
		expect(blocks[0]?.hot).toBe(false);
	});

	it("cuts every sleeve at the plateau's borders (no vertex inside x1..x2)", () => {
		for (const entry of placed) {
			const plateau = entry.shape.plateau;
			const sleeves = entry.shape.sleeves;
			expect(plateau).not.toBeNull();
			expect(sleeves).not.toBeNull();
			if (plateau === null || sleeves === null) continue;
			for (const point of verticesOf(sleeves)) {
				expect(point.x > plateau.x1 && point.x < plateau.x2).toBe(false);
			}
		}
	});

	it("paints one body for a lone unit too, and it still has sleeves", () => {
		const solo = placedOf([unit(0)]);
		const blocks = blockPlateaus(solo, { hotRibbon: null, hotBlock: null });
		expect(blocks.length).toBe(1);
		expect(blocks[0]?.members).toEqual(["x0"]);
		expect(solo[0]?.shape.sleeves).not.toBeNull();
	});

	it("keeps the block standing when a MEMBER is the chain under the pointer", () => {
		// THE LAW: a unit hover lights that ONE unit; only a body/caption hover
		// (`hotBlock`) burns the whole block.
		expect(blockPlateaus(placed, { hotRibbon: "x3", hotBlock: null })[0]?.hot).toBe(false);
	});

	it("marks the block hot when its body is the thing under the pointer", () => {
		const blocks = blockPlateaus(placed, { hotRibbon: "x3", hotBlock: "x3" });
		expect(blocks.length).toBe(1);
		expect(blocks[0]?.hot).toBe(true);
	});
});

describe("committed scene: one plateau element, six sleeve paths", () => {
	const colour = { fill: "rgba(255,107,107,0.16)", hot: "rgba(255,107,107,0.5)" };
	const tone: ToneApi = {
		toneOf: () => "duplicate",
		colorOfKey: () => colour,
		fillOf: () => colour.fill,
		hotOf: () => colour.hot,
	};
	const cols: Column[] = columns.map((column) => ({
		id: column.id,
		rows: column.id === "0" ? ribbons.map((_, i) => ({ id: String(i + 1), text: `row ${i + 1}` })) : [],
	}));

	const ctx: RibbonContext = {
		ribbons,
		columns: cols,
		columnBoxes: columns,
		lookup,
		rowBoxes: Array.from({ length: UNITS }, (_, i) => rowBox(i + 1, "0")),
		rowHeight: ROW,
		tone,
		hotRibbon: null,
		hotBlock: null,
		hotRows: new Set<string>(),
		foldsOf: () => [],
	};

	it("writes exactly one block body and six ribbon groups, each with a sleeve path", () => {
		const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
		const scene = sceneOf(ctx);
		commitScene({ svg, layers: { hints: null, blocks: null, captions: null }, scene, ctx, theme: codeBoard });
		expect(svg.querySelectorAll("[data-block]").length).toBe(1);
		expect(svg.querySelectorAll("[data-block-plateau]").length).toBe(1);
		expect(svg.querySelectorAll("[data-ribbon]").length).toBe(UNITS);
		const bodies = svg.querySelectorAll("[data-block-plateau]");
		expect(bodies.length).toBe(1);
		expect(bodies[0]?.getAttribute("d")).toBe(
			`M ${PLATEAU_X1} ${PLATEAU_TOP} L ${PLATEAU_X2} ${PLATEAU_TOP} L ${PLATEAU_X2} ${PLATEAU_BOTTOM} L ${PLATEAU_X1} ${PLATEAU_BOTTOM} Z`,
		);
		for (const group of [...svg.querySelectorAll("[data-ribbon]")]) {
			const path = group.querySelector("path");
			expect(path).not.toBeNull();
			const entry = placed.find((candidate) => candidate.ribbon.id === group.getAttribute("data-ribbon"));
			// A sleeve is NOT the full connector path any more.
			expect(path?.getAttribute("d")).toBe(entry?.shape.sleeves);
			expect(path?.getAttribute("d")).not.toBe(entry?.shape.connectors[0]?.path);
		}
	});
});
