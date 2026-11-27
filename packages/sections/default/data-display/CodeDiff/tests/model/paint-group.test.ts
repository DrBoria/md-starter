// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { RibbonColumnBox } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure.js";
import type { ToneApi } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/tone.js";
import { sceneOf } from "@md-code/sections/default/data-display/CodeDiff/ribbon/scene.js";
import { commitScene } from "@md-code/sections/default/data-display/CodeDiff/ribbon/svg.js";
import type { RibbonContext } from "@md-code/sections/default/data-display/CodeDiff/ribbon/context.js";
import type { Ribbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";
import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import type { AnchorLookup } from "@md-code/sections/default/data-display/CodeDiff/surface/types.js";
import { codeBoard } from "@md/styles/themes";

// ── OPACITY IS A COLOUR FACT, NOT A BLOCK FACT ─────────────────────────────
// Two blocks of ONE wall may paint the SAME colour; their sleeves cross in the
// corridor, where a per-block alpha group stacks (measured: 2 layers). THE LAW:
// every shape of one `(color, alpha)` lives in ONE compositing group.

const SVG_NS = "http://www.w3.org/2000/svg";
const ROW = 18;
/** A row box's painted height (the inter-line gap keeps the last 2px free). */
const ROW_BODY = ROW - 2;
const CORRIDOR_LEFT = 100;
const CORRIDOR_RIGHT = 200;

const DUP_FILL = "rgba(255, 107, 107, 0.16)";
const DUP_HOT = "rgba(255, 107, 107, 0.5)";
const DUP_BARE = "rgb(255, 107, 107)";
const DUP_ALPHA = 0.16;
const DUP_HOT_ALPHA = 0.5;
const UNI_FILL = "rgba(107, 255, 107, 0.24)";
const UNI_HOT = "rgba(107, 255, 107, 0.44)";
const UNI_BARE = "rgb(107, 255, 107)";
const UNI_ALPHA = 0.24;
const DUP = "duplicate";
const UNI = "unique";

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

const ROWS = 3;

const lookup: AnchorLookup = (column, id) => {
	const row = Number(id);
	return Number.isInteger(row) && row >= 1 && row <= ROWS ? rowBox(row, column) : null;
};

/** One unit: `label` names its block, `tone` its colour, `row` its band. */
const unit = (label: string, tone: string, row: number): Ribbon => ({
	id: `${label}${row}`,
	tone,
	label,
	ends: [
		{ column: "0", rows: [String(row)] },
		{ column: "1", rows: [String(row)] },
	],
});

/** TWO blocks of ONE wall in ONE colour: labels "a" and "b" over rows 1..3. */
const sameColour = (): Ribbon[] => {
	const out: Ribbon[] = [];
	for (let row = 1; row <= ROWS; row += 1) {
		out.push(unit("a", DUP, row), unit("b", DUP, row));
	}
	return out;
};

/** The same two blocks plus ONE block of another tone over rows 1..2. */
const mixedColours = (): Ribbon[] => [...sameColour(), unit("u", UNI, 1), unit("u", UNI, 2)];

const DUP_COLOUR = { fill: DUP_FILL, hot: DUP_HOT };
const UNI_COLOUR = { fill: UNI_FILL, hot: UNI_HOT };
const isUnique = (ribbon: Ribbon): boolean => ribbon.tone === UNI;

const tone: ToneApi = {
	toneOf: (ribbon) => (isUnique(ribbon) ? UNI : DUP),
	colorOfKey: (key) => (key === UNI ? UNI_COLOUR : DUP_COLOUR),
	fillOf: (ribbon) => (isUnique(ribbon) ? UNI_FILL : DUP_FILL),
	hotOf: (ribbon) => (isUnique(ribbon) ? UNI_HOT : DUP_HOT),
};

/** Measure the ribbons, allocate their corridor slots and commit the scene. */
const committing = (
	ribbons: readonly Ribbon[],
	hotRibbon: string | null,
	hotBlock: string | null = null,
): SVGSVGElement => {
	const ctxColumns = columns.map((column) => ({
		id: column.id,
		rows: column.id === "0" ? ribbons.map((_, i) => ({ id: String(i + 1), text: `row ${i + 1}` })) : [],
	}));
	const ctx: RibbonContext = {
		ribbons,
		columns: ctxColumns,
		columnBoxes: columns,
		lookup,
		rowBoxes: Array.from({ length: ROWS }, (_, i) => rowBox(i + 1, "0")),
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
	return svg;
};

const alphaOf = (node: Element | null): number => Number(node?.getAttribute("opacity") ?? 1);
const paints = (svg: SVGSVGElement): Element[] => [...svg.querySelectorAll("[data-paint]")];
const blocksIn = (paint: Element): Element[] => [...paint.querySelectorAll("[data-block]")];

describe("two blocks of one colour compose in ONE paint group", () => {
	const svg = committing(sameColour(), null);

	it("commits exactly ONE paint group for the colour", () => {
		const groups = paints(svg);
		expect(groups.length).toBe(1);
		expect(groups[0]?.getAttribute("data-paint")).toBe(`${DUP_BARE}@${DUP_ALPHA}`);
		expect(alphaOf(groups[0] ?? null)).toBeCloseTo(DUP_ALPHA, 9);
	});

	it("keeps BOTH blocks (membership) inside that group, each with its own body", () => {
		const paint = paints(svg)[0];
		expect(paint).toBeDefined();
		if (paint === undefined) return;
		const blocks = blocksIn(paint);
		expect(blocks.length).toBe(2);
		for (const block of blocks) expect(block.querySelectorAll("[data-block-plateau]").length).toBe(1);
		expect(blocks.map((block) => block.getAttribute("data-block"))).toEqual(["a1 a2 a3", "b1 b2 b3"]);
	});

	it("paints every path of the group in the SAME bare colour", () => {
		const paint = paints(svg)[0];
		if (paint === undefined) return;
		const paths = [...paint.querySelectorAll("path")];
		expect(paths.length).toBe(2 + 6);
		for (const path of paths) expect(path.getAttribute("fill")).toBe(DUP_BARE);
	});

	it("keeps six unit groups and the member chains on the bodies", () => {
		expect(svg.querySelectorAll("[data-ribbon]").length).toBe(6);
		for (const group of [...svg.querySelectorAll("[data-ribbon]")])
			expect(group.querySelectorAll("path").length).toBe(1);
		const members = [...svg.querySelectorAll("[data-block-plateau]")].map((body) =>
			body.getAttribute("data-ribbon-members"),
		);
		expect(members).toEqual(["a1 a2 a3", "b1 b2 b3"]);
	});

	it("marks both blocks as standing", () => {
		for (const block of [...svg.querySelectorAll("[data-block]")])
			expect(block.getAttribute("data-block-hot")).toBe("false");
	});
});

describe("a unit hover splits ONE unit into its own paint group", () => {
	const svg = committing(sameColour(), "a2", null);

	it("keeps the hot unit ALONE (its body + its sleeve) and cuts it out of the standing group", () => {
		expect(
			paints(svg)
				.map(alphaOf)
				.sort((a, b) => a - b),
		).toEqual([DUP_ALPHA, DUP_HOT_ALPHA]);
		const hot = paints(svg).find((group) => alphaOf(group) === DUP_HOT_ALPHA);
		expect(hot).toBeDefined();
		if (hot === undefined) return;
		expect(
			blocksIn(hot).map((block) => [
				block.getAttribute("data-block"),
				block.getAttribute("data-block-hot"),
				block.getAttribute("data-unit-hot"),
			]),
		).toEqual([["a2", "false", "true"]]);
		expect(hot.querySelectorAll("path").length).toBe(2);
		const standing = paints(svg).find((group) => alphaOf(group) === DUP_ALPHA);
		expect(standing).toBeDefined();
		if (standing === undefined) return;
		expect(blocksIn(standing).map((block) => block.getAttribute("data-block"))).toEqual(["a1 a2 a3", "b1 b2 b3"]);
		// The hot node owns the shared body of its block; the sibling block keeps
		// its own — a body is painted once, and only the hot one burns.
		expect(standing.querySelectorAll("[data-block-plateau]").length).toBe(1);
		expect(standing.getAttribute("mask")).toMatch(/^url\(#/);
		expect(standing.querySelectorAll('[data-ribbon][data-hot="true"]').length).toBe(0);
	});
});

describe("another colour keeps its own paint group", () => {
	const svg = committing(mixedColours(), null);

	const groupOf = (bare: string): Element | undefined =>
		paints(svg).find((group) => group.querySelector(`path[fill="${bare}"]`) !== null);

	it("commits ONE group per colour", () => {
		expect(paints(svg).length).toBe(2);
		expect(alphaOf(groupOf(DUP_BARE) ?? null)).toBeCloseTo(DUP_ALPHA, 9);
		expect(alphaOf(groupOf(UNI_BARE) ?? null)).toBeCloseTo(UNI_ALPHA, 9);
	});

	it("holds only the other-tone block in the other group", () => {
		const unique = groupOf(UNI_BARE);
		expect(unique).toBeDefined();
		if (unique === undefined) return;
		expect(blocksIn(unique).map((block) => block.getAttribute("data-block"))).toEqual(["u1 u2"]);
	});

	it("still folds the two same-colour blocks together", () => {
		const duplicate = groupOf(DUP_BARE);
		expect(duplicate).toBeDefined();
		if (duplicate === undefined) return;
		expect(blocksIn(duplicate).map((block) => block.getAttribute("data-block"))).toEqual(["a1 a2 a3", "b1 b2 b3"]);
	});
});
