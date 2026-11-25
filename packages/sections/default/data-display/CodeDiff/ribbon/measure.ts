import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import type { Ribbon, RibbonConnector, MeasuredRibbon, RibbonEnd, RibbonSwept, RibbonCaption, RibbonNatural } from "./types.js";
import type { AnchorLookup } from "@md-code/sections/default/data-display/CodeDiff/surface/types.js";
import { waistOf, waistPath, plateauOf, sleevePath } from "./waist.js";
import type { WaistInput, Waist } from "./waist.js";
import { gapYOf } from "./gap.js";
import { RIBBON } from "@md-code/sections/default/data-display/CodeDiff/constants.js";

/**
 * ── RIBBON GEOMETRY ────────────────────────────────────────────────────────
 *
 * Pure math, scene-graph free. A ribbon names row ids; this measures their real
 * boxes and returns closed filled bands + connectors. A connector ALWAYS spans
 * two measured row boxes — its ends never leave their rows. When a corridor is
 * crowded, the POSITION hook shifts the flat middle (waist) down between rows;
 * the caption rides the plateau, so text and road never separate.
 */

const round = (v: number): number => Math.round(v * 10) / 10;
/** Band thicknesses by lane kind (see `RIBBON` for why each value). Exported so
 *  the slot packer's headroom uses the SAME label band budget. */
export const LABEL_THICKNESS = RIBBON.LabelThickness;
/** The minimum slot height that can hold a readable caption: the 14px glyph
 *  box. A lane whose allocated slot is thinner has NO room for text and
 *  degrades to an UNLABELED thin ribbon (its label survives as a <title>
 *  tooltip on the path group) — the SAME mechanism as an AST unlabeled ribbon.
 *  Shares the packer's labeled floor (both 14px). */
export const CAPTION_MIN = RIBBON.LabeledFloor;
const RED_THICKNESS = RIBBON.RedThickness;
const GAP_THICKNESS = RIBBON.GapThickness;
const ADJACENT = RIBBON.Adjacent;
/** Half-thickness of a gap end: the thin inter-line tip BETWEEN rows. */
const GAP_HALF = RIBBON.GapHalf;
/** Approximate monospace advance used to fit a caption to the corridor. */
const CHAR_W = RIBBON.CharWidth;
/** Caption glyph ascent inside its own slot (see `RIBBON.CaptionBaseline`). */
const CAPTION_ASCENT = RIBBON.CaptionBaseline;
/** Caption glyph descent (see `RIBBON.CaptionDescent`). */
const CAPTION_DESCENT = RIBBON.CaptionDescent;
/** The band thickness of one lane, before any slot packing shrinks it. */
const thicknessOf = (label: string | null, gapEnded: boolean, rowHeight: number): number => {
	// A LABELED gap lane still carries a caption: its slot must fit the glyph
	// box exactly like any labeled lane (green = same mechanics as red). Only
	// an UNLABELED gap lane is the thin hairline.
	if (gapEnded && label === null) return GAP_THICKNESS;
	return Math.min(label === null ? RED_THICKNESS : LABEL_THICKNESS, rowHeight);
};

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
type PairContext = Pick<MeasureArgs, "columns"> & { readonly shift: number; readonly thickness: number; readonly center: number; readonly plateau?: number };

/** Gather measured ids into contiguous blocks by visual adjacency. */
const blocksOf = (boxes: readonly { id: string | number; box: Box }[]): MeasuredBlock[] => {
	const sorted = [...boxes].sort((a, b) => a.box.top - b.box.top);
	const out: MeasuredBlock[] = [];
	for (const { id, box } of sorted) {
		const last = out[out.length - 1];
		if (last !== undefined && box.top <= last.box.bottom + ADJACENT) {
			const merged: Box = { top: Math.min(last.box.top, box.top), bottom: Math.max(last.box.bottom, box.bottom), left: Math.min(last.box.left, box.left), right: Math.max(last.box.right, box.right) };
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
const realBoxes = (end: { column: string; rows?: readonly (string | number)[] }, lookup: AnchorLookup): { id: string | number; box: Box }[] =>
	(end.rows ?? [])
		.map((id) => ({ id, box: lookup(end.column, String(id)) }))
		.filter((e): e is { id: string | number; box: Box } => e.box !== null && e.box.bottom - e.box.top > RIBBON.MinRowHeight);

/**
 * A GAP end's measured box: a THIN box at the inter-line gap it names on its
 * own column. This is how a one-ended ribbon gets a second, synthetic end
 * measured through the SAME pipeline as a two-ended one: data (a thin box),
 * never a second geometry. Empty when the gap's anchor row is off screen.
 */
const gapBoxes = (end: RibbonEnd, columns: readonly RibbonColumnBox[], lookup: AnchorLookup): { id: string | number; box: Box }[] => {
	const y = gapYOf(end, lookup);
	if (y === null) return [];
	const col = columns.find((c) => c.id === end.column)?.box;
	if (col === null || col === undefined) return [];
	return [{ id: `gap:${end.column}:${round(y)}`, box: { top: y - GAP_HALF, bottom: y + GAP_HALF, left: col.left, right: col.right } }];
};

/** An end's measured boxes: its real rows, or a thin inter-line gap box. */
const endBoxes = (end: RibbonEnd, columns: readonly RibbonColumnBox[], lookup: AnchorLookup): { boxes: { id: string | number; box: Box }[]; gap: boolean } => {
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
			return { column: end.column, blocks: blocksOf(boxes), box: boxes.length > 0 ? endBox(boxes.map((b) => b.box)) : null, gap };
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
	if (col === null) return side === "left" ? { corridor: own.right, outer: own.left } : { corridor: own.left, outer: own.right };

	return side === "left" ? { corridor: col.right, outer: col.left } : { corridor: col.left, outer: col.right };
};

/** The waist inputs for a pair of ends (the corridor the label rides). */
const waistInputOf = (left: MeasuredEnd, right: MeasuredEnd, ctx: PairContext): WaistInput | null => {
	if (left.box === null || right.box === null) return null;
	const le = endEdges(left, ctx, "left");
	const re = endEdges(right, ctx, "right");
	return { a: left.box, b: right.box, ax: le.corridor, bx: re.corridor, al: le.outer, br: re.outer, thickness: ctx.thickness, shift: ctx.shift, center: ctx.center, ...(ctx.plateau === undefined ? {} : { plateau: ctx.plateau }) };
};

/** The waist of a pair of ends: the shared input and the band it produces.
 *  One computation per pair, so the connector path, the plateau and the
 *  sleeves can never disagree about where the flat middle is. */
const pairOf = (left: MeasuredEnd, right: MeasuredEnd, ctx: PairContext): { input: WaistInput; waist: Waist } | null => {
	const input = waistInputOf(left, right, ctx);
	return input === null ? null : { input, waist: waistOf(input) };
};

/** One connector between neighbouring ends: ONE unbroken strip covering both
 *  rows and the corridor between them (waist for a pair, straight strip for N). */
const connectorOf = (left: MeasuredEnd, right: MeasuredEnd, ctx: PairContext, twoEnds: boolean): RibbonConnector | null => {
	const pair = pairOf(left, right, ctx);
	if (pair === null || left.box === null || right.box === null) return null;
	const { input } = pair;
	if (twoEnds) {
		const { waist } = pair;
		return { from: left.column, to: right.column, path: waistPath(input, waist), height: round(waist.half * 2), cx: waist.midX, cy: waist.nodeY };
	}
	const { ax, bx } = input;
	const al = input.al ?? ax;
	const br = input.br ?? bx;
	const height = Math.max(left.box.bottom - left.box.top, right.box.bottom - right.box.top);
	return { from: left.column, to: right.column, path: connectorPath(left.box, right.box, { ax, bx, al, br }), height: round(height), cx: round((ax + bx) / 2), cy: round((Math.max(left.box.top, right.box.top) + Math.min(left.box.bottom, right.box.bottom)) / 2) };
};

/** Fit a label to the corridor: truncate with "…" and keep the full text as
 *  the caption title (the renderer turns it into a <title> tooltip). */
const fitCaption = (label: string, width: number): { text: string; title?: string } => {
	const max = Math.max(1, Math.floor(width / CHAR_W));
	if (label.length <= max) return { text: label };
	return { text: `${label.slice(0, Math.max(1, max - 1))}…`, title: label };
};

/** The caption + corridor box of the first two ends (where the label lives).
 *  The caption NEVER exceeds the corridor: it is clamped to ax..bx — a label
 *  wider than the corridor is truncated, never spilled over code. */
const captionOf = (ends: readonly MeasuredEnd[], ctx: PairContext, label: string | null): { caption: RibbonCaption | null; box: Box | null } => {
	const first = ends[0];
	const second = ends[1];
	if (first?.box == null || second?.box == null) return { caption: null, box: null };
	const input = waistInputOf(first, second, ctx);
	if (input === null) return { caption: null, box: null };
	const width = Math.max(0, round(input.bx - input.ax));
	// A RED (or any labeled) lane is ALWAYS captioned: the packer grows the band
	// to give every labeled lane a readable 14px slot, so a caption never has to
	// be dropped. Only a label that is null BY DATA (an AST tree row, a one-sided
	// stub with no caption) stays unlabeled — that is the data's choice, not a
	// degradation. The glyph band may overflow the visible rows because the board
	// grows to the corridor's painted extent (see the position hook).
	const readable = label !== null;
	const fitted: { text: string; title?: string } = readable ? fitCaption(label, width) : { text: "" };
	const make = (x: number, y: number): RibbonCaption => ({ x, y, maxWidth: width, text: fitted.text, ...(fitted.title === undefined ? {} : { title: fitted.title }) });
	/** The baseline that vertically centres the caption in `box`: the glyph box's
	 *  centre is the slot centre, and the baseline sits `(ascent − descent) / 2`
	 *  below it. For a 16px slot that is the old top+11 baseline; for a TALL shared
	 *  plateau it keeps the text in the middle, not at the top edge. */
	const centredY = (box: Box): number => round((box.top + box.bottom) / 2 + (CAPTION_ASCENT - CAPTION_DESCENT) / 2);
	if (ends.length === 2) {
		const waist = waistOf(input);
		// CENTRED IN THE SLOT: the caption's glyph box is centred on the band's
		// midline, so a TALL shared plateau (a bundle spanning several rows) reads
		// from its middle, not from its top edge. The band is the waist's own band;
		// its centre is `waist.nodeY`.
		const top = round(waist.nodeY - waist.half);
		const box = { top, bottom: round(waist.nodeY + waist.half), left: round(input.ax), right: round(input.bx) };
		return { caption: readable ? make(waist.midX, centredY(box)) : null, box };
	}
	const box = { top: Math.min(first.box.top, second.box.top), bottom: Math.max(first.box.bottom, second.box.bottom), left: round(input.ax), right: round(input.bx) };
	return { caption: readable ? make(round((input.ax + input.bx) / 2), centredY(box)) : null, box };
};

/** Every connector of a measured ribbon, neighbouring end to neighbouring end. */
const connectorsOf = (ends: readonly MeasuredEnd[], ctx: PairContext): RibbonConnector[] => {
	const out: RibbonConnector[] = [];
	for (let i = 0; i < ends.length - 1; i += 1) {
		const left = ends[i];
		const right = ends[i + 1];
		if (left === undefined || right === undefined) continue;
		const connector = connectorOf(left, right, ctx, ends.length === 2);
		if (connector !== null) out.push(connector);
	}
	return out;
};

export interface MeasureArgs {
	readonly ribbon: Ribbon;
	readonly columns: readonly RibbonColumnBox[];
	readonly lookup: AnchorLookup;
	readonly rowHeight: number;
	/** Moves the two-column waist to its allocated slot; ends stay put. */
	readonly shift?: number;
	/** THE LAW OF ONE FLAT PLATEAU: an ABSOLUTE screen Y for the flat middle.
	 *  It wins over `shift` (which stays for ungrouped units and old callers),
	 *  so every unit of one block gets the SAME `nodeY` and `half` — one band. */
	readonly plateau?: number;
	/** The allocated band thickness when the slot packer shrank it; the
	 *  natural thickness (label / red / gap) when omitted. */
	readonly thickness?: number;
	/** The row ids OTHER ribbons place on each column (the blocks a lone end
	 *  hugs). A one-ended ribbon's synthetic gap end aims at the gap above the
	 *  opposite block's first row / below its last row — never into mid-air. */
	readonly placed?: ReadonlyMap<string, readonly string[]>;
}

/** The nearest column a lone end continues into (none when it is the only one). */
const nearestColumn = (ownColumn: string, ownBox: Box, columns: readonly RibbonColumnBox[]): RibbonColumnBox | null => {
	const centre = (ownBox.left + ownBox.right) / 2;
	const others = columns.filter((c): c is RibbonColumnBox & { box: Box } => c.id !== ownColumn && c.box !== null);
	if (others.length === 0) return null;
	return others.reduce((best, c) => (Math.abs(c.box.left - centre) < Math.abs(best.box.left - centre) ? c : best));
};

/** A virtual column just outside a lone column (the no-neighbour case): the
 *  SAME waist still bends into it, so a single-column board keeps one geometry. */
const virtualColumn = (ownColumn: string, ownCol: Box): RibbonColumnBox => ({ id: `${ownColumn}:opposite`, box: { top: ownCol.top, bottom: ownCol.bottom, left: ownCol.right + RIBBON.VirtualColumnGap, right: ownCol.right + RIBBON.VirtualColumnWidth } });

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
const synthesizeGapEnd = (lone: MeasuredEnd, columns: readonly RibbonColumnBox[], lookup: AnchorLookup, placed: ReadonlyMap<string, readonly string[]> | undefined): Synthesized | null => {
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
	const leftOf = (end: MeasuredEnd): number => columns.find((c) => c.id === end.column)?.box?.left ?? end.box?.left ?? 0;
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
export const measureRibbon = ({ ribbon, columns, lookup, rowHeight, shift = 0, thickness, plateau, placed }: MeasureArgs): MeasuredRibbon | null => {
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
	const ctx: PairContext = { columns: effColumns, shift, thickness: t, center: natural.center, ...(plateau === undefined ? {} : { plateau }) };
	const { caption, box } = captionOf(ends, ctx, label);
	// A TWO-COLUMN connector splits its path into the BLOCK's plateau and the
	// unit's own sleeves; N-end connectors (3+ columns) keep the full path.
	const pair = ends.length === 2 && ends[0] !== undefined && ends[1] !== undefined ? pairOf(ends[0], ends[1], ctx) : null;
	const band = pair === null ? null : plateauOf(pair.input, pair.waist);
	const sleeves = pair === null || band === null ? null : sleevePath(pair.input, pair.waist, band);
	return { id: ribbon.id, tone: ribbon.tone ?? "duplicate", label, connectors: connectorsOf(ends, ctx), caption, box, swept: sweptOf(ends, box), plateau: band, sleeves, natural };
};
