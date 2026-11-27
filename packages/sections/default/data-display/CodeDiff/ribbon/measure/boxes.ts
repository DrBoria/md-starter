import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import type { Ribbon, RibbonEnd, RibbonSwept } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";
import type { AnchorLookup } from "@md-code/sections/default/data-display/CodeDiff/surface/types.js";
import { gapYOf } from "@md-code/sections/default/data-display/CodeDiff/ribbon/gap.js";
import type { WaistInput } from "@md-code/sections/default/data-display/CodeDiff/ribbon/waist.js";
import { RIBBON } from "@md-code/sections/default/data-display/CodeDiff/constants.js";
import { round, ADJACENT, GAP_HALF } from "./constants.js";
import type { MeasureArgs } from "./connectors.js";
/** A column's measured extent: its identity plus the box it occupies (or null
 *  when it is not on screen). The identity half is shared with every named
 *  column list; the box half is what measuring adds. */
export interface RibbonColumnBox {
	readonly id: string;
	readonly box: Box | null;
}

/** A measured block: its extent plus the row ids it covers. */
interface MeasuredBlock {
	readonly box: Box;
	readonly rows: readonly (string | number)[];
}

/** A measured end: its real row boxes, gathered into contiguous blocks. */
interface MeasuredEnd {
	readonly column: string;
	readonly blocks: readonly MeasuredBlock[];
	readonly box: Box | null;
	/** True when this end is a THIN inter-line gap tip (no real row). */
	readonly gap: boolean;
	/** The block midpoint this synthetic gap end hugs. The packer orders the
	 *  lane next to that block's lanes (its plateau sits parallel to the red
	 *  lane of the same block, while the thin tip stays at its gap Y). */
	readonly hug?: number;
}

/** The knobs every pair measurement shares: the measure args' geometry half. */
type PairContext = Pick<MeasureArgs, "columns"> & {
	readonly shift: number;
	readonly thickness: number;
	readonly center: number;
	readonly plateau?: number;
};

/** Gather measured ids into contiguous blocks by visual adjacency. */
const blocksOf = (boxes: readonly { id: string | number; box: Box }[]): MeasuredBlock[] => {
	const sorted = [...boxes].sort((a, b) => a.box.top - b.box.top);
	const out: MeasuredBlock[] = [];
	for (const { id, box } of sorted) {
		const last = out[out.length - 1];
		if (last !== undefined && box.top <= last.box.bottom + ADJACENT) {
			const merged: Box = {
				top: Math.min(last.box.top, box.top),
				bottom: Math.max(last.box.bottom, box.bottom),
				left: Math.min(last.box.left, box.left),
				right: Math.max(last.box.right, box.right),
			};
			out[out.length - 1] = { box: merged, rows: [...last.rows, id] };
		} else out.push({ box: { ...box }, rows: [id] });
	}
	return out;
};

const endBox = (boxes: readonly Box[]): Box => ({
	top: Math.min(...boxes.map((b) => b.top)),
	bottom: Math.max(...boxes.map((b) => b.bottom)),
	left: Math.min(...boxes.map((b) => b.left)),
	right: Math.max(...boxes.map((b) => b.right)),
});

/** ONE closed strip covering both rows (outer edge → outer edge) and the
 *  corridor between them — the N-end connector, same one-entity rule. */
const connectorPath = (a: Box, b: Box, edges: { ax: number; bx: number; al: number; br: number }): string => {
	const { ax, bx, al, br } = edges;
	const mid = round((ax + bx) / 2);
	return [
		`M ${round(al)} ${round(a.top)}`,
		`L ${round(ax)} ${round(a.top)}`,
		`C ${mid} ${round(a.top)} ${mid} ${round(b.top)} ${round(bx)} ${round(b.top)}`,
		`L ${round(br)} ${round(b.top)}`,
		`L ${round(br)} ${round(b.bottom)}`,
		`L ${round(bx)} ${round(b.bottom)}`,
		`C ${mid} ${round(b.bottom)} ${mid} ${round(a.bottom)} ${round(ax)} ${round(a.bottom)}`,
		`L ${round(al)} ${round(a.bottom)}`,
		"Z",
	].join(" ");
};

/** Only REAL row boxes anchor a ribbon: a fold's zero-height point is not a row. */
const realBoxes = (
	end: { column: string; rows?: readonly (string | number)[] },
	lookup: AnchorLookup,
): { id: string | number; box: Box }[] =>
	(end.rows ?? [])
		.map((id) => ({ id, box: lookup(end.column, String(id)) }))
		.filter(
			(e): e is { id: string | number; box: Box } => e.box !== null && e.box.bottom - e.box.top > RIBBON.MinRowHeight,
		);

/**
 * A GAP end's measured box: a THIN box at the inter-line gap it names on its
 * own column. This is how a one-ended ribbon gets a second, synthetic end
 * measured through the SAME pipeline as a two-ended one: data (a thin box),
 * never a second geometry. Empty when the gap's anchor row is off screen.
 */
const gapBoxes = (
	end: RibbonEnd,
	columns: readonly RibbonColumnBox[],
	lookup: AnchorLookup,
): { id: string | number; box: Box }[] => {
	const y = gapYOf(end, lookup);
	if (y === null) return [];
	const col = columns.find((c) => c.id === end.column)?.box;
	if (col === null || col === undefined) return [];
	return [
		{
			id: `gap:${end.column}:${round(y)}`,
			box: { top: y - GAP_HALF, bottom: y + GAP_HALF, left: col.left, right: col.right },
		},
	];
};

/** An end's measured boxes: its real rows, or a thin inter-line gap box. */
const endBoxes = (
	end: RibbonEnd,
	columns: readonly RibbonColumnBox[],
	lookup: AnchorLookup,
): { boxes: { id: string | number; box: Box }[]; gap: boolean } => {
	const real = realBoxes(end, lookup);
	if (real.length > 0) return { boxes: real, gap: false };
	return { boxes: gapBoxes(end, columns, lookup), gap: true };
};

/** The ribbon's ends in column order, each with its measured blocks. */
const measureEnds = (ribbon: Ribbon, columns: readonly RibbonColumnBox[], lookup: AnchorLookup): MeasuredEnd[] => {
	const orderOf = (id: string): number => columns.findIndex((c) => c.id === id);
	return (ribbon.ends ?? [])
		.map((end) => ({ end, order: orderOf(end.column) }))
		.filter((e) => e.order >= 0)
		.sort((a, b) => a.order - b.order)
		.map(({ end }) => {
			const { boxes, gap } = endBoxes(end, columns, lookup);
			return {
				column: end.column,
				blocks: blocksOf(boxes),
				box: boxes.length > 0 ? endBox(boxes.map((b) => b.box)) : null,
				gap,
			};
		})
		.filter((e) => e.box !== null);
};

/** The full corridor sweep of a lane: every end box plus the waist box. */
const sweptOf = (ends: readonly MeasuredEnd[], box: Box | null): RibbonSwept | null => {
	const boxes = ends.map((e) => e.box).filter((b): b is Box => b !== null);
	if (box !== null) boxes.push(box);
	if (boxes.length === 0) return null;
	return { top: round(Math.min(...boxes.map((b) => b.top))), bottom: round(Math.max(...boxes.map((b) => b.bottom))) };
};

/** One end's x-edges: the corridor edge (towards the neighbour) and the outer
 *  column edge the ribbon's row coverage reaches. */
const endEdges = (end: MeasuredEnd, ctx: PairContext, side: "left" | "right"): { corridor: number; outer: number } => {
	const col = ctx.columns.find((c) => c.id === end.column)?.box ?? null;
	const own = end.box ?? { top: 0, bottom: 0, left: 0, right: 0 };
	if (col === null)
		return side === "left" ? { corridor: own.right, outer: own.left } : { corridor: own.left, outer: own.right };

	return side === "left" ? { corridor: col.right, outer: col.left } : { corridor: col.left, outer: col.right };
};

/** The waist inputs for a pair of ends (the corridor the label rides). */
const waistInputOf = (left: MeasuredEnd, right: MeasuredEnd, ctx: PairContext): WaistInput | null => {
	if (left.box === null || right.box === null) return null;
	const le = endEdges(left, ctx, "left");
	const re = endEdges(right, ctx, "right");
	return {
		a: left.box,
		b: right.box,
		ax: le.corridor,
		bx: re.corridor,
		al: le.outer,
		br: re.outer,
		thickness: ctx.thickness,
		shift: ctx.shift,
		center: ctx.center,
		...(ctx.plateau === undefined ? {} : { plateau: ctx.plateau }),
	};
};
export { connectorPath, waistInputOf, measureEnds, sweptOf };
export type { MeasuredEnd, PairContext };
