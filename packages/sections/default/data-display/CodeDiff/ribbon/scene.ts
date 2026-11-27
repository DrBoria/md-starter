import type { Ribbon, MeasuredRibbon } from "./types.js";
import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import { measureRibbon } from "./measure.js";
import { positionRibbons } from "./hooks/position.js";
import type { Positioned, BoardBounds } from "./hooks/position.js";
import { groupHintPath } from "./svg.js";
import type { RibbonContext } from "./context.js";

/**
 * The backdrop scene: measure every ribbon against the live layout and
 * allocate corridor slots. A ribbon is ONE entity — its single path covers
 * its rows and the corridor; there are no separate band elements. A hovered
 * group header adds corridor hint lanes. No React — the paint hook commits.
 */
export interface Scene {
	readonly measured: readonly Positioned[];
	readonly hints: SVGElement[];
	/** The board's PAINTED vertical extent in frame coordinates: the union of
	 *  the rendered rows and every allocated lane slot. Slots are packed INSIDE
	 *  the row band (the band never grows), so the extent never exceeds the
	 *  code's own content — a synced scroll cannot detach ribbons from rows.
	 *  Null when nothing is drawn. */
	readonly extent: PaintedExtent | null;
}

/** A vertical band in frame coordinates (0 = the board's top edge). */
export interface PaintedExtent {
	readonly top: number;
	readonly bottom: number;
}

/** The painted extent: the row band UNION every lane's allocated slot (which
 *  already contains its caption glyph band) and every caption baseline. Slots
 *  live inside the row band, so this never exceeds the rows' own extent. */
const extentOf = (measured: readonly Positioned[], rowBoxes: readonly Box[]): PaintedExtent | null => {
	let top = Infinity;
	let bottom = -Infinity;
	for (const box of rowBoxes) {
		if (box.top < top) top = box.top;
		if (box.bottom > bottom) bottom = box.bottom;
	}
	for (const lane of measured) {
		if (lane.slot.top < top) top = lane.slot.top;
		if (lane.slot.bottom > bottom) bottom = lane.slot.bottom;
		if (lane.shape.caption !== null && lane.shape.caption.y > bottom) bottom = lane.shape.caption.y;
	}
	return Number.isFinite(top) && Number.isFinite(bottom) ? { top, bottom } : null;
};

/** The row keys a ribbon's ends name. */
const chainKeys = (ribbon: Ribbon): Set<string> => {
	const keys = new Set<string>();
	for (const end of ribbon.ends ?? []) for (const id of end.rows ?? []) keys.add(`${end.column}::${String(id)}`);
	return keys;
};

/** Every placed row id per column — the blocks a lone member hugs. Built from
 *  ALL ribbons' ends (include the ribbon being measured: its own rows sit on
 *  its own column, so they never pollute the opposite column's block). */
const placedOf = (ribbons: readonly Ribbon[]): Map<string, string[]> => {
	const placed = new Map<string, string[]>();
	for (const ribbon of ribbons) {
		for (const end of ribbon.ends ?? []) {
			const rows = placed.get(end.column) ?? [];
			for (const id of end.rows ?? []) rows.push(String(id));
			placed.set(end.column, rows);
		}
	}
	return placed;
};

/** The band the rendered rows occupy: the first row's top to the last row's
 *  bottom. A fold row is a rendered row, so it counts — it holds screen space. */
const boardBounds = (boxes: readonly Box[]): BoardBounds | undefined => {
	if (boxes.length === 0) return undefined;
	let top = Infinity;
	let bottom = -Infinity;
	for (const box of boxes) {
		if (box.top < top) top = box.top;
		if (box.bottom > bottom) bottom = box.bottom;
	}
	return { top, bottom };
};

/** Measure every ribbon, then allocate one corridor slot per lane. */
const placeAll = (ctx: RibbonContext): Positioned[] => {
	const placed = placedOf(ctx.ribbons);
	const natural: { ribbon: Ribbon; shape: MeasuredRibbon }[] = [];
	for (const ribbon of ctx.ribbons) {
		const shape = measureRibbon({
			ribbon,
			columns: ctx.columnBoxes,
			lookup: ctx.lookup,
			rowHeight: ctx.rowHeight,
			placed,
		});
		if (shape !== null) natural.push({ ribbon, shape });
	}
	// THE BOARD'S ROW BOUNDS: the rendered ROWS' extents are the first/last visible
	// row of the code — never the column pane (that is the whole scrollable area).
	// Slots may not escape this band (a crowded corridor SHRINKS).
	const bounds = boardBounds(ctx.rowBoxes);
	// ONE LANE, ONE SLOT: crowded corridors pack a lane's plateau (and its
	// caption) into a bounded band between rows; ends never leave their rows.
	// A block's members all receive the SAME absolute plateau (its slot centre).
	return positionRibbons(
		natural,
		(ribbon, shift, thickness, plateau) =>
			measureRibbon({
				ribbon,
				columns: ctx.columnBoxes,
				lookup: ctx.lookup,
				rowHeight: ctx.rowHeight,
				placed,
				shift,
				thickness,
				...(plateau === undefined ? {} : { plateau }),
			}),
		ctx.rowHeight,
		bounds,
		ctx.foldsOf,
	);
};

/** A hovered group header's member hints — corridor lanes, never over the
 *  hot chain's own rows (the hot ribbon already covers them). */
const hintLanes = (ctx: RibbonContext, hotKeys: ReadonlySet<string>): SVGElement[] =>
	[...ctx.hotRows]
		.filter((key) => !hotKeys.has(key))
		.map((key) => groupHintPath(ctx, key))
		.filter((path): path is SVGElement => path !== null);

export const sceneOf = (ctx: RibbonContext): Scene => {
	const measured = placeAll(ctx);
	const hotChain = ctx.hotRibbon === null ? null : (measured.find((m) => m.ribbon.id === ctx.hotRibbon) ?? null);
	const hotKeys = hotChain === null ? new Set<string>() : chainKeys(hotChain.ribbon);
	return { measured, hints: hintLanes(ctx, hotKeys), extent: extentOf(measured, ctx.rowBoxes) };
};
