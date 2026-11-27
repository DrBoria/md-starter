import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import type { MeasuredRibbon, RibbonNatural } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";
import type { AnchorLookup } from "@md-code/sections/default/data-display/CodeDiff/surface/types.js";
import { plateauOf, sleevePath } from "@md-code/sections/default/data-display/CodeDiff/ribbon/waist.js";
import { RIBBON } from "@md-code/sections/default/data-display/CodeDiff/constants.js";
import { round, thicknessOf, GAP_HALF } from "./constants.js";
import { measureEnds, sweptOf } from "./boxes.js";
import type { MeasuredEnd, PairContext, RibbonColumnBox } from "./boxes.js";
import { captionOf } from "./captions.js";
import { connectorsOf, pairOf } from "./connectors.js";
import type { MeasureArgs } from "./connectors.js";
/** The nearest column a lone end continues into (none when it is the only one). */
const nearestColumn = (ownColumn: string, ownBox: Box, columns: readonly RibbonColumnBox[]): RibbonColumnBox | null => {
	const centre = (ownBox.left + ownBox.right) / 2;
	const others = columns.filter((c): c is RibbonColumnBox & { box: Box } => c.id !== ownColumn && c.box !== null);
	if (others.length === 0) return null;
	return others.reduce((best, c) => (Math.abs(c.box.left - centre) < Math.abs(best.box.left - centre) ? c : best));
};

/** A virtual column just outside a lone column (the no-neighbour case): the
 *  SAME waist still bends into it, so a single-column board keeps one geometry. */
const virtualColumn = (ownColumn: string, ownCol: Box): RibbonColumnBox => ({
	id: `${ownColumn}:opposite`,
	box: {
		top: ownCol.top,
		bottom: ownCol.bottom,
		left: ownCol.right + RIBBON.VirtualColumnGap,
		right: ownCol.right + RIBBON.VirtualColumnWidth,
	},
});

interface Synthesized {
	readonly ends: MeasuredEnd[];
	readonly columns: RibbonColumnBox[];
}

/**
 * Give a LONE end a synthetic thin second end at an inter-line gap on the
 * opposite column. It is data only: the normal waistPath then bends it exactly
 * like a two-ended ribbon, and sweptOf gives it a measurable box (so the slot
 * allocator treats it like every other lane). The parenthesised gap metadata
 * (RibbonEnd.gap) is already measured above; this fallback only covers ribbons
 * that name a single end with no gap — it hugs the lone row's own inter-line gap.
 */
const synthesizeGapEnd = (
	lone: MeasuredEnd,
	columns: readonly RibbonColumnBox[],
	lookup: AnchorLookup,
	placed: ReadonlyMap<string, readonly string[]> | undefined,
): Synthesized | null => {
	if (lone.box === null) return null;
	const ownCol = columns.find((c) => c.id === lone.column)?.box ?? lone.box;
	const opp = nearestColumn(lone.column, ownCol, columns);
	const effColumns = opp === null ? [...columns, virtualColumn(lone.column, ownCol)] : [...columns];
	const target = opp ?? effColumns[effColumns.length - 1];
	if (target?.box == null) return null;
	// HUG THE BLOCK: the opposite column's placed rows (every OTHER ribbon's
	// ends) form the block this lone member belongs to. Below the block's last
	// row → the gap UNDER it; above its first row → the gap OVER it. With no
	// placed rows the lone row's own inter-line gap is the only fact there is.
	const ownCentre = (lone.box.top + lone.box.bottom) / 2;
	const boxes = (placed?.get(target.id) ?? [])
		.map((id) => lookup(target.id, id))
		.filter((b): b is Box => b !== null && b.bottom - b.top > RIBBON.MinRowHeight);
	let gapY = round(lone.box.bottom + RIBBON.GapNudge);
	// The block this lone member hugs: the opposite column's placed rows. Its
	// midpoint becomes the lane's packing anchor so the green plateau packs NEXT
	// TO the red lane of the same block (never separated by other lanes).
	let hug = round(ownCentre);
	if (boxes.length > 0) {
		const first = Math.min(...boxes.map((b) => b.top));
		const last = Math.max(...boxes.map((b) => b.bottom));
		hug = round((first + last) / 2);
		// The tip enters the inter-line gap IMMEDIATELY at the block boundary
		// (no folded/other rows between): just below its last row / above its first.
		gapY = ownCentre >= hug ? round(last + RIBBON.GapNudge) : round(first - RIBBON.GapNudge);
	}
	const thin: Box = { top: gapY - GAP_HALF, bottom: gapY + GAP_HALF, left: target.box.left, right: target.box.right };
	const synth: MeasuredEnd = { column: target.id, blocks: [{ box: thin, rows: [] }], box: thin, gap: true, hug };
	const leftOf = (end: MeasuredEnd): number =>
		columns.find((c) => c.id === end.column)?.box?.left ?? end.box?.left ?? 0;
	const ends = [lone, synth].sort((a, b) => leftOf(a) - leftOf(b));
	return { ends, columns: effColumns };
};

const centreY = (box: Box): number => (box.top + box.bottom) / 2;

/** The lane's natural vertical facts: its centre (the gap Y for a gap lane,
 *  else the midpoint of its outer ends), its end span, and its band thickness.
 *  `spans` keeps the REAL rows per column (a synthetic gap tip is excluded) so
 *  grouping and the shared plateau only ever read boxes a reader can see. */
const naturalOf = (ends: readonly MeasuredEnd[], thickness: number): RibbonNatural => {
	const boxes = ends.map((e) => e.box).filter((b): b is Box => b !== null);
	const top = round(Math.min(...boxes.map((b) => b.top)));
	const bottom = round(Math.max(...boxes.map((b) => b.bottom)));
	const gap = ends
		.filter((e) => e.gap)
		.map((e) => e.box)
		.find((b): b is Box => b !== null);
	const centres = boxes.map(centreY);
	const firstCentre = centres[0] ?? 0;
	const lastCentre = centres[centres.length - 1] ?? firstCentre;
	const center = gap !== undefined ? round(centreY(gap)) : round((firstCentre + lastCentre) / 2);
	// A gap lane packs next to the block it hugs (its `hug` midpoint), while its
	// plateau centre stays at the gap Y. Ordinary lanes hug themselves.
	const hug = ends.find((e) => e.hug !== undefined)?.hug ?? center;
	const spans = ends
		.filter((e): e is MeasuredEnd & { box: Box } => !e.gap && e.box !== null)
		.map((e) => ({ column: e.column, top: round(e.box.top), bottom: round(e.box.bottom) }));
	return { center, top, bottom, thickness, hug, spans };
};

/**
 * Measure one ribbon. Returns null when NO end is on screen. Two or more ends
 * draw ONE unbroken strip across them; a single end gets a synthetic thin gap
 * end on the opposite column and is measured by the SAME waist pipeline.
 */
export const measureRibbon = ({
	ribbon,
	columns,
	lookup,
	rowHeight,
	shift = 0,
	thickness,
	plateau,
	placed,
}: MeasureArgs): MeasuredRibbon | null => {
	const measured = measureEnds(ribbon, columns, lookup);
	const first = measured[0];
	if (first === undefined) return null;
	const label = ribbon.label ?? null;
	const gapEnded = measured.length === 1 || measured.some((e) => e.gap);
	const t = thickness ?? thicknessOf(label, gapEnded, rowHeight);
	let ends = measured;
	let effColumns = columns;
	if (measured.length === 1) {
		const synthesized = synthesizeGapEnd(first, columns, lookup, placed);
		if (synthesized === null) return null;
		ends = synthesized.ends;
		effColumns = synthesized.columns;
	}
	const natural = naturalOf(ends, t);
	const ctx: PairContext = {
		columns: effColumns,
		shift,
		thickness: t,
		center: natural.center,
		...(plateau === undefined ? {} : { plateau }),
	};
	const { caption, box } = captionOf(ends, ctx, label);
	// A TWO-COLUMN connector splits its path into the BLOCK's plateau and the
	// unit's own sleeves; N-end connectors (3+ columns) keep the full path.
	const pair =
		ends.length === 2 && ends[0] !== undefined && ends[1] !== undefined ? pairOf(ends[0], ends[1], ctx) : null;
	const band = pair === null ? null : plateauOf(pair.input, pair.waist);
	const sleeves = pair === null || band === null ? null : sleevePath(pair.input, pair.waist, band);
	return {
		id: ribbon.id,
		tone: ribbon.tone ?? "duplicate",
		label,
		connectors: connectorsOf(ends, ctx),
		caption,
		box,
		swept: sweptOf(ends, box),
		plateau: band,
		sleeves,
		natural,
	};
};
