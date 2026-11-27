import type { Ribbon, MeasuredRibbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";
import type { FoldBox } from "@md-code/sections/default/data-display/CodeDiff/surface/types.js";
import type { GroupingKeyOf } from "@md-code/sections/default/data-display/CodeDiff/ribbon/grouping.js";
import { slotOf } from "./slots.js";
import type { BoardBounds, Positioned, Lane } from "./slots.js";
import { allocate } from "./allocate.js";
import type { AllocContext } from "./allocate.js";
/**
 * Allocate one corridor slot per lane. `measure(ribbon, shift, thickness,
 * plateau)` re-measures a lane at its packed band: `plateau` is the ABSOLUTE
 * centre of the block's flat band, so every member of a block shares one
 * `nodeY` and one `half`. Ends never move. Lanes keep their input identity (and
 * index). `foldsOf` reports a column's fold buttons in screen coordinates so
 * hidden rows count as uncovered rows between walls.
 */
export const positionRibbons = (
	measured: readonly { ribbon: Ribbon; shape: MeasuredRibbon }[],
	measure: (ribbon: Ribbon, shift: number, thickness: number, plateau?: number) => MeasuredRibbon | null,
	rowHeight: number,
	bounds: BoardBounds | undefined,
	foldsOf: (column: string) => readonly FoldBox[],
): Positioned[] => {
	const corridors = new Map<string, Lane[]>();
	measured.forEach((entry, at) => {
		const box = entry.shape.box;
		if (box === null) return;
		const key = `${Math.round(box.left)}:${Math.round(box.right)}`;
		const list = corridors.get(key) ?? [];
		list.push({ at, natural: entry.shape.natural });
		corridors.set(key, list);
	});
	const out: Positioned[] = measured.map((entry) => ({
		ribbon: entry.ribbon,
		shape: entry.shape,
		shift: 0,
		slot: slotOf(entry.shape.natural),
	}));
	// THE GROUPING KEY: the FULL caption text (percent suffix included) + tone.
	const keyOf: GroupingKeyOf = (at) => {
		const entry = measured[at];
		const label = entry?.ribbon.label ?? null;
		return label === null ? null : `${label}\u0000${entry!.shape.tone}`;
	};
	const ctx: AllocContext = { measured, measure, rowHeight, bounds, foldsOf, keyOf, out };
	for (const lanes of corridors.values()) allocate(lanes, ctx);
	return out;
};
