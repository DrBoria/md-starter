import type { RibbonNatural, RibbonSpan } from "./types.js";
import { RIBBON } from "@md-code/sections/default/data-display/CodeDiff/constants.js";

/**
 * ── LANE GROUPING (ALGORITHM A) ────────────────────────────────────────────
 *
 * Pure decision of WHICH cramped lanes share one block (one plateau, one
 * caption). Runs BEFORE the slot packer (position.ts) and only reorders /
 * merges lane SLOTS — it never moves a lane's ends, chain id or anchors.
 *
 *   "runs"  — Algorithm A (default). WINDOW the corridor into N-row bands;
 *             REORDER each window by grouping key; MERGE consecutive same-key
 *             lanes into one block (regardless of source-row alternation); CAP a
 *             window whose stack overflows its band by splitting too-tall blocks
 *             into ≤`CROWDED_CAP_ROWS`-row sub-blocks. Reordering is the point:
 *             real data alternates key per row (name, type, name, …), so no
 *             same-key lane is row-adjacent to its twin before the reorder.
 *   "off"   — the historical adjacent-only bundling, kept for regression.
 *
 * WINDOW FORMULA (deterministic):
 *   N = max(MIN_WINDOW_ROWS, ceil(totalRows / ceil(laneCount / LANES_PER_WINDOW)))
 * `totalRows` = the lanes' real-row extent. LANES_PER_WINDOW = 12 (not 6): a
 * smaller window makes a 20-name + 10-type run yield more than six captions.
 *
 * GROUPING KEY = the FULL caption text (INCLUDING any percent suffix) + tone, so
 * `"label · 50%"`, `"label · 80%"` and the bare `"label"` are THREE keys and
 * NEVER merge. Only IDENTICAL keys may share a block.
 */

/** Which grouping strategy the board uses. */
export type GroupingMode = "runs" | "off";/** One lane handed to the grouping step: its index and its natural facts. */
export interface GroupingLane { readonly at: number; readonly natural: RibbonNatural; }
/** A vertical band (the visible row band) the corridor packs inside. */
export interface GroupingBounds { readonly top: number; readonly bottom: number; }
/** The full grouping key of a lane (`null` = unlabeled, never groups). */
export type GroupingKeyOf = (at: number) => string | null;
/** Everything the grouping step reads. */
export interface GroupingContext { readonly keyOf: GroupingKeyOf; readonly rowHeight: number; readonly bounds?: GroupingBounds | undefined; }
/** One block: the lanes that share a plateau, and the plateau's natural band. */
export interface GroupingBlock { readonly lanes: readonly GroupingLane[]; readonly natural: RibbonNatural; }

/** When the corridor is crowded, one block may not exceed this many rows.
 *  A longer same-key run splits into sub-blocks of at most this height so a
 *  caption is not swallowed into one giant plateau. */
export const CROWDED_CAP_ROWS = 3;
/** A natural's REAL rows per column. A synthetic gap tip is not a row, so it
 *  never widens a plateau or fakes adjacency. */
const spansByColumn = (natural: RibbonNatural): Map<string, RibbonSpan> => {
	const map = new Map<string, RibbonSpan>();
	for (const span of natural.spans) map.set(span.column, span);
	return map;
};

/**
 * ONE shared plateau for two naturals: height = the union of their REAL rows
 * (no headroom inside; the packer adds headroom outside). `center` is that union
 * midpoint, so the caption lands in the middle of the rows covered.
 */
export const unionNatural = (a: RibbonNatural, b: RibbonNatural): RibbonNatural => {
	const spans = [...a.spans, ...b.spans];
	const top = Math.min(a.top, b.top);
	const bottom = Math.max(a.bottom, b.bottom);
	const realTop = spans.length === 0 ? top : Math.min(...spans.map((span) => span.top));
	const realBottom = spans.length === 0 ? bottom : Math.max(...spans.map((span) => span.bottom));
	return { center: (realTop + realBottom) / 2, hug: Math.min(a.hug, b.hug), top, bottom, thickness: Math.max(realBottom - realTop, 0), spans };
};

/**
 * Whether two lanes may share one plateau: their REAL rows must be adjacent on
 * EVERY shared column and cover the SAME columns. Never bridges a gap row.
 */
export const plateauAdjacent = (previous: RibbonNatural, next: RibbonNatural, rowHeight: number): boolean => {
	const previousSpans = spansByColumn(previous);
	const nextSpans = spansByColumn(next);
	if (previousSpans.size === 0 || previousSpans.size !== nextSpans.size) return false;
	for (const [column, span] of previousSpans) {
		const other = nextSpans.get(column);
		if (other === undefined) return false;
		const gap = Math.max(span.top, other.top) - Math.min(span.bottom, other.bottom);
		if (gap >= rowHeight) return false;
	}
	return true;
};

/** OFF — historical adjacent-only bundling. `ordered` must be hug/centre sorted;
 *  adjacent same-key lanes merge, everything else is its own block. */
export const groupAdjacent = (ordered: readonly GroupingLane[], ctx: GroupingContext): GroupingBlock[] => {
	const blocks: { lanes: GroupingLane[]; natural: RibbonNatural }[] = [];
	for (const lane of ordered) {
		const last = blocks[blocks.length - 1];
		const tail = last?.lanes[last.lanes.length - 1];
		const own = ctx.keyOf(lane.at);
		if (last !== undefined && tail !== undefined && own !== null && ctx.keyOf(last.lanes[0]!.at) === own && plateauAdjacent(tail.natural, lane.natural, ctx.rowHeight)) {
			last.lanes.push(lane);
			last.natural = unionNatural(last.natural, lane.natural);
			continue;
		}
		blocks.push({ lanes: [lane], natural: lane.natural });
	}
	return blocks;
};

/** Lanes per window (reorder+merge scope) and the floor on a window's rows. */
const LANES_PER_WINDOW = 12;
const MIN_WINDOW_ROWS = 3;

/** A natural's REAL row extent (gap tips excluded) — what a plateau covers and
 *  what the crowded cap reads. */
const realTopOf = (n: RibbonNatural): number => (n.spans.length === 0 ? n.top : Math.min(...n.spans.map((s) => s.top)));
const realBottomOf = (n: RibbonNatural): number => (n.spans.length === 0 ? n.bottom : Math.max(...n.spans.map((s) => s.bottom)));

/** Split ONE same-key run into sub-blocks whose real-row extent stays within
 *  `maxExtent` px. A run that already fits comes back as a single block. */
const splitBlock = (block: GroupingBlock, maxExtent: number): GroupingBlock[] => {
	const out: GroupingBlock[] = [];
	let lanes: GroupingLane[] = [];
	let natural: RibbonNatural | null = null;
	for (const lane of block.lanes) {
		const merged: RibbonNatural = natural === null ? lane.natural : unionNatural(natural, lane.natural);
		if (natural !== null && realBottomOf(merged) - realTopOf(merged) > maxExtent + 1e-9) {
			out.push({ lanes, natural });
			lanes = [];
		}
		lanes.push(lane);
		natural = lanes.length === 1 ? lane.natural : merged;
	}
	if (natural !== null) out.push({ lanes, natural });
	return out;
};

/**
 * RUNS — ALGORITHM A. WINDOW → REORDER by key → MERGE consecutive same-key lanes
 * (no adjacency requirement) → CAP a window whose block stack overflows its
 * pixel band by splitting too-tall blocks into ≤`CROWDED_CAP_ROWS`-row sub-blocks.
 * Ends, chain ids and anchors are untouched; only the plateau slot is decided.
 */
export const groupRuns = (ordered: readonly GroupingLane[], ctx: GroupingContext): GroupingBlock[] => {
	if (ordered.length === 0) return [];
	const { rowHeight, bounds } = ctx;
	const H = Math.max(1, rowHeight);
	const top = Math.min(...ordered.map((lane) => lane.natural.top));
	const bottom = Math.max(...ordered.map((lane) => lane.natural.bottom));
	const totalRows = Math.max(1, Math.ceil((bottom - top) / H));
	// 1. WINDOW: N = max(MIN_WINDOW_ROWS, ceil(totalRows / ceil(laneCount / LANES_PER_WINDOW))).
	const windowsCount = Math.max(1, Math.ceil(ordered.length / LANES_PER_WINDOW));
	const rowsPerWindow = Math.max(MIN_WINDOW_ROWS, Math.ceil(totalRows / windowsCount));
	const windowSpanPx = rowsPerWindow * H;
	// The corridor's pixel band: BOARD bounds when known (ONE visible band shared
	// by every window), else the window's own row extent.
	const band = bounds === undefined ? windowSpanPx : Math.max(0, bounds.bottom - bounds.top);
	// Bin each lane by the window its real row starts in.
	const windows = new Map<number, GroupingLane[]>();
	for (const lane of ordered) {
		const index = Math.floor(Math.max(0, lane.natural.top - top) / windowSpanPx);
		const list = windows.get(index) ?? [];
		list.push(lane);
		windows.set(index, list);
	}
	const blocks: GroupingBlock[] = [];
	for (const index of [...windows.keys()].sort((a, b) => a - b)) {
		// 2. REORDER by grouping key (null keys last), stable on centre.
		const window = [...(windows.get(index) ?? [])].sort((a, b) => {
			const ka = ctx.keyOf(a.at) ?? "\uffff";
			const kb = ctx.keyOf(b.at) ?? "\uffff";
			return ka === kb ? a.natural.center - b.natural.center : ka < kb ? -1 : 1;
		});
		// 3. MERGE consecutive same-key lanes — no row-adjacency requirement.
		const windowBlocks: GroupingBlock[] = [];
		let lanes: GroupingLane[] = [];
		let natural: RibbonNatural | null = null;
		let key: string | null = null;
		for (const lane of window) {
			const k = ctx.keyOf(lane.at);
			if (natural !== null && key !== null && k !== null && k === key) {
				lanes.push(lane);
				natural = unionNatural(natural, lane.natural);
			} else {
				if (natural !== null) windowBlocks.push({ lanes, natural });
				lanes = [lane];
				natural = lane.natural;
				key = k;
			}
		}
		if (natural !== null) windowBlocks.push({ lanes, natural });
		// 4. CAP when the window's block stack cannot fit its pixel band.
		const stack = windowBlocks.reduce((sum, block) => sum + Math.max(realBottomOf(block.natural) - realTopOf(block.natural), RIBBON.LabeledFloor), 0) + RIBBON.PackGap * Math.max(0, windowBlocks.length - 1);
		if (stack <= band + 1e-9) {
			blocks.push(...windowBlocks);
			continue;
		}
		const maxExtent = CROWDED_CAP_ROWS * H;
		for (const block of windowBlocks) {
			if (realBottomOf(block.natural) - realTopOf(block.natural) > maxExtent + 1e-9) blocks.push(...splitBlock(block, maxExtent));
			else blocks.push(block);
		}
	}
	return blocks;
};

