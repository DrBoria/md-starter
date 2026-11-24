import { describe, expect, it } from "vitest";
import { measureRibbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure.js";
import type { RibbonColumnBox } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure.js";
import { positionRibbons } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/position.js";
import type { Ribbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";
import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import type { AnchorLookup } from "@md-code/sections/default/data-display/CodeDiff/surface/types.js";

// ONE PLATEAU PER BLOCK: adjacent lanes with the SAME caption + tone share ONE
// plateau and ONE caption. They keep their own chains (ids, ends, connectors) —
// the pairing law is untouched. Different captions never merge.

const ROW = 18;
const columns: RibbonColumnBox[] = [
	{ id: "0", box: { top: 0, bottom: 1000, left: 0, right: 100 } },
	{ id: "1", box: { top: 0, bottom: 1000, left: 200, right: 300 } },
];

const rowBox = (row: number, column: string): Box => ({ top: row * ROW, bottom: row * ROW + ROW - 2, left: column === "0" ? 0 : 200, right: column === "0" ? 100 : 300 });
const lookup: AnchorLookup = (column, id) => {
	const n = Number(id);
	return Number.isInteger(n) && n >= 1 && n <= 8 ? rowBox(n - 1, column) : null;
};

const lane = (id: string, row: string, over: Partial<Ribbon> = {}): Ribbon => ({
	id,
	tone: "duplicate",
	label: "return",
	ends: [{ column: "0", rows: [row] }, { column: "1", rows: [row] }],
	...over,
});

const measure = (ribbon: Ribbon, shift: number, thickness?: number) =>
	measureRibbon({ ribbon, columns, lookup, rowHeight: ROW, shift, ...(thickness === undefined ? {} : { thickness }) });

const placedOf = (ribbons: readonly Ribbon[]) =>
	positionRibbons(ribbons.map((ribbon) => ({ ribbon, shape: measure(ribbon, 0)! })), measure, ROW);

describe("(c) three adjacent lanes with the same caption share ONE plateau + ONE caption", () => {
	const ribbons = [lane("a", "1"), lane("b", "2"), lane("c", "3")];
	const placed = placedOf(ribbons);

	it("assigns all three the SAME slot (one plateau, never stacked)", () => {
		const first = placed[0]!.slot;
		for (const p of placed) {
			expect(p.slot.top).toBe(first.top);
			expect(p.slot.bottom).toBe(first.bottom);
		}
	});

	it("paints exactly ONE caption for the block", () => {
		expect(placed.filter((p) => p.shape.caption !== null).length).toBe(1);
	});

	it("keeps every chain's ends and id unchanged (per-chain connectors)", () => {
		expect(placed.map((p) => p.ribbon.id)).toEqual(["a", "b", "c"]);
		placed.forEach((p, i) => {
			expect(p.ribbon.ends).toEqual(ribbons[i]!.ends);
			expect(p.shape.connectors.length).toBe(1);
		});
	});
});

describe("different captions never merge", () => {
	const ribbons = [lane("a", "1", { label: "return" }), lane("b", "2", { label: "throw" }), lane("c", "3", { label: "return" })];
	const placed = placedOf(ribbons);

	it("gives the different-caption lane its own plateau and caption", () => {
		// a and c share 'return' only if adjacent; b ('throw') between them breaks
		// the run, so a/b/c are pairwise distinct plateaus with all captions.
		expect(placed.filter((p) => p.shape.caption !== null).length).toBe(3);
		const tops = new Set(placed.map((p) => p.slot.top));
		expect(tops.size).toBe(3);
	});
});

describe("same caption but non-adjacent lanes stay separate plateaus", () => {
	const ribbons = [lane("a", "1"), lane("b", "6")];
	const placed = placedOf(ribbons);

	it("does not merge lanes whose rows are far apart", () => {
		expect(placed[0]!.slot.top).not.toBe(placed[1]!.slot.top);
		expect(placed.filter((p) => p.shape.caption !== null).length).toBe(2);
	});
});
