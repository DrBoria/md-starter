import type { Ribbon, MeasuredRibbon, RibbonNatural } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";
import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import type { FoldBox } from "@md-code/sections/default/data-display/CodeDiff/surface/types.js";
import { LABEL_THICKNESS } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure.js";
import { RIBBON } from "@md-code/sections/default/data-display/CodeDiff/constants.js";
import { groupBlocks, wallBounds } from "@md-code/sections/default/data-display/CodeDiff/ribbon/grouping.js";
import type { GroupingBlock, GroupingContext, GroupingKeyOf, RowInterval, WallBounds } from "@md-code/sections/default/data-display/CodeDiff/ribbon/grouping.js";

/**
 * ── ONE LANE, ONE SLOT (BOUNDED PACKING) ──────────────────────────────────
 *
 * A corridor is a vertical strip between two columns, and every lane crossing
 * it needs its own height. Two plateaus in the same slot overlap and their
 * captions land on one line, so a corridor's lanes are PACKED into slots:
 *   1. every lane states its NATURAL band: a centre (its ends' midpoint, or a
 *      gap lane's gap Y), its end span and a thickness (label 16, red 6, gap 4);
 *   2. the band `[lo, hi]` is an INVARIANT of the output: EVERY returned slot
 *      satisfies `lo <= slot.top` and `slot.bottom <= hi` BY CONSTRUCTION, not
 *      by iteration luck. Lanes are placed in hug/centre order from their
 *      natural centres, then contained: a whole-stack shift up when the tail
 *      spills past `hi`, else a contiguous from-`lo` fallback;
 *   3. a caption is a VIEW of a lane that needs a 14px glyph band: only the
 *      first `k` labeled lanes (highest in hug order) fit one. Every other lane
 *      degrades to a THIN unlabeled ribbon (FLOOR 3, gap may close, never below
 *      0) — the same unlabeled-ribbon mechanism as elsewhere. Only the thin
 *      lanes shrink; readable slots never do. Nothing is displaced off-board;
 *   4. `shift = slotCentre - naturalCentre` records a lane's factual
 *      displacement for consumers, while the GEOMETRY is driven by the
 *      ABSOLUTE slot centre: every unit of one block is measured with
 *      `plateau = slotCentre`, so the block is ONE flat band (never a fan);
 *   5. blocks of one wall divide that wall's vertical extent into equal bands
 *      in block order (top of the topmost unit first), so coinciding blocks
 *      never fight for one slot.
 */

/** A corridor slot: the vertical extent a lane's plateau claims (a Box without x). */
type Slot = Pick<Box, "top" | "bottom">;

/** The board's vertical row bounds: the top of the first visible row and the
 *  bottom of the last. The packing span is clamped to this band so a crowded
 *  corridor can never push a slot above the code or below it. */
export interface BoardBounds {
	readonly top: number;
	readonly bottom: number;
}

const GAP = RIBBON.PackGap;
const LABELED_FLOOR = RIBBON.LabeledFloor;
const FLOOR = RIBBON.Floor;
const MIN_THICKNESS = RIBBON.MinThickness;

interface Lane {
	readonly at: number;
	readonly natural: RibbonNatural;
}

export interface Positioned {
	readonly ribbon: Ribbon;
	readonly shape: MeasuredRibbon;
	/** The shift applied to this lane's plateau (`slotCentre - naturalCentre`). */
	readonly shift: number;
	/** The disjoint vertical band allocated to this lane inside its corridor. */
	readonly slot: Slot;
}

const slotOf = (natural: RibbonNatural): Slot => ({ top: natural.center - natural.thickness / 2, bottom: natural.center + natural.thickness / 2 });

const stackOf = (ts: readonly number[], gap: number): number => ts.reduce((sum, t) => sum + t, 0) + gap * Math.max(0, ts.length - 1);

/** Last-resort fit: shrink thicknesses so their sum EXACTLY fills the room left
 *  after `gap`, keeping a `MIN_THICKNESS` minimum when affordable, never < 0. */
const fitBand = (ts: readonly number[], band: number, gap: number): number[] => {
	const room = Math.max(0, band - gap * Math.max(0, ts.length - 1));
	const sum = ts.reduce((acc, t) => acc + t, 0);
	if (sum <= room) return [...ts];
	if (room <= 0) return ts.map(() => 0);
	const minimum = MIN_THICKNESS * ts.length;
	if (room >= minimum && sum > 0) {
		const extra = room - minimum;
		return ts.map((t) => MIN_THICKNESS + (extra * t) / sum);
	}
	const scale = room / sum;
	return ts.map((t) => t * scale);
};

/** Place the stack inside `[lo, hi]` by construction (precondition: it fits).
 *  Hugs the natural centres, then a uniform shift-up or a contiguous fallback. */
const place = (desired: readonly number[], ts: readonly number[], gap: number, lo: number, hi: number): number[] => {
	const n = ts.length;
	if (n === 0) return [];
	const tops: number[] = [];
	for (let i = 0; i < n; i += 1) {
		const prev = tops[i - 1];
		const prevT = ts[i - 1];
		const floor = prev !== undefined && prevT !== undefined ? prev + prevT + gap : lo;
		tops.push(Math.max(desired[i] ?? floor, floor));
	}
	const lastT = ts[n - 1];
	if (lastT === undefined) return tops;
	const overflow = (tops[n - 1] ?? 0) + lastT - hi;
	if (overflow <= 0) return tops;
	// A uniform shift preserves every gap; feasible because the stack fits the band.
	if ((tops[0] ?? lo) - overflow >= lo) return tops.map((top) => top - overflow);
	// Desired spread cannot fit: lay the (already fitted) stack contiguously from lo.
	const packed: number[] = [];
	for (let i = 0; i < n; i += 1) {
		const prev = packed[i - 1];
		const prevT = ts[i - 1];
		packed.push(prev !== undefined && prevT !== undefined ? prev + prevT + gap : lo);
	}
	return packed;
};

/** Pack one corridor's lanes into disjoint slots inside `[lo, hi]`.
 *
 *  A caption is a VIEW of a lane that needs a 14px glyph band. When the corridor
 *  cannot give every lane one, the packer degrades BY DATA (no per-tab branch):
 *  the first `k` LABELED lanes in hug order (the ones the reader meets first)
 *  keep a readable 14px slot; every other lane becomes a THIN unlabeled ribbon
 *  (FLOOR, gap may close). The caption budget is counted against BOTH possible
 *  futures of the gap, because the gap choice comes AFTER it: `kWithGap` fits
 *  the floors with a GAP between every pair, `kNoGap` fits them with the gap
 *  closed, and `k` takes the larger of the two — A GAP IS A LUXURY, A CAPTION
 *  IS NOT. Counting only the gapped budget would degrade a caption the band
 *  could still hold once the gap closes. When the stack overflows, ONE fit law
 *  shrinks every slot proportionally to its natural thickness — a captioned
 *  slot never below the readable floor, thin lanes absorb the rest (fitBand).
 *  The band itself NEVER grows. Every slot stays inside `[lo, hi]` by
 *  construction (place) — nothing leaves the board, nothing overlaps. */
const pack = (lanes: readonly Lane[], lo: number, hi: number): { tops: number[]; ts: number[]; caption: Set<number> } => {
	const band = Math.max(0, hi - lo);
	const n = lanes.length;
	if (n === 0) return { tops: [], ts: [], caption: new Set<number>() };
	// 1. WHICH lanes are labeled BY DATA (a label band, not a thin red lane).
	const labeled: number[] = [];
	for (let i = 0; i < n; i += 1) if ((lanes[i]?.natural.thickness ?? 0) >= LABELED_FLOOR) labeled.push(i);
	// 2. How many readable caption slots fit AFTER reserving the thin lanes'
	//    floors? k floors + (n−k) thin floors must fit the band — the budget is
	//    computed with the thin lanes included, never ignored. It is counted
	//    against BOTH gap futures, because step 5 may close the gap afterwards:
	//    a gap is a luxury, a caption is not, so the LARGER budget wins.
	const thinCount = n - labeled.length;
	const thinFloors = thinCount * FLOOR;
	const kWithGap = Math.floor((band + GAP - thinFloors) / (LABELED_FLOOR + GAP));
	const kNoGap = Math.floor((band - thinFloors) / LABELED_FLOOR);
	const k = Math.min(labeled.length, Math.max(0, kWithGap, kNoGap));
	// 3. The first k labeled lanes in hug order keep a caption; every other
	//    lane (labeled overflow included) degrades to a THIN unlabeled ribbon.
	//    Deterministic, data-driven, the same rule every tab.
	const caption = new Set<number>(labeled.slice(0, k));
	// 4. Target thickness: a captioned bundle keeps its FULL span height (one
	//    wide block, 3 returns → 3 rows); every other lane is thin.
	const ts: number[] = lanes.map((lane, i) => (caption.has(i) ? Math.max(LABELED_FLOOR, lane.natural.thickness) : FLOOR));
	// 5. Keep the GAP while the whole stack fits; otherwise close it.
	const gap = stackOf(ts, GAP) <= band ? GAP : 0;
	// 6. ONE FIT LAW: the whole stack must fit the band. Captioned slots shrink
	//    proportionally to their span ABOVE the readable floor (k was chosen so
	//    k floors + thin floors + gaps fit); thin lanes absorb whatever is left
	//    and may close to 0. The band itself NEVER grows.
	if (stackOf(ts, gap) > band) {
		const capIdx = [...caption];
		const thinIdx: number[] = [];
		for (let i = 0; i < n; i += 1) if (!caption.has(i)) thinIdx.push(i);
		const gapTotal = gap * Math.max(0, n - 1);
		const capBase = capIdx.length * LABELED_FLOOR;
		const room = Math.max(0, band - gapTotal - capBase);
		const weights = capIdx.map((i) => Math.max(0, (ts[i] ?? 0) - LABELED_FLOOR));
		const wsum = weights.reduce((sum, w) => sum + w, 0);
		capIdx.forEach((i, j) => {
			ts[i] = LABELED_FLOOR + (wsum > 0 ? (room * (weights[j] ?? 0)) / wsum : 0);
		});
		if (stackOf(ts, gap) > band) {
			const thinRoom = Math.max(0, band - gapTotal - capIdx.reduce((sum, i) => sum + (ts[i] ?? 0), 0));
			const fitted = fitBand(thinIdx.map((i) => ts[i] ?? FLOOR), thinRoom, 0);
			thinIdx.forEach((i, j) => {
				ts[i] = fitted[j] ?? 0;
			});
		}
	}
	// 7. Place inside `[lo, hi]` by construction (not by iteration luck).
	const desired = lanes.map((lane, i) => lane.natural.center - (ts[i] ?? 0) / 2);
	const tops = place(desired, ts, gap, lo, hi);
	return { tops, ts, caption };
};

interface AllocContext {
	readonly measured: readonly { ribbon: Ribbon; shape: MeasuredRibbon }[];
	readonly measure: (ribbon: Ribbon, shift: number, thickness: number, plateau?: number) => MeasuredRibbon | null;
	readonly rowHeight: number;
	readonly bounds: BoardBounds | undefined;
	/** Fold buttons per column in screen coordinates — hidden rows stay uncovered. */
	readonly foldsOf: (column: string) => readonly FoldBox[];
	/** The FULL grouping key of a lane (label + tone), null = unlabeled. */
	readonly keyOf: GroupingKeyOf;
	readonly out: Positioned[];
}

/** The real row intervals of every lane of one corridor, in screen coordinates. */
const intervalsOf = (lanes: readonly Lane[]): RowInterval[] => {
	const intervals: RowInterval[] = [];
	for (const lane of lanes) for (const span of lane.natural.spans) intervals.push({ top: span.top, bottom: span.bottom, column: span.column, at: lane.at });
	return intervals;
};

/** THE WALL LAW: the blocks of one wall divide that wall's vertical extent into
 *  `n` equal bands, in block order (the order `groupBlocks` hands over: by the
 *  top of the topmost unit). Coinciding blocks therefore never fight for one
 *  slot — they march down the wall instead. A block with no wall (no real row)
 *  keeps its own natural centre. */
const wallIdeals = (bundles: readonly GroupingBlock[], walls: readonly WallBounds[]): RibbonNatural[] => {
	const members = new Map<number, number[]>();
	bundles.forEach((bundle, at) => members.set(bundle.wall, [...(members.get(bundle.wall) ?? []), at]));
	const ideal = bundles.map((bundle) => bundle.natural);
	for (const [wall, indices] of members) {
		const bounds = walls[wall];
		if (bounds === undefined) continue;
		const band = (bounds.bottom - bounds.top) / indices.length;
		indices.forEach((at, order) => {
			const bundle = bundles[at];
			if (bundle !== undefined) ideal[at] = { ...bundle.natural, center: bounds.top + (order + 0.5) * band };
		});
	}
	return ideal;
};

/** Pack one corridor and re-measure each lane at its allocated slot. */
const allocate = (lanes: readonly Lane[], ctx: AllocContext): void => {
	if (lanes.length === 0) return;
	// Order by the block a lane hugs (a gap lane hugs its block so it packs next
	// to that block's lane); ties fall back to its own centre and span.
	const sorted = [...lanes].sort((a, b) => a.natural.hug - b.natural.hug || a.natural.center - b.natural.center || a.natural.top - b.natural.top || a.natural.bottom - b.natural.bottom);
	// GROUPING runs BEFORE packing: walls and keys decide the blocks (one plateau,
	// one caption each); the blocks come back in painting order.
	const grouping: GroupingContext = { keyOf: ctx.keyOf, rowHeight: ctx.rowHeight, intervals: intervalsOf(sorted), foldsOf: ctx.foldsOf };
	const bundles: GroupingBlock[] = groupBlocks(sorted, grouping);
	// Blocks of one wall share the wall's vertical extent evenly, top-down.
	const ideal = wallIdeals(bundles, wallBounds(grouping));

	const spanTop = Math.min(...bundles.map((bundle) => bundle.natural.top));
	const spanBottom = Math.max(...bundles.map((bundle) => bundle.natural.bottom));
	// THE BAND IS THE REAL ROWS — IT NEVER GROWS. Headroom is one row height
	// (never less than a label band) added AROUND the natural span, then CLAMPED
	// to the board's row bounds. When the block stack cannot fit, `pack` shrinks
	// slots proportionally (readable floors kept) — the ONE fit law. Nothing
	// paints above the first row or below the last, so the painted extent never
	// exceeds the code's own content and a synced scroll can never detach the
	// ribbons from their rows.
	const base = Math.max(ctx.rowHeight, LABEL_THICKNESS);
	let lo = spanTop - base;
	let hi = spanBottom + base;
	if (ctx.bounds !== undefined) {
		lo = Math.max(lo, ctx.bounds.top);
		hi = Math.min(hi, ctx.bounds.bottom);
	}
	// Pack the BUNDLES (one slot each), then hand that slot to every lane of the
	// bundle. A shared plateau is drawn by each lane's own path, but they all sit
	// on ONE slot; only a bundle the packer gave a caption slot paints one, and
	// only its first member carries the text.
	const pseudo: Lane[] = bundles.map((bundle, at) => ({ at, natural: ideal[at] ?? bundle.natural }));
	const { tops, ts, caption } = pack(pseudo, Math.min(lo, hi), Math.max(lo, hi));
	bundles.forEach((bundle, i) => {
		const thickness = ts[i] ?? bundle.natural.thickness;
		const top = tops[i] ?? bundle.natural.center - thickness / 2;
		const slot: Slot = { top, bottom: top + thickness };
		const slotCentre = top + thickness / 2;
		bundle.lanes.forEach((lane, member) => {
			const entry = ctx.measured[lane.at];
			if (entry === undefined) return;
			const shift = slotCentre - lane.natural.center;
			// ONE FLAT PLATEAU: every member is measured at the ABSOLUTE slot centre,
			// so all of them share one `nodeY` and one `half` — a single band, never a
			// fan. `shift` stays the lane's factual displacement for consumers.
			const unchanged = thickness === lane.natural.thickness && slotCentre === lane.natural.center;
			const settled = unchanged ? entry.shape : (ctx.measure(entry.ribbon, 0, thickness, slotCentre) ?? entry.shape);
			// ONE CAPTION PER CAPTIONED BLOCK: the packer's caption set decides
			// readability; a degraded (thin) block paints no text at all.
			const keep = caption.has(i) && member === 0;
			const shape = keep || settled.caption === null ? settled : { ...settled, caption: null };
			ctx.out[lane.at] = { ribbon: entry.ribbon, shape, shift, slot };
		});
	});
};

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
	const out: Positioned[] = measured.map((entry) => ({ ribbon: entry.ribbon, shape: entry.shape, shift: 0, slot: slotOf(entry.shape.natural) }));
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
