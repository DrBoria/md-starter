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

// ── A HOT UNIT BURNS THROUGH THE BODY IT DOES NOT OWN ──────────────────────
//
// THE LAW: a unit hover lights that ONE unit — its sleeves AND its own lane
// across the shared body, so the chain never breaks at the block's edge. The
// lane is ONE row tall, centred in the block's slot, and stays in the hot unit's
// own node and its own alpha group. A block hover burns the whole body instead:
// no lane then, and nothing at all when no pointer is inside the shapes.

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

const columnBoxOf = (column: string): Box => columns.find((entry) => entry.id === column)?.box ?? { top: 0, bottom: 0, left: 0, right: 0 };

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
const tone: ToneApi = { toneOf: () => "duplicate", colorOfKey: () => colour, fillOf: () => colour.fill, hotOf: () => colour.hot };
const ctxColumns: Column[] = columns.map((column) => ({ id: column.id, rows: column.id === "0" ? ribbons.map((_, i) => ({ id: String(i + 1), text: `row ${i + 1}` })) : [] }));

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

const hotIds = (svg: SVGSVGElement): string[] => [...svg.querySelectorAll('[data-ribbon][data-hot="true"]')].map((group) => group.getAttribute("data-ribbon") ?? "");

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

describe("a unit hover burns its lane through the standing body", () => {
	const { svg, scene } = committing(UNIT_HOVER_ID, null);
	const slot = scene.measured.find((entry) => entry.ribbon.id === UNIT_HOVER_ID)?.slot;
	const lane = svg.querySelector("[data-unit-lane]");

	it("paints exactly ONE lane, inside the hot unit's own node", () => {
		expect(svg.querySelectorAll("[data-unit-lane]").length).toBe(1);
		expect(lane?.closest('[data-unit-hot="true"]')).not.toBeNull();
		expect(lane?.closest("[data-unit-hot]")?.getAttribute("data-block")).toBe(UNIT_HOVER_ID);
	});

	it("keeps the lane in the hot paint group", () => {
		expect(paintAlphaOf(lane)).toBeCloseTo(HOT_ALPHA, 9);
	});

	it("makes the lane ONE row tall, centred in the block's slot", () => {
		expect(lane).not.toBeNull();
		if (lane === null || slot === undefined) return;
		const box = rectOf(lane);
		expect(box.bottom - box.top).toBeCloseTo(ROW, 2);
		expect((box.top + box.bottom) / 2).toBeCloseTo((slot.top + slot.bottom) / 2, 2);
	});

	it("spans the shared body's full width", () => {
		const body = svg.querySelector("[data-block-plateau]");
		expect(lane).not.toBeNull();
		expect(body).not.toBeNull();
		if (lane === null || body === null) return;
		const box = rectOf(lane);
		const plateau = rectOf(body);
		expect(box.x1).toBe(plateau.x1);
		expect(box.x2).toBe(plateau.x2);
	});

	it("draws the lane BEFORE the unit's sleeves (first child of its node)", () => {
		expect(lane?.parentElement?.firstElementChild).toBe(lane);
	});

	it("leaves the shared body in the standing group", () => {
		expect(svg.querySelectorAll("[data-block-plateau]").length).toBe(1);
		expect(paintAlphaOf(svg.querySelector("[data-block-plateau]"))).toBeCloseTo(FILL_ALPHA, 9);
	});

	it("burns exactly one unit", () => {
		expect(hotIds(svg)).toEqual([UNIT_HOVER_ID]);
	});
});

describe("a block hover burns the whole body and paints no lane", () => {
	const { svg } = committing(null, BLOCK_HOVER_ID);

	it("paints NO lane", () => {
		expect(svg.querySelectorAll("[data-unit-lane]").length).toBe(0);
	});

	it("burns every member", () => {
		expect(hotIds(svg)).toEqual(ribbons.map((ribbon) => ribbon.id));
	});

	it("puts the body in the hot paint group", () => {
		expect(svg.querySelectorAll("[data-block-plateau]").length).toBe(1);
		expect(paintAlphaOf(svg.querySelector("[data-block-plateau]"))).toBeCloseTo(HOT_ALPHA, 9);
	});
});

describe("no hover paints nothing hot and no lane", () => {
	const { svg } = committing(null, null);

	it("paints no lane and burns nothing", () => {
		expect(svg.querySelectorAll("[data-unit-lane]").length).toBe(0);
		expect(hotIds(svg)).toEqual([]);
	});

	it("keeps the body standing", () => {
		expect(paintAlphaOf(svg.querySelector("[data-block-plateau]"))).toBeCloseTo(FILL_ALPHA, 9);
	});
});
