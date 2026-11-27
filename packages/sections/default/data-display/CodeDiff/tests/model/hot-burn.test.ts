// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { RibbonColumnBox } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure.js";
import { sceneOf } from "@md-code/sections/default/data-display/CodeDiff/ribbon/scene.js";
import type { Scene } from "@md-code/sections/default/data-display/CodeDiff/ribbon/scene.js";
import { commitScene } from "@md-code/sections/default/data-display/CodeDiff/ribbon/svg.js";
import type { RibbonContext } from "@md-code/sections/default/data-display/CodeDiff/ribbon/context.js";
import type { ToneApi } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/tone.js";
import type { Ribbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";
import type { Column } from "@md-code/sections/default/data-display/CodeDiff/columns/types.js";
import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import type { AnchorLookup } from "@md-code/sections/default/data-display/CodeDiff/surface/types.js";
import { codeBoard } from "@md/styles/themes";

// ── A HOT CHAIN BURNS WHOLE ───────────────────────────────────────────────
//
// THE LAW: a unit hover lights that ONE unit WHOLE — its own row on both sides,
// its connectors, its waist and the plateau band it owns — and ONE alpha of its
// colour: the standing part of its block paints no body at all, and the standing
// paint group is CUT where the hot silhouette lies, so two alphas never stack
// into a third tone. A block hover burns the whole body the same way.

const SVG_NS = "http://www.w3.org/2000/svg";
const ROW = 18;
/** A row box's painted height (the inter-line gap keeps the last 2px free). */
const ROW_BODY = ROW - 2;
const UNITS = 6;
const CORRIDOR_LEFT = 100;
const CORRIDOR_RIGHT = 200;
const FILL = "rgba(255, 107, 107, 0.16)";
const HOT = "rgba(255, 107, 107, 0.5)";
const FILL_ALPHA = 0.16;
const HOT_ALPHA = 0.5;
const UNIT_HOVER_ID = "u2";
const BLOCK_HOVER_ID = "u0";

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
	id: `u${i}`,
	tone: "duplicate",
	label: "u",
	ends: [
		{ column: "0", rows: [String(i + 1)] },
		{ column: "1", rows: [String(i + 1)] },
	],
});

const ribbons = Array.from({ length: UNITS }, (_, i) => unit(i));

const colour = { fill: FILL, hot: HOT };
const tone: ToneApi = {
	toneOf: () => "duplicate",
	colorOfKey: () => colour,
	fillOf: () => colour.fill,
	hotOf: () => colour.hot,
};
const ctxColumns: Column[] = columns.map((column) => ({
	id: column.id,
	rows: column.id === "0" ? ribbons.map((_, i) => ({ id: String(i + 1), text: `row ${i + 1}` })) : [],
}));

type Fixture = { readonly svg: SVGSVGElement; readonly scene: Scene };

/** Commit ONE block of six units under the given hover facts. */
const committing = (hotRibbon: string | null, hotBlock: string | null): Fixture => {
	const ctx: RibbonContext = {
		ribbons,
		columns: ctxColumns,
		columnBoxes: columns,
		lookup,
		rowBoxes: ribbons.map((_, i) => rowBox(i + 1, "0")),
		rowHeight: ROW,
		tone,
		hotRibbon,
		hotBlock,
		hotRows: new Set<string>(),
		foldsOf: () => [],
	};
	const scene = sceneOf(ctx);
	const svg = document.createElementNS(SVG_NS, "svg");
	commitScene({ svg, layers: { hints: null, blocks: null, captions: null }, scene, ctx, theme: codeBoard });
	return { svg, scene };
};

const hotIds = (svg: SVGSVGElement): string[] =>
	[...svg.querySelectorAll('[data-ribbon][data-hot="true"]')].map((group) => group.getAttribute("data-ribbon") ?? "");

/** The alpha a node declares for its whole subtree. */
const alphaOf = (node: Element | null): number => Number(node?.getAttribute("opacity") ?? 1);

/** The paint group a node is committed into (its opacity is the fill's alpha). */
const paintAlphaOf = (node: Element | null): number => alphaOf(node?.closest("[data-paint]") ?? null);

/** A closed rectangle's EXTENT read back from its `d` (paired coordinates). */
interface Rect {
	readonly x1: number;
	readonly x2: number;
	readonly top: number;
	readonly bottom: number;
}
const rectOf = (path: Element): Rect => {
	const numbers = (path.getAttribute("d") ?? "").replace(/[A-Z]/g, " ").trim().split(/\s+/).map(Number);
	const xs = numbers.filter((_, at) => at % 2 === 0);
	const ys = numbers.filter((_, at) => at % 2 === 1);
	return { x1: Math.min(...xs), x2: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
};

describe("a unit hover burns its chain whole", () => {
	const { svg, scene } = committing(UNIT_HOVER_ID, null);
	const shape = scene.measured.find((entry) => entry.ribbon.id === UNIT_HOVER_ID)?.shape;
	const body = svg.querySelector("[data-block-plateau]");
	const unitGroup = svg.querySelector(`[data-ribbon="${UNIT_HOVER_ID}"]`);

	it("paints the unit's OWN plateau band in the hot group — not a one-row stub", () => {
		expect(svg.querySelectorAll("[data-block-plateau]").length).toBe(1);
		expect(paintAlphaOf(body)).toBeCloseTo(HOT_ALPHA, 9);
		if (body === null || shape?.plateau === null || shape === undefined) return;
		const box = rectOf(body);
		expect(box.x1).toBeCloseTo(shape.plateau.x1, 2);
		expect(box.x2).toBeCloseTo(shape.plateau.x2, 2);
		expect(box.top).toBeCloseTo(shape.plateau.top, 2);
		expect(box.bottom).toBeCloseTo(shape.plateau.bottom, 2);
		expect(box.bottom - box.top).toBeGreaterThan(ROW);
	});

	it("draws the body and both sleeves in ONE node — the connection never breaks", () => {
		const node = body?.closest("[data-unit-hot]");
		expect(node?.getAttribute("data-block")).toBe(UNIT_HOVER_ID);
		expect(node?.querySelectorAll("[data-ribbon]").length).toBe(1);
		const d = unitGroup?.querySelector("path")?.getAttribute("d") ?? "";
		// Two closed sub-paths: the sleeve on each side of the corridor.
		expect((d.match(/M/g) ?? []).length).toBe(2);
		expect(paintAlphaOf(unitGroup)).toBeCloseTo(HOT_ALPHA, 9);
	});

	it("leaves NO body in the standing group (a body is painted once)", () => {
		const standing = [...svg.querySelectorAll("[data-block-plateau]")].filter(
			(node) => !node.closest("[data-unit-hot]"),
		);
		expect(standing).toEqual([]);
	});

	it("cuts the hot silhouette out of the standing group of its colour", () => {
		const cutter = svg.querySelector("[data-paint-cuts] mask");
		expect(cutter).not.toBeNull();
		if (cutter === null) return;
		// ONE black shape per hot silhouette: the body and the sleeve.
		expect(cutter.querySelectorAll('[fill="#000"]').length).toBe(2);
		const masked = [...svg.querySelectorAll("[data-paint]")].filter((node) =>
			node.getAttribute("mask")?.startsWith("url(#"),
		);
		expect(masked.length).toBe(1);
		expect(paintAlphaOf(masked[0] ?? null)).toBeCloseTo(FILL_ALPHA, 9);
		// The white canvas is the masked group's OWN silhouette, one shape per
		// painted path: a mask that keeps LESS than the group paints HIDES paint
		// (a bounding-box region too small eats every shape outside it).
		expect(cutter.querySelectorAll('[fill="#fff"]').length).toBe(masked[0]?.querySelectorAll("path").length ?? 0);
	});

	it("burns exactly one unit", () => {
		expect(hotIds(svg)).toEqual([UNIT_HOVER_ID]);
	});
});

describe("a block hover burns the whole body and cuts the standing group", () => {
	const { svg } = committing(null, BLOCK_HOVER_ID);

	it("burns every member", () => {
		expect(hotIds(svg)).toEqual(ribbons.map((ribbon) => ribbon.id));
	});

	it("puts the body in the hot paint group", () => {
		expect(svg.querySelectorAll("[data-block-plateau]").length).toBe(1);
		expect(paintAlphaOf(svg.querySelector("[data-block-plateau]"))).toBeCloseTo(HOT_ALPHA, 9);
	});

	it("needs no cut: the hot block is the colour's ONLY group", () => {
		expect(svg.querySelectorAll("[data-paint]").length).toBe(1);
		expect(svg.querySelectorAll("[data-paint-cuts] mask").length).toBe(0);
	});
});

describe("no hover paints nothing hot and needs no cut", () => {
	const { svg } = committing(null, null);

	it("burns nothing", () => {
		expect(hotIds(svg)).toEqual([]);
	});

	it("paints no cut mask", () => {
		expect(svg.querySelectorAll("[data-paint-cuts] mask").length).toBe(0);
	});

	it("keeps the body standing", () => {
		expect(paintAlphaOf(svg.querySelector("[data-block-plateau]"))).toBeCloseTo(FILL_ALPHA, 9);
	});
});
