import { describe, expect, it } from "vitest";
import type { BlockGroup, PaintGroup } from "@md-code/sections/default/data-display/CodeDiff/ribbon/plateau.js";
import {
	cutGroups,
	paintedBlocks,
	paintGroups,
} from "@md-code/sections/default/data-display/CodeDiff/ribbon/plateau.js";
import type { ToneApi } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/tone.js";
import type { PlateauBox } from "@md-code/sections/default/data-display/CodeDiff/ribbon/waist.js";

// ── ONE HOVER, TWO TONES ──────────────────────────────────────────────────
//
// The `property` pair of the entities report: TWO blocks of ONE tone (two
// ribbons per row, seven rows) whose fans meet in the SAME corridor edge zone.
// A hovered point must read as EXACTLY TWO tones — the hover tone on the thing
// the pointer is about and on everything it leads to, the standing tone on
// everything else. Two alphas of one colour over one pixel would composite into
// a third tone; the model forbids it by naming ONE winner per colour.

const SAME = "same";
const ERROR = "error";
const COLOR = "rgb(255, 107, 107)";
const OTHER = "rgb(255, 60, 60)";
const FILL = `rgba(255, 107, 107, 0.16)`;
const HOT = `rgba(255, 107, 107, 0.3)`;
const FILL_ALPHA = 0.16;
const HOT_ALPHA = 0.3;

const colour = { fill: FILL, hot: HOT };
const tone: ToneApi = {
	toneOf: () => SAME,
	colorOfKey: (key: string) =>
		key === ERROR ? { fill: `rgba(255, 60, 60, 0.16)`, hot: `rgba(255, 60, 60, 0.3)` } : colour,
	fillOf: () => FILL,
	hotOf: () => HOT,
};

const UPPER: PlateauBox = { x1: 500, x2: 700, top: 100, bottom: 160 };
const LOWER: PlateauBox = { x1: 500, x2: 700, top: 162, bottom: 222 };
const FAR: PlateauBox = { x1: 500, x2: 700, top: 224, bottom: 284 };

const blockOf = (toneKey: string, plateau: PlateauBox, members: readonly string[]): BlockGroup => ({
	tone: toneKey,
	hot: false,
	plateau,
	members,
});

/** Block `a` sits above block `b`: both paint the SAME tone, so their fans cross. */
const blocksNamed = (hotBlock: string | null): BlockGroup[] => [
	{ ...blockOf(SAME, UPPER, ["a1", "a2", "a3"]), hot: hotBlock !== null && ["a1", "a2", "a3"].includes(hotBlock) },
	{ ...blockOf(SAME, LOWER, ["b1", "b2", "b3"]), hot: hotBlock !== null && ["b1", "b2", "b3"].includes(hotBlock) },
	blockOf(ERROR, FAR, ["c1", "c2", "c3"]),
];

interface Segment {
	readonly kind: "body" | "connector";
	readonly of: string;
	readonly color: string;
	readonly alpha: number;
}

/** The model's decision laid flat: WHICH segments are painted, in WHICH tone. */
const segmentsOf = (groups: readonly PaintGroup[]): Segment[] =>
	groups.flatMap((group) =>
		group.blocks.flatMap((block): Segment[] => [
			...(block.plateau === null
				? []
				: [{ kind: "body" as const, of: block.members.join(" "), color: group.color, alpha: group.alpha }]),
			...(block.painted ?? block.members).map((id) => ({
				kind: "connector" as const,
				of: id,
				color: group.color,
				alpha: group.alpha,
			})),
		]),
	);

const committing = (hotRibbon: string | null, hotBlock: string | null): PaintGroup[] => {
	const hot = { hotRibbon, hotBlock };
	return paintGroups(paintedBlocks(blocksNamed(hotBlock), hot), { tone, ...hot });
};

describe("a caption hover burns the WHOLE block in ONE tone", () => {
	// A caption/body hover names both: the chain it belongs to and its block.
	const groups = committing("a1", "a1");
	const hot = groups.filter((group) => group.hot);

	it("puts the body and every connector of the hovered block in ONE hover tone", () => {
		expect(hot.length).toBe(1);
		const chain = segmentsOf(hot);
		expect(chain.map((segment) => segment.kind)).toEqual(["body", "connector", "connector", "connector"]);
		expect(chain[0]?.of).toBe("a1 a2 a3");
		expect(new Set(chain.map((segment) => segment.alpha))).toEqual(new Set([HOT_ALPHA]));
		expect(new Set(chain.map((segment) => segment.color))).toEqual(new Set([COLOR]));
	});

	it("keeps the OTHER block of the same colour at the standing tone", () => {
		const standing = groups.filter((group) => !group.hot && group.color === COLOR);
		expect(standing.length).toBe(1);
		const segments = segmentsOf(standing).filter((segment) => segment.color === COLOR);
		expect(new Set(segments.map((segment) => segment.alpha))).toEqual(new Set([FILL_ALPHA]));
		expect(segments.filter((segment) => segment.kind === "body").map((segment) => segment.of)).toEqual(["b1 b2 b3"]);
	});

	it("names the hot group as the colour's ONE winner, so no pixel shows two alphas", () => {
		const occluders = cutGroups(groups);
		expect(occluders.get(COLOR)).toBe(groups.indexOf(hot[0] as PaintGroup));
		for (const [at, group] of groups.entries())
			if (group.color === COLOR) expect(occluders.get(COLOR) === at).toBe(group.hot);
	});

	it("leaves another colour in its own group, at its own standing alpha", () => {
		const other = groups.filter((group) => group.color === OTHER);
		expect(other.length).toBe(1);
		expect(other[0]?.alpha).toBeCloseTo(FILL_ALPHA, 9);
		expect(cutGroups(groups).has(OTHER)).toBe(false);
	});
});

describe("a row hover burns the unit's own body band and its both-side connector", () => {
	const groups = committing("a2", null);
	const hot = groups.filter((group) => group.hot);

	it("gives the hovered unit ONE tone: the body it runs through and its connector", () => {
		expect(hot.length).toBe(1);
		expect(hot[0]?.blocks.length).toBe(1);
		const node = hot[0]?.blocks[0];
		expect(node?.members).toEqual(["a2"]);
		expect(node?.painted).toEqual(["a2"]);
		// The body is the unit's own band — the full plateau, never a one-row stub.
		expect(node?.plateau).toEqual(UPPER);
		expect(segmentsOf(hot).map((segment) => segment.kind)).toEqual(["body", "connector"]);
	});

	it("paints the block's body ONCE: the standing node of that block paints none", () => {
		const [standing, hotGroup] = groups;
		expect(standing?.hot).toBe(false);
		expect(hotGroup?.hot).toBe(true);
		// Block `a` is split: its standing node paints the OTHER two units and NO
		// body — the body belongs to the hot node, so the band burns in one tone.
		expect(standing?.blocks.map((block) => block.members.join(" "))).toEqual(["a1 a2 a3", "b1 b2 b3"]);
		expect(standing?.blocks.filter((block) => block.plateau !== null).map((block) => block.members.join(" "))).toEqual([
			"b1 b2 b3",
		]);
		expect(hotGroup?.blocks.filter((block) => block.plateau !== null).map((block) => block.plateau)).toEqual([UPPER]);
	});

	it("keeps every other unit of that colour standing", () => {
		const standing = segmentsOf(groups.filter((group) => !group.hot && group.color === COLOR)).map(
			(segment) => segment.of,
		);
		expect(standing).toEqual(["a1", "a3", "b1 b2 b3", "b1", "b2", "b3"]);
		expect(segmentsOf(hot).map((segment) => segment.of)).toEqual(["a2", "a2"]);
		expect(new Set(segmentsOf(hot).map((segment) => segment.alpha))).toEqual(new Set([HOT_ALPHA]));
	});

	it("names the hot group as the colour's ONE winner", () => {
		expect(cutGroups(groups).get(COLOR)).toBe(groups.indexOf(hot[0] as PaintGroup));
	});
});

describe("no hover: one group per colour, nothing to cut", () => {
	const groups = committing(null, null);

	it("paints every block of a colour at ONE alpha", () => {
		expect(groups.map((group) => group.color)).toEqual([COLOR, OTHER]);
		expect(groups.map((group) => group.alpha)).toEqual([FILL_ALPHA, FILL_ALPHA]);
	});

	it("needs no cut", () => {
		expect(cutGroups(groups).size).toBe(0);
	});
});
