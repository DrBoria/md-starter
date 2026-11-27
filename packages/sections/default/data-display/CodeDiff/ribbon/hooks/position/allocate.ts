import type {
	Ribbon,
	MeasuredRibbon,
	RibbonNatural,
} from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";
import type { FoldBox } from "@md-code/sections/default/data-display/CodeDiff/surface/types.js";
import { LABEL_THICKNESS } from "@md-code/sections/default/data-display/CodeDiff/ribbon/measure.js";
import { groupBlocks, wallBounds } from "@md-code/sections/default/data-display/CodeDiff/ribbon/grouping.js";
import type {
	GroupingBlock,
	GroupingContext,
	GroupingKeyOf,
	RowInterval,
	WallBounds,
} from "@md-code/sections/default/data-display/CodeDiff/ribbon/grouping.js";
import { pack } from "./slots.js";
import type { Lane, Slot, BoardBounds, Positioned } from "./slots.js";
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
	for (const lane of lanes)
		for (const span of lane.natural.spans)
			intervals.push({ top: span.top, bottom: span.bottom, column: span.column, at: lane.at });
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
	const sorted = [...lanes].sort(
		(a, b) =>
			a.natural.hug - b.natural.hug ||
			a.natural.center - b.natural.center ||
			a.natural.top - b.natural.top ||
			a.natural.bottom - b.natural.bottom,
	);
	// GROUPING runs BEFORE packing: walls and keys decide the blocks (one plateau,
	// one caption each); the blocks come back in painting order.
	const grouping: GroupingContext = {
		keyOf: ctx.keyOf,
		rowHeight: ctx.rowHeight,
		intervals: intervalsOf(sorted),
		foldsOf: ctx.foldsOf,
	};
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
export { allocate };
export type { AllocContext };
