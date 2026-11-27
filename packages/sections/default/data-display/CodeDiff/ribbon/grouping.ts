import type { RibbonNatural } from "./types.js";
import { RIBBON } from "@md-code/sections/default/data-display/CodeDiff/constants.js";

/**
 * ── GROUPING: ONE LAW, NO MODES ────────────────────────────────────────────
 *
 * A block is pure visual sugar: several units of ONE corridor that share a
 * grouping key paint ONE flat plateau and ONE caption. Every unit still paints
 * its own path to its own rows — grouping never touches ends, ids or anchors.
 *
 * THE LAW:
 *   1. WALL. Take EVERY real row interval of EVERY unit of the corridor (both
 *      columns, one shared vertical axis) and walk them top-down. Two
 *      neighbours stay inside one wall while the rows between them stay
 *      uncovered by fewer than `RIBBON.WallGapRows` rows. A fold button takes
 *      ONE row of screen space whatever it hides, so a fold hiding `count`
 *      rows adds `count - 1` uncovered rows to that gap.
 *   2. KEY. `label + tone` (the same key the caption uses). A unit with no
 *      label has NO key and never groups.
 *   3. BLOCK. All units of one wall with one key. Blocks are ordered by the
 *      top of their topmost unit, ties by the unit's input index.
 */

/** One unit handed to the grouping step: its index and its natural facts. */
export interface GroupingLane {
	readonly at: number;
	readonly natural: RibbonNatural;
}

/** The full grouping key of a unit (`null` = unlabeled, never groups). */
export type GroupingKeyOf = (at: number) => string | null;

/** One REAL row interval of one unit, in screen coordinates (`at` = unit index). */
export interface RowInterval {
	readonly top: number;
	readonly bottom: number;
	readonly column: string;
	readonly at: number;
}

/** A fold button: one row of screen space hiding `count` rows. */
export interface GroupingFold {
	readonly top: number;
	readonly bottom: number;
	readonly count: number;
}

/** Everything the grouping law reads. */
export interface GroupingContext {
	readonly keyOf: GroupingKeyOf;
	readonly rowHeight: number;
	/** Real row intervals of every unit in the corridor, per column, in SCREEN coordinates. */
	readonly intervals: readonly RowInterval[];
	/** Fold buttons per column in SCREEN coordinates (hidden rows left uncovered). */
	readonly foldsOf: (column: string) => readonly GroupingFold[];
}

/** One block: the units that share a plateau, the plateau's natural band, and
 *  the wall it lives in (an index into `wallBounds`). `RIBBON.NoWall` marks a
 *  block whose units have no real row: it stands alone and owns no wall band. */
export interface GroupingBlock {
	readonly lanes: readonly GroupingLane[];
	readonly natural: RibbonNatural;
	readonly wall: number;
}

/** A wall's real vertical extent: the union of its row intervals. */
export interface WallBounds {
	readonly top: number;
	readonly bottom: number;
}

/**
 * ONE shared plateau for two naturals: height = the union of their REAL rows
 * (no headroom inside; the packer adds headroom outside). `center` is that
 * union midpoint, so the caption lands in the middle of the rows covered.
 */
export const unionNatural = (a: RibbonNatural, b: RibbonNatural): RibbonNatural => {
	const spans = [...a.spans, ...b.spans];
	const top = Math.min(a.top, b.top);
	const bottom = Math.max(a.bottom, b.bottom);
	const realTop = spans.length === 0 ? top : Math.min(...spans.map((span) => span.top));
	const realBottom = spans.length === 0 ? bottom : Math.max(...spans.map((span) => span.bottom));
	return {
		center: (realTop + realBottom) / 2,
		hug: Math.min(a.hug, b.hug),
		top,
		bottom,
		thickness: Math.max(realBottom - realTop, 0),
		spans,
	};
};

/** Rows left uncovered between `above` (a bottom) and `below` (a top). */
const uncoveredRows = (above: number, below: number, rowHeight: number): number =>
	Math.max(0, Math.round((below - above) / Math.max(rowHeight, 1)));

/** Rows the folds hide BEYOND the one row each button occupies, for folds
 *  lying wholly inside the gap `[above, below]`. */
const foldedRows = (folds: readonly GroupingFold[], above: number, below: number): number =>
	folds.reduce(
		(sum, fold) => (fold.top >= above && fold.bottom <= below ? sum + Math.max(0, Math.round(fold.count) - 1) : sum),
		0,
	);

/** The walls of one corridor: every unit's wall index, plus each wall's real
 *  vertical extent. Both come from ONE walk, so the indices and the bounds can
 *  never disagree. */
interface Walls {
	readonly wallOf: ReadonlyMap<number, number>;
	readonly bounds: readonly WallBounds[];
}

/** The wall of each unit: the wall of its FIRST real interval by `top`. A unit
 *  with no real interval (nothing measurable) gets no wall at all. */
const wallsOf = (ctx: GroupingContext): Walls => {
	const ordered = [...ctx.intervals].sort((a, b) => a.top - b.top || a.bottom - b.bottom || a.at - b.at);
	const folds = [...new Set(ctx.intervals.map((interval) => interval.column))].flatMap((column) => [
		...ctx.foldsOf(column),
	]);
	const wallOf = new Map<number, number>();
	const bounds: WallBounds[] = [];
	let wall = -1;
	let wallBottom = 0;
	for (const interval of ordered) {
		const breaks =
			wall < 0 ||
			uncoveredRows(wallBottom, interval.top, ctx.rowHeight) + foldedRows(folds, wallBottom, interval.top) >=
				RIBBON.WallGapRows;
		const current = bounds[wall];
		if (breaks || current === undefined) {
			wall += 1;
			wallBottom = interval.bottom;
			bounds.push({ top: interval.top, bottom: interval.bottom });
		} else {
			wallBottom = Math.max(wallBottom, interval.bottom);
			bounds[wall] = { top: Math.min(current.top, interval.top), bottom: Math.max(current.bottom, interval.bottom) };
		}
		// The FIRST interval of a unit by `top` decides its wall.
		if (!wallOf.has(interval.at)) wallOf.set(interval.at, wall);
	}
	return { wallOf, bounds };
};

/** Each wall's real vertical extent, by wall index (`wallBounds(ctx)[wall]`). */
export const wallBounds = (ctx: GroupingContext): readonly WallBounds[] => wallsOf(ctx).bounds;

interface DraftBlock {
	readonly lanes: GroupingLane[];
	natural: RibbonNatural;
	readonly wall: number;
	firstTop: number;
	firstAt: number;
}

/** Group one corridor's units into blocks: same wall, same key, one plateau. */
export const groupBlocks = (ordered: readonly GroupingLane[], ctx: GroupingContext): GroupingBlock[] => {
	if (ordered.length === 0) return [];
	const { wallOf } = wallsOf(ctx);
	const drafts: DraftBlock[] = [];
	const byVerdict = new Map<string, DraftBlock>();
	for (const lane of ordered) {
		const key = ctx.keyOf(lane.at);
		const wall = wallOf.get(lane.at);
		// Unlabeled units, and units with no real row, never share a plateau.
		const verdict = key === null || wall === undefined ? null : `${wall}\u0000${key}`;
		const existing = verdict === null ? undefined : byVerdict.get(verdict);
		if (existing !== undefined) {
			existing.lanes.push(lane);
			existing.natural = unionNatural(existing.natural, lane.natural);
			existing.firstTop = Math.min(existing.firstTop, lane.natural.top);
			existing.firstAt = Math.min(existing.firstAt, lane.at);
			continue;
		}
		const draft: DraftBlock = {
			lanes: [lane],
			natural: lane.natural,
			wall: wall ?? RIBBON.NoWall,
			firstTop: lane.natural.top,
			firstAt: lane.at,
		};
		drafts.push(draft);
		if (verdict !== null) byVerdict.set(verdict, draft);
	}
	return drafts
		.sort((a, b) => a.firstTop - b.firstTop || a.firstAt - b.firstAt)
		.map((draft) => ({ lanes: draft.lanes, natural: draft.natural, wall: draft.wall }));
};
