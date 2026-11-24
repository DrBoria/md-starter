import type { Ribbon, MeasuredRibbon, RibbonNatural } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";
import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import { LABEL_THICKNESS } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure.js";
import { RIBBON } from "@md-code/sections/default/data-display/CodeDiff/constants.js";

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
 *   4. `shift = slotCentre - naturalCentre` moves only the flat middle: both
 *      ends stay on their boxes and a gap end's tip stays at its gap Y.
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

const floorOf = (t: number): number => (t >= LABELED_FLOOR ? LABELED_FLOOR : FLOOR);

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
 *  (FLOOR, gap may close). `k = floor((band + GAP) / (LABELED_FLOOR + GAP))` is
 *  exactly how many labeled slots fit with a GAP between them. The pinned slots
 *  never shrink; only the thin lanes absorb any overflow (fitBand). Every slot
 *  stays inside `[lo, hi]` by construction (place) — nothing leaves the board,
 *  nothing overlaps. */
const pack = (lanes: readonly Lane[], lo: number, hi: number): { tops: number[]; ts: number[] } => {
	const band = Math.max(0, hi - lo);
	const n = lanes.length;
	if (n === 0) return { tops: [], ts: [] };
	// 1. How many readable caption slots fit in the band?
	const k = Math.min(n, Math.max(0, Math.floor((band + GAP) / (LABELED_FLOOR + GAP))));
	// 2. WHICH lanes keep their caption: labeled lanes (natural thickness is a
	//    label band) highest in hug order. Deterministic, data-driven, same rule
	//    every tab — an unlabeled lane never claims a caption slot.
	const caption = new Set<number>();
	for (let i = 0; i < n && caption.size < k; i += 1) {
		if ((lanes[i]?.natural.thickness ?? 0) >= LABELED_FLOOR) caption.add(i);
	}
	// 3. Target thickness: a bundle keeps its FULL span height (one wide block,
	//    3 returns → 3 rows); a single labeled lane keeps a readable 14px slot;
	//    an unlabeled lane is thin.
	const ts: number[] = lanes.map((lane, i) => (caption.has(i) ? Math.max(LABELED_FLOOR, lane.natural.thickness) : FLOOR));
	// 4. Keep the GAP while the whole stack fits; otherwise close it.
	const gap = stackOf(ts, GAP) <= band ? GAP : 0;
	// 5. If the thin lanes still overflow the room left after the pinned
	//    captions, shrink ONLY the thin lanes (readable slots never shrink).
	if (stackOf(ts, gap) > band) {
		const thin: number[] = [];
		for (let i = 0; i < n; i += 1) if (!caption.has(i)) thin.push(i);
		const reserve = ts.reduce((sum, t, i) => (caption.has(i) ? sum + t : sum), 0) + gap * Math.max(0, n - 1);
		const room = Math.max(0, band - reserve);
		const fitted = fitBand(thin.map((i) => ts[i] ?? FLOOR), room, 0);
		thin.forEach((i, j) => {
			ts[i] = fitted[j] ?? 0;
		});
	}
	// 6. Place inside `[lo, hi]` by construction (not by iteration luck).
	const desired = lanes.map((lane, i) => lane.natural.center - (ts[i] ?? 0) / 2);
	const tops = place(desired, ts, gap, lo, hi);
	return { tops, ts };
};

interface AllocContext {
	readonly measured: readonly { ribbon: Ribbon; shape: MeasuredRibbon }[];
	readonly measure: (ribbon: Ribbon, shift: number, thickness: number) => MeasuredRibbon | null;
	readonly rowHeight: number;
	readonly bounds?: BoardBounds;
	readonly out: Positioned[];
}

/**
 * ── ONE PLATEAU PER BLOCK ──────────────────────────────────────────────────
 *
 * Adjacent lanes that share the SAME caption (label) and tone must not print
 * two plateaus (and two captions) on top of each other: they are ONE block. They
 * keep their own chains (ids, ends, connectors — the pairing law is untouched),
 * but they SHARE one plateau — one slot, one caption — because their rows are
 * adjacent and their caption is the same. Different captions never merge.
 */
interface LaneBundle {
	readonly lanes: readonly Lane[];
	readonly natural: RibbonNatural;
}

const unionNatural = (a: RibbonNatural, b: RibbonNatural): RibbonNatural => {
	const top = Math.min(a.top, b.top);
	const bottom = Math.max(a.bottom, b.bottom);
	// A shared plateau is as TALL as the rows it spans (3 returns → 3 rows),
	// never thinner than one label band. This is the "one wide block" law.
	return { center: (top + bottom) / 2, hug: Math.min(a.hug, b.hug), top, bottom, thickness: Math.max(bottom - top, LABEL_THICKNESS) };
};

/** Whether two vertically sorted lanes are adjacent enough to share a plateau. */
const plateauAdjacent = (previous: RibbonNatural, next: RibbonNatural, rowHeight: number): boolean => next.top - previous.bottom <= rowHeight;

/** Fold adjacent same-caption same-tone lanes into shared-plateau bundles. A
 *  lane with no caption never groups (an unlabeled lane is its own thin lane). */
const bundleLanes = (sorted: readonly Lane[], ctx: AllocContext): LaneBundle[] => {
	const bundles: { lanes: Lane[]; natural: RibbonNatural }[] = [];
	const captionOf = (lane: Lane): { label: string | null; tone: string } => ({
		label: ctx.measured[lane.at]?.ribbon.label ?? null,
		tone: ctx.measured[lane.at]?.shape.tone ?? "duplicate",
	});
	for (const lane of sorted) {
		const last = bundles[bundles.length - 1];
		const own = captionOf(lane);
		if (last !== undefined && own.label !== null) {
			const first = captionOf(last.lanes[0]!);
			const tail = last.lanes[last.lanes.length - 1]!;
			if (first.label === own.label && first.tone === own.tone && plateauAdjacent(tail.natural, lane.natural, ctx.rowHeight)) {
				last.lanes.push(lane);
				last.natural = unionNatural(last.natural, lane.natural);
				continue;
			}
		}
		bundles.push({ lanes: [lane], natural: lane.natural });
	}
	return bundles;
};

/** Pack one corridor and re-measure each lane at its allocated slot. */
const allocate = (lanes: readonly Lane[], ctx: AllocContext): void => {
	if (lanes.length === 0) return;
	// Order by the block a lane hugs (a gap lane hugs its block so it packs next
	// to that block's lane); ties fall back to its own centre and span.
	const sorted = [...lanes].sort((a, b) => a.natural.hug - b.natural.hug || a.natural.center - b.natural.center || a.natural.top - b.natural.top || a.natural.bottom - b.natural.bottom);
	const bundles = bundleLanes(sorted, ctx);
	const spanTop = Math.min(...bundles.map((bundle) => bundle.natural.top));
	const spanBottom = Math.max(...bundles.map((bundle) => bundle.natural.bottom));
	// Base headroom is one row height, but never less than a label band (a
	// caption glyph must fit its slot). When the lanes' FLOORS genuinely need
	// more vertical room than span + 2*headroom, expand symmetrically: lanes are
	// never displaced off-board and never overlap.
	const base = Math.max(ctx.rowHeight, LABEL_THICKNESS);
	const floors = bundles.map((bundle) => Math.max(floorOf(bundle.natural.thickness), bundle.natural.thickness));
	const needed = stackOf(floors, GAP);
	const headroom = Math.max(base, (needed - (spanBottom - spanTop)) / 2);
	// The packing band starts as the natural row span + headroom. A RED (labeled)
	// lane is ALWAYS captioned: when the band cannot hold every labeled slot the
	// band GROWS to contain the required stack — captions are never dropped.
	//
	// GROWTH IS DOWNWARD ONLY. With board bounds `lo` is pinned to the first
	// visible row: nothing ever paints ABOVE the first row. When the labeled
	// stack cannot fit the visible rows, `hi` grows BELOW the last row instead.
	// The board consumes this painted extent and grows its frame/corridor to it
	// (see the scene), so a caption below the last row is INSIDE the extended
	// board — never outside the frame. Without bounds (free-floating scene) the
	// natural band stays symmetric. This is the ONE mechanism; nothing degrades.
	const expandTop = spanTop - headroom;
	const expandBottom = spanBottom + headroom;
	let lo: number;
	let hi: number;
	if (ctx.bounds === undefined) {
		lo = expandTop;
		hi = expandBottom;
		const shortfall = needed - (hi - lo);
		if (shortfall > 0) {
			lo -= shortfall / 2;
			hi += shortfall / 2;
		}
	} else {
		// `lo` never rises above the first visible row.
		lo = Math.max(expandTop, ctx.bounds.top);
		hi = Math.min(expandBottom, ctx.bounds.bottom);
		const shortfall = needed - (hi - lo);
		if (shortfall > 0) {
			const centre = (spanTop + spanBottom) / 2;
			const centredLo = Math.max(ctx.bounds.top, centre - needed / 2);
			if (centredLo + needed <= ctx.bounds.bottom) {
				// The visible rows CAN hold the stack: centre it inside them.
				lo = centredLo;
				hi = centredLo + needed;
			} else {
				// The visible rows are too short: grow DOWNWARD only, never above.
				lo = ctx.bounds.top;
				hi = lo + needed;
			}
		}
	}
	// Pack the BUNDLES (one slot each), then hand that slot to every lane of the
	// bundle. A shared plateau is drawn by each lane's own path, but they all sit
	// on ONE slot and only the first member carries the caption.
	const pseudo: Lane[] = bundles.map((bundle, at) => ({ at, natural: bundle.natural }));
	const { tops, ts } = pack(pseudo, Math.min(lo, hi), Math.max(lo, hi));
	bundles.forEach((bundle, i) => {
		const thickness = ts[i] ?? bundle.natural.thickness;
		const top = tops[i] ?? bundle.natural.center - thickness / 2;
		const slot: Slot = { top, bottom: top + thickness };
		const slotCentre = top + thickness / 2;
		bundle.lanes.forEach((lane, member) => {
			const shift = slotCentre - lane.natural.center;
			const entry = ctx.measured[lane.at];
			if (entry === undefined) return;
			const settled = shift === 0 && thickness === lane.natural.thickness ? entry.shape : (ctx.measure(entry.ribbon, shift, thickness) ?? entry.shape);
			// ONE CAPTION PER BLOCK: only the first lane of a shared plateau paints it.
			const shape = member === 0 || settled.caption === null ? settled : { ...settled, caption: null };
			ctx.out[lane.at] = { ribbon: entry.ribbon, shape, shift, slot };
		});
	});
};

/**
 * Allocate one corridor slot per lane. `measure(ribbon, shift, thickness)`
 * re-measures a lane at its packed band; ends never move. Lanes keep their
 * input identity (and index).
 */
export const positionRibbons = (
	measured: readonly { ribbon: Ribbon; shape: MeasuredRibbon }[],
	measure: (ribbon: Ribbon, shift: number, thickness: number) => MeasuredRibbon | null,
	rowHeight: number,
	bounds?: BoardBounds,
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
	const ctx: AllocContext = { measured, measure, rowHeight, ...(bounds === undefined ? {} : { bounds }), out };
	for (const lanes of corridors.values()) allocate(lanes, ctx);
	return out;
};
