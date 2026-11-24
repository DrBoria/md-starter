import type { Ribbon, MeasuredRibbon, RibbonNatural } from "@md/sections/default/data-display/CodeDiff/ribbon/types.js";
import type { Box } from "@md/sections/default/data-display/CodeDiff/rows/types.js";
import { LABEL_THICKNESS } from "@md/sections/default/data-display/CodeDiff/ribbon/measure.js";
import { RIBBON } from "@md/sections/default/data-display/CodeDiff/constants.js";

/**
 * ── ONE LANE, ONE SLOT (BOUNDED PACKING) ──────────────────────────────────
 *
 * A corridor is a vertical strip between two columns, and every lane crossing
 * it needs its own height. Two plateaus in the same slot overlap and their
 * captions land on one line, so a corridor's lanes are PACKED into slots:
 *
 *   1. every lane states its NATURAL band: a centre (its ends' midpoint, or a
 *      gap lane's gap Y), its end span and a thickness (label 16, red 6, gap 4);
 *   2. inside one corridor lanes are packed by their hug/centre order: a
 *      forward pass pushes a slot down to clear its predecessor, a backward
 *      pass pulls the stack back up inside `[spanTop, spanBottom]` grown by a
 *      `max(rowHeight, LABEL_THICKNESS)` headroom (the label band must fit);
 *   3. when the lanes' total thickness cannot fit that bounded span they SHRINK
 *      proportionally (never below 14px for a label, 3px for anything else) —
 *      they are never displaced off the board;
 *   4. `shift = slotCentre - naturalCentre` moves only the flat middle: both
 *      ends stay on their boxes and a gap end's tip stays at its gap Y.
 *
 * The result: a unique member's arc enters the empty line between rows on the
 * opposite side, never a staircase into empty space below the code.
 */

/** A corridor slot: the vertical extent a lane's plateau claims (a Box without x). */
type Slot = Pick<Box, "top" | "bottom">;

const GAP = RIBBON.PackGap;
const LABELED_FLOOR = RIBBON.LabeledFloor;
const FLOOR = RIBBON.Floor;
const MAX_ITERATIONS = RIBBON.MaxPackIterations;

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

const totalOf = (ts: readonly number[]): number => ts.reduce((sum, t) => sum + t, 0) + GAP * Math.max(0, ts.length - 1);

const floorOf = (t: number): number => (t >= LABELED_FLOOR ? LABELED_FLOOR : FLOOR);

/** Shrink every thickness proportionally when the corridor cannot fit them all
 *  (never below a floor: a 10px caption glyph needs a 14px band, any lane 3px). */
const shrink = (ts: readonly number[], available: number): number[] => {
	if (ts.length === 0 || totalOf(ts) <= available) return [...ts];
	const room = Math.max(0, available - GAP * (ts.length - 1));
	const sum = ts.reduce((acc, t) => acc + t, 0);
	const scale = sum > 0 ? room / sum : 1;
	return ts.map((t) => Math.max(floorOf(t), Math.min(t, t * scale)));
};

/** Push desired tops down until no slot overlaps its predecessor. */
const forward = (tops: readonly number[], ts: readonly number[]): number[] => {
	const out: number[] = [];
	for (let i = 0; i < tops.length; i += 1) {
		const prev = out[i - 1];
		const prevT = ts[i - 1];
		const floor = prev !== undefined && prevT !== undefined ? prev + prevT + GAP : -Infinity;
		out.push(Math.max(tops[i] ?? 0, floor));
	}
	return out;
};

/** Contain the stack inside `[lo, hi]`: clamp the bottom, then the top. */
const settle = (tops: readonly number[], ts: readonly number[], lo: number, hi: number): number[] => {
	const out = forward(tops, ts);
	const last = out.length - 1;
	const lastT = ts[last];
	if (last >= 0 && lastT !== undefined && (out[last] ?? 0) + lastT > hi) {
		out[last] = hi - lastT;
		for (let i = last - 1; i >= 0; i -= 1) out[i] = Math.min(out[i] ?? 0, (out[i + 1] ?? 0) - GAP - (ts[i] ?? 0));
	}
	if ((out[0] ?? 0) < lo) {
		out[0] = lo;
		for (let i = 1; i < out.length; i += 1) out[i] = Math.max(out[i] ?? 0, (out[i - 1] ?? 0) + GAP + (ts[i - 1] ?? 0));
	}
	return out;
};

/** Pack one corridor's lanes into disjoint slots inside `[lo, hi]`. */
const pack = (lanes: readonly Lane[], lo: number, hi: number): { tops: number[]; ts: number[] } => {
	const ts = shrink(lanes.map((lane) => lane.natural.thickness), hi - lo);
	let tops = lanes.map((lane, i) => lane.natural.center - (ts[i] ?? 0) / 2);
	for (let iter = 0; iter < MAX_ITERATIONS; iter += 1) {
		const next = settle(tops, ts, lo, hi);
		const stable = next.every((v, i) => v === tops[i]);
		tops = next;
		if (stable) break;
	}
	return { tops, ts };
};

interface AllocContext {
	readonly measured: readonly { ribbon: Ribbon; shape: MeasuredRibbon }[];
	readonly measure: (ribbon: Ribbon, shift: number, thickness: number) => MeasuredRibbon | null;
	readonly rowHeight: number;
	readonly out: Positioned[];
}

/** Pack one corridor and re-measure each lane at its allocated slot. */
const allocate = (lanes: readonly Lane[], ctx: AllocContext): void => {
	if (lanes.length === 0) return;
	// Order by the block a lane hugs (a gap lane hugs its block so it packs next
	// to that block's lane); ties fall back to its own centre and span.
	const sorted = [...lanes].sort((a, b) => a.natural.hug - b.natural.hug || a.natural.center - b.natural.center || a.natural.top - b.natural.top || a.natural.bottom - b.natural.bottom);
	const spanTop = Math.min(...sorted.map((lane) => lane.natural.top));
	const spanBottom = Math.max(...sorted.map((lane) => lane.natural.bottom));
	// Base headroom is one row height, but never less than a label band (a
	// caption glyph must fit its slot). When the lanes' FLOORS genuinely need
	// more vertical room than span + 2*headroom, expand symmetrically: lanes are
	// never displaced off-board and never overlap.
	const base = Math.max(ctx.rowHeight, LABEL_THICKNESS);
	const floors = sorted.map((lane) => floorOf(lane.natural.thickness));
	const needed = totalOf(floors);
	const headroom = Math.max(base, (needed - (spanBottom - spanTop)) / 2);
	const { tops, ts } = pack(sorted, spanTop - headroom, spanBottom + headroom);
	sorted.forEach((lane, i) => {
		const thickness = ts[i] ?? lane.natural.thickness;
		const top = tops[i] ?? lane.natural.center - thickness / 2;
		const slot: Slot = { top, bottom: top + thickness };
		const shift = top + thickness / 2 - lane.natural.center;
		const entry = ctx.measured[lane.at];
		if (entry === undefined) return;
		const settled = shift === 0 && thickness === lane.natural.thickness ? entry.shape : (ctx.measure(entry.ribbon, shift, thickness) ?? entry.shape);
		ctx.out[lane.at] = { ribbon: entry.ribbon, shape: settled, shift, slot };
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
	const ctx: AllocContext = { measured, measure, rowHeight, out };
	for (const lanes of corridors.values()) allocate(lanes, ctx);
	return out;
};
