// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { measureRibbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure.js";
import type { RibbonColumnBox } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure.js";
import { positionRibbons } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/position.js";
import { commitScene } from "@md-code/sections/default/data-display/CodeDiff/ribbon/svg.js";
import { sceneOf } from "@md-code/sections/default/data-display/CodeDiff/ribbon/scene.js";
import type { Scene } from "@md-code/sections/default/data-display/CodeDiff/ribbon/scene.js";
import type { RibbonContext } from "@md-code/sections/default/data-display/CodeDiff/ribbon/context.js";
import type { ToneApi } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/tone.js";
import type { Column } from "@md-code/sections/default/data-display/CodeDiff/columns/types.js";
import type { Ribbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";
import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import type { AnchorLookup } from "@md-code/sections/default/data-display/CodeDiff/surface/types.js";
import { codeBoard } from "@md/styles/themes";

// REGRESSIONS for the unified ribbon geometry:
//  (a) a one-ended ribbon gets a synthetic thin gap end, a non-null box and a
//      slot — it is no longer skipped by the slot allocator;
//  (b) its path is the SAME waist curve as a two-ended ribbon;
//  (c) a caption wider than the corridor is truncated with "…" and keeps the
//      full text as a title;
//  (d) slot allocation reserves the WHOLE swept extent, so lanes whose waists
//      were separated but whose cubic runs crossed don't overlap;
//  (e) captions commit AFTER every ribbon path (separate top layer).

const ROW = 18;
const box = (top: number, left = 0, right = 100): Box => ({ top, bottom: top + ROW - 2, left, right });

const columns: RibbonColumnBox[] = [
	{ id: "0", box: { top: 0, bottom: 1000, left: 0, right: 100 } },
	{ id: "1", box: { top: 0, bottom: 1000, left: 200, right: 300 } },
];

const lookupOf =
	(positions: Record<string, Record<string, number>>): AnchorLookup =>
	(column, id) => {
		const row = positions[column]?.[id];
		return row === undefined ? null : box(row * ROW, column === "0" ? 0 : 200, column === "0" ? 100 : 300);
	};

const measure = (ribbon: Ribbon, lookup: AnchorLookup, shift = 0, thickness?: number, plateau?: number) =>
	measureRibbon({
		ribbon,
		columns,
		lookup,
		rowHeight: ROW,
		shift,
		...(thickness === undefined ? {} : { thickness }),
		...(plateau === undefined ? {} : { plateau }),
	});

/** Split an SVG path into (x,y) coordinate pairs (per command piece). */
const pointsOf = (path: string): { x: number; y: number }[] =>
	path.split(/[MCZL]\s*/).flatMap((piece) => {
		const parts = piece
			.trim()
			.split(/[\s,]+/)
			.map(Number)
			.filter((n) => Number.isFinite(n));
		const out: { x: number; y: number }[] = [];
		for (let i = 0; i + 1 < parts.length; i += 2) out.push({ x: parts[i] ?? 0, y: parts[i + 1] ?? 0 });
		return out;
	});

const pathShape = (path: string): { moves: number; curves: number; closes: number } => ({
	moves: (path.match(/M/g) ?? []).length,
	curves: (path.match(/C/g) ?? []).length,
	closes: (path.match(/Z/g) ?? []).length,
});

describe("(a) one-ended ribbon is measured by the SAME pipeline", () => {
	// The lone row sits on column 0; the gap end names the gap BELOW row 2 of
	// column 1 — a thin synthetic second end BETWEEN rows.
	const ribbon: Ribbon = {
		id: "solo-gap",
		tone: "unique",
		ends: [
			{ column: "0", rows: ["1"] },
			{ column: "1", rows: [], gap: { after: "2" } },
		],
	};
	const lookup = lookupOf({ "0": { "1": 0 }, "1": { "2": 1 } });

	it("gets a non-null measured box (not skipped by positionRibbons)", () => {
		const shape = measure(ribbon, lookup);
		expect(shape).not.toBeNull();
		expect(shape?.box).not.toBeNull();
		expect(shape?.swept).not.toBeNull();
		const placed = positionRibbons(
			[{ ribbon, shape: shape! }],
			(r, shift, thickness, plateau) => measure(r, lookup, shift, thickness, plateau),
			ROW,
			undefined,
			() => [],
		);
		expect(placed.length).toBe(1);
		expect(placed[0]?.shape.box).not.toBeNull();
		// A slot was allocated for it — it spans a real vertical band.
		expect(placed[0]?.slot.bottom).toBeGreaterThan(placed[0]?.slot.top ?? Infinity);
	});

	it("bends into the opposite column and ends thin between rows", () => {
		const shape = measure(ribbon, lookup);
		const d = shape?.connectors[0]?.path ?? "";
		// Path reaches the opposite column's far edge (300) and starts at its own outer edge (0).
		const xs = pointsOf(d).map((p) => p.x);
		expect(Math.min(...xs)).toBe(0);
		expect(Math.max(...xs)).toBe(300);
		// The tip inside the opposite column is a thin (2px) inter-line end.
		const oppYs = pointsOf(d)
			.filter((p) => p.x >= 200)
			.map((p) => p.y);
		expect(Math.max(...oppYs) - Math.min(...oppYs)).toBeLessThanOrEqual(2);
	});
});

describe("(b) one-ended path uses the same waist curve as a two-ended one", () => {
	const twoEnded: Ribbon = {
		id: "two",
		ends: [
			{ column: "0", rows: ["1"] },
			{ column: "1", rows: ["1"] },
		],
	};
	const gapEnded: Ribbon = {
		id: "one",
		ends: [
			{ column: "0", rows: ["1"] },
			{ column: "1", rows: [], gap: { after: "2" } },
		],
	};
	const lookup = lookupOf({ "0": { "1": 0 }, "1": { "1": 0, "2": 1 } });

	it("emits one closed path with the same cubic waist structure", () => {
		const a = measure(twoEnded, lookup)?.connectors[0]?.path ?? "";
		const b = measure(gapEnded, lookup)?.connectors[0]?.path ?? "";
		expect(pathShape(b)).toEqual(pathShape(a));
		expect(pathShape(b)).toEqual({ moves: 1, curves: 4, closes: 1 });
	});

	it("the synthetic end tapers to the thin end via the existing waistPath", () => {
		const shape = measure(gapEnded, lookup);
		expect(shape?.label).toBeNull();
		// The waist half is positive (a real plateau), not the 1px hairline.
		expect(shape?.box).not.toBeNull();
		expect((shape?.box?.bottom ?? 0) - (shape?.box?.top ?? 0)).toBeGreaterThanOrEqual(4);
	});
});

describe("(c) captions are clamped to the corridor", () => {
	const label = "x".repeat(60); // 60 chars ≈ 360px in a 100px corridor
	const ribbon: Ribbon = {
		id: "cap",
		label,
		ends: [
			{ column: "0", rows: ["1"] },
			{ column: "1", rows: ["1"] },
		],
	};
	const lookup = lookupOf({ "0": { "1": 0 }, "1": { "1": 0 } });

	it("truncates an over-wide label with … and keeps the full text as a title", () => {
		const shape = measure(ribbon, lookup);
		const caption = shape?.caption;
		expect(caption).not.toBeNull();
		// The corridor is ax..bx = 100..200 → 100px wide.
		expect(caption?.maxWidth).toBe(100);
		expect(caption?.text.endsWith("…")).toBe(true);
		expect((caption?.text ?? "").length * 6).toBeLessThanOrEqual(100);
		expect(caption?.title).toBe(label);
	});

	it("leaves a short label intact with no title", () => {
		const short: Ribbon = { ...ribbon, id: "short", label: "dup" };
		const caption = measure(short, lookup)?.caption;
		expect(caption?.text).toBe("dup");
		expect(caption?.title).toBeUndefined();
	});
});

describe("(d) slot allocation packs disjoint plateau bands", () => {
	// Every lane leaves from the SAME row on column 0 but lands on a LOWER row
	// on column 1 — their waist boxes are naturally disjoint, while their cubic
	// approaches sweep through each other.
	const lookup = lookupOf({ "0": { "1": 0 }, "1": { a: 0, b: 1, c: 2, d: 3 } });
	const lane = (id: string, right: string): Ribbon => ({
		id,
		ends: [
			{ column: "0", rows: ["1"] },
			{ column: "1", rows: [right] },
		],
	});
	const ribbons = [lane("A", "a"), lane("B", "b"), lane("C", "c"), lane("D", "d")];

	it("natural waists are separated (the old algorithm would not have shifted)", () => {
		const boxes = ribbons.map((ribbon) => measure(ribbon, lookup)!.box!);
		for (let i = 0; i < boxes.length; i += 1) {
			for (let j = i + 1; j < boxes.length; j += 1) {
				const a = boxes[i]!;
				const b = boxes[j]!;
				expect(a.top < b.bottom && b.top < a.bottom).toBe(false);
			}
		}
	});

	it("the reserved swept slots are pairwise disjoint", () => {
		const natural = ribbons.map((ribbon) => ({ ribbon, shape: measure(ribbon, lookup)! }));
		const placed = positionRibbons(
			natural,
			(ribbon, shift, thickness, plateau) => measure(ribbon, lookup, shift, thickness, plateau),
			ROW,
			undefined,
			() => [],
		);
		const slots = placed.map((p) => p.slot);
		for (let i = 0; i < slots.length; i += 1) {
			for (let j = i + 1; j < slots.length; j += 1) {
				const a = slots[i]!;
				const b = slots[j]!;
				expect(a.top < b.bottom && b.top < a.bottom).toBe(false);
			}
		}
		// These lanes share ONE wall (their rows are adjacent), so the wall law
		// spreads their blocks evenly down it instead of leaving them stacked at
		// their own rows: the order is strictly top-down.
		const centres = placed.map((p) => (p.slot.top + p.slot.bottom) / 2);
		for (let i = 1; i < centres.length; i += 1) expect(centres[i]!).toBeGreaterThan(centres[i - 1]!);
	});
});

describe("(f) a green gap lane rides its gap Y, never below the code", () => {
	// Lone row on column 0 at row 0 (0..16); gap BELOW row 2 on column 1, whose
	// box is 18..34 → gap Y = 35, between rows.
	const ribbon: Ribbon = {
		id: "gap-ride",
		tone: "unique",
		ends: [
			{ column: "0", rows: ["1"] },
			{ column: "1", rows: [], gap: { after: "2" } },
		],
	};
	const lookup = lookupOf({ "0": { "1": 0 }, "1": { "2": 1 } });
	const gapAnchor = lookup("1", "2");
	const gapY = (gapAnchor?.bottom ?? 0) + 1;
	const codeBottom = gapAnchor?.bottom ?? 0;

	it("the thin tip's centre equals the gap Y", () => {
		const path = measure(ribbon, lookup)?.connectors[0]?.path ?? "";
		const inOpposite = pointsOf(path)
			.filter((p) => p.x >= 200)
			.map((p) => p.y);
		const tipY = (Math.max(...inOpposite) + Math.min(...inOpposite)) / 2;
		expect(Math.abs(tipY - gapY)).toBeLessThanOrEqual(0.5);
	});

	it("the whole path stays within one rowHeight of the code bottom", () => {
		const path = measure(ribbon, lookup)?.connectors[0]?.path ?? "";
		const ys = pointsOf(path).map((p) => p.y);
		expect(Math.max(...ys)).toBeLessThanOrEqual(codeBottom + ROW);
	});
});

describe("(g) a lone member hugs the opposite block via the placed map", () => {
	// A lone row on column 0 (index 4) + a block on column 1 (rows at indices
	// 2..3 → 36..70). The synthetic gap end must land in the inter-line gap
	// IMMEDIATELY under the block (y = blockBottom + 1), never at the lone
	// row's own bottom, and its packing anchor is the block's midpoint.
	const lone: Ribbon = { id: "lone", tone: "unique", ends: [{ column: "0", rows: ["5"] }] };
	const lookup = lookupOf({ "0": { "5": 4 }, "1": { "3": 2, "4": 3 } });
	const placed = new Map<string, readonly string[]>([["1", ["3", "4"]]]);
	const shape = measureRibbon({ ribbon: lone, columns, lookup, rowHeight: ROW, placed });
	const firstTop = lookup("1", "3")?.top ?? 0; // 36
	const lastBottom = lookup("1", "4")?.bottom ?? 0; // 70

	it("also hugs without a block when placed is absent (own row bottom)", () => {
		const alone = measureRibbon({ ribbon: lone, columns, lookup, rowHeight: ROW });
		const inOpp = pointsOf(alone?.connectors[0]?.path ?? "")
			.filter((p) => p.x >= 200)
			.map((p) => p.y);
		const tipY = (Math.max(...inOpp) + Math.min(...inOpp)) / 2;
		expect(Math.abs(tipY - ((lookup("0", "5")?.bottom ?? 0) + 1))).toBeLessThanOrEqual(0.5);
	});

	it("the thin tip lands in the gap immediately under the block", () => {
		const inOpp = pointsOf(shape?.connectors[0]?.path ?? "")
			.filter((p) => p.x >= 200)
			.map((p) => p.y);
		const tipY = (Math.max(...inOpp) + Math.min(...inOpp)) / 2;
		expect(Math.abs(tipY - (lastBottom + 1))).toBeLessThanOrEqual(0.5);
	});

	it("its packing anchor is the block midpoint (so it packs next to the red lane)", () => {
		expect(shape?.natural.hug).toBeCloseTo((firstTop + lastBottom) / 2, 5);
	});
});

describe("(e) captions commit after all ribbon paths", () => {
	const colour = { fill: "rgba(1,2,3,0.2)", hot: "rgba(1,2,3,0.4)" };
	const tone: ToneApi = {
		toneOf: () => "duplicate",
		colorOfKey: () => colour,
		fillOf: () => colour.fill,
		hotOf: () => colour.hot,
	};
	const cols: Column[] = [
		{ id: "0", rows: [{ id: "1", text: "a" }] },
		{ id: "1", rows: [{ id: "1", text: "a" }] },
	];
	const labelled: Ribbon = {
		id: "lab",
		label: "dup",
		ends: [
			{ column: "0", rows: ["1"] },
			{ column: "1", rows: ["1"] },
		],
	};
	const ctx: RibbonContext = {
		ribbons: [labelled],
		columns: cols,
		columnBoxes: columns,
		lookup: lookupOf({ "0": { "1": 0 }, "1": { "1": 0 } }),
		rowBoxes: [box(0, 0, 100), box(0, 200, 300)],
		rowHeight: ROW,
		tone,
		hotRibbon: null,
		hotBlock: null,
		hotRows: new Set<string>(),
		foldsOf: () => [],
	};

	it("a separate caption layer is the LAST child of the SVG", () => {
		const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
		const scene: Scene = sceneOf(ctx);
		const layers = commitScene({
			svg,
			layers: { hints: null, blocks: null, captions: null },
			scene,
			ctx,
			theme: codeBoard,
		});
		expect(svg.lastElementChild).toBe(layers.captions);
		expect(layers.captions.contains(layers.blocks)).toBe(false);
		expect(layers.captions.querySelectorAll("[data-caption]").length).toBe(1);
		// The blocks layer is between hints (first) and captions (last).
		const order = [...svg.children];
		expect(order.indexOf(layers.blocks)).toBeLessThan(order.indexOf(layers.captions));
	});
});
