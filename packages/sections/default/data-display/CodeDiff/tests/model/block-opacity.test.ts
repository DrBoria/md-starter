// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { measureRibbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure.js";
import type { RibbonColumnBox } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure.js";
import { positionRibbons } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/position.js";
import type { Positioned } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/position.js";
import { splitAlpha } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/tone.js";
import type { ToneApi } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/tone.js";
import { sceneOf } from "@md-code/sections/default/data-display/CodeDiff/ribbon/scene.js";
import { commitScene } from "@md-code/sections/default/data-display/CodeDiff/ribbon/svg.js";
import type { RibbonContext } from "@md-code/sections/default/data-display/CodeDiff/ribbon/context.js";
import type { MeasuredRibbon, Ribbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";
import type { Column } from "@md-code/sections/default/data-display/CodeDiff/columns/types.js";
import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import type { AnchorLookup } from "@md-code/sections/default/data-display/CodeDiff/surface/types.js";
import { codeBoard } from "@md/styles/themes";

// ── ONE COLOUR, ONE ALPHA ──────────────────────────────────────────────────
// Every block of one colour paints inside ONE compositing group; the theme's
// alpha moves onto that group, so crossing shapes of the colour merge into a
// single silhouette instead of stacking into an opaque wall. A block keeps its
// own `data-block` level inside the colour group for hover.

const SVG_NS = "http://www.w3.org/2000/svg";
const ROW = 18;
/** A row box's painted height (the inter-line gap keeps the last 2px free). */
const ROW_BODY = ROW - 2;
/** The plateau spans the middle 60% of the corridor: 120..180 here. */
const PLATEAU_X1 = 120;
const PLATEAU_X2 = 180;
const CORRIDOR_LEFT = 100;
const CORRIDOR_RIGHT = 200;
const FILL = "rgba(255, 107, 107, 0.16)";
const HOT = "rgba(255, 107, 107, 0.5)";
const FILL_ALPHA = 0.16;
const HOT_ALPHA = 0.5;
const BARE_COLOUR = "rgb(255, 107, 107)";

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

const lookupOf =
	(count: number): AnchorLookup =>
	(column, id) => {
		const row = Number(id);
		return Number.isInteger(row) && row >= 1 && row <= count ? rowBox(row, column) : null;
	};

/** Unit `i` ties row `i + 1` on both columns — one label, one tone, one block. */
const unit = (i: number): Ribbon => ({
	id: `x${i}`,
	tone: "duplicate",
	label: "x",
	ends: [
		{ column: "0", rows: [String(i + 1)] },
		{ column: "1", rows: [String(i + 1)] },
	],
});

const colour = { fill: FILL, hot: HOT };
const tone: ToneApi = {
	toneOf: () => "duplicate",
	colorOfKey: () => colour,
	fillOf: () => colour.fill,
	hotOf: () => colour.hot,
};

/** Measure `count` units of one block, allocate their ONE slot and commit it. */
type Fixture = { readonly svg: SVGSVGElement; readonly placed: readonly Positioned[] };
const committing = (count: number, hotRibbon: string | null, hotBlock: string | null = null): Fixture => {
	const ribbons = Array.from({ length: count }, (_, i) => unit(i));
	const lookup = lookupOf(count);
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
	const placed = positionRibbons(
		ribbons
			.map((ribbon) => ({ ribbon, shape: measure(ribbon, 0) }))
			.filter((entry): entry is { ribbon: Ribbon; shape: MeasuredRibbon } => entry.shape !== null),
		measure,
		ROW,
		undefined,
		() => [],
	);
	const ctxColumns: Column[] = columns.map((column) => ({
		id: column.id,
		rows: column.id === "0" ? ribbons.map((_, i) => ({ id: String(i + 1), text: `row ${i + 1}` })) : [],
	}));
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
	const svg = document.createElementNS(SVG_NS, "svg");
	commitScene({
		svg,
		layers: { hints: null, blocks: null, captions: null },
		scene: sceneOf(ctx),
		ctx,
		theme: codeBoard,
	});
	return { svg, placed };
};

/** The alpha a node declares for its whole subtree. */
const alphaOf = (node: Element | null): number => Number(node?.getAttribute("opacity") ?? 1);

describe("a block is ONE compositing group with ONE alpha", () => {
	const UNITS = 6;
	const { svg, placed } = committing(UNITS, null);

	it("commits exactly one block group inside ONE colour group", () => {
		expect(svg.querySelectorAll("[data-block]").length).toBe(1);
		expect(svg.querySelectorAll("[data-paint]").length).toBe(1);
		expect(svg.querySelector("[data-block]")?.parentElement?.getAttribute("data-paint")).not.toBeNull();
	});

	it("carries the theme fill's alpha on the paint group", () => {
		expect(alphaOf(svg.querySelector("[data-paint]"))).toBeCloseTo(FILL_ALPHA, 9);
	});

	it("holds ONE body and one group per member", () => {
		const block = svg.querySelector("[data-block]");
		expect(block?.querySelectorAll("[data-block-plateau]").length).toBe(1);
		expect(block?.querySelectorAll("[data-ribbon]").length).toBe(UNITS);
	});

	it("paints every path in the BARE colour (no alpha, no fourth channel)", () => {
		const paths = [...svg.querySelectorAll("[data-block] path")];
		expect(paths.length).toBe(UNITS + 1);
		for (const path of paths) {
			const fill = path.getAttribute("fill") ?? "";
			expect(fill).toBe(BARE_COLOUR);
			expect(fill.startsWith("rgb(")).toBe(true);
			expect(fill).not.toContain("rgba");
		}
	});

	it("keeps the plateau body's own extent and member chain", () => {
		const plateau = placed[0]?.shape.plateau;
		expect(plateau).not.toBeNull();
		if (plateau === null || plateau === undefined) return;
		const body = svg.querySelector("[data-block-plateau]");
		expect(body?.getAttribute("data-ribbon-members")).toBe(placed.map((entry) => entry.ribbon.id).join(" "));
		expect(body?.getAttribute("d")).toBe(
			`M ${PLATEAU_X1} ${plateau.top} L ${PLATEAU_X2} ${plateau.top} L ${PLATEAU_X2} ${plateau.bottom} L ${PLATEAU_X1} ${plateau.bottom} Z`,
		);
	});

	it("leaves the standing alpha alone on a unit's own group", () => {
		for (const group of [...svg.querySelectorAll("[data-ribbon]")]) expect(group.getAttribute("opacity")).toBeNull();
	});
});

describe("a unit hover lights ONE unit, not its block", () => {
	const HOT_ID = "x3";
	const { svg } = committing(6, HOT_ID, null);

	it("splits the colour into a standing group and a ONE-unit hot one (body + sleeve)", () => {
		const groups = [...svg.querySelectorAll("[data-paint]")];
		expect(groups.map(alphaOf).sort((a, b) => a - b)).toEqual([FILL_ALPHA, HOT_ALPHA]);
		expect(groups.find((group) => alphaOf(group) === HOT_ALPHA)?.querySelectorAll("path").length).toBe(2);
	});

	it("marks ONLY the hot unit, and the body burns with it (the chain is whole)", () => {
		const hot = [...svg.querySelectorAll('[data-ribbon][data-hot="true"]')].map((group) =>
			group.getAttribute("data-ribbon"),
		);
		expect(hot).toEqual([HOT_ID]);
		expect(svg.querySelectorAll("[data-unit-hot]").length).toBe(1);
		const bodies = [...svg.querySelectorAll("[data-block-plateau]")];
		expect(bodies.length).toBe(1);
		for (const body of bodies) expect(alphaOf(body.closest("[data-paint]"))).toBeCloseTo(HOT_ALPHA, 9);
	});
});

describe("a block of ONE unit is a block too", () => {
	const { svg } = committing(1, null);

	it("commits one block group with the fill's alpha", () => {
		expect(svg.querySelectorAll("[data-block]").length).toBe(1);
		expect(alphaOf(svg.querySelector("[data-paint]"))).toBeCloseTo(FILL_ALPHA, 9);
	});

	it("holds one body and one unit", () => {
		expect(svg.querySelectorAll("[data-block-plateau]").length).toBe(1);
		expect(svg.querySelectorAll("[data-ribbon]").length).toBe(1);
	});
});

describe("splitAlpha separates the theme's alpha from the colour", () => {
	it("splits rgba into a bare colour and its alpha", () => {
		expect(splitAlpha("rgba(255, 107, 107, 0.16)")).toEqual({ color: "rgb(255, 107, 107)", alpha: 0.16 });
	});

	it("gives an opaque rgb alpha 1", () => {
		expect(splitAlpha("rgb(1, 2, 3)")).toEqual({ color: "rgb(1, 2, 3)", alpha: 1 });
	});

	it("gives transparent alpha 0", () => {
		expect(splitAlpha("transparent").alpha).toBe(0);
	});

	it("leaves an unparsed fill untouched (honest fallback)", () => {
		expect(splitAlpha("#ff0000")).toEqual({ color: "#ff0000", alpha: 1 });
	});
});
