import type { Box, RowId } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import type { PlateauBox } from "./waist.js";

/**
 * ── RIBBON ─────────────────────────────────────────────────────────────────
 *
 * A Ribbon is ONE logical entity: a chain that ties rows across columns. It is
 * indivisible — hovering any piece (a word, a row, a connector, a caption) lights
 * the WHOLE chain at ONE uniform intensity. Its ends and text anchors are fields
 * of the Ribbon itself, not separate public entities.
 */

/** Where a ribbon's correspondence is written inside a row's text. */
export interface RibbonTextAnchor {
	readonly column: string;
	readonly line: string;
	readonly from: number;
	readonly to: number;
	readonly ink?: string;
	/** The duplicate of this exact range on the other side. */
	readonly duplicate?: { column: string; line: string; from: number; to: number; ink?: string };
}

/** One end of a ribbon: a column and the row ids it ties there. */
export interface RibbonEnd {
	readonly column: string;
	readonly rows: readonly RowId[];
	/**
	 * A gap endpoint marks ABSENCE at a block boundary: the ribbon's thin
	 * inter-line continuation hugs the block — `before` a row (gap above it,
	 * when the member sits BELOW the block) or `after` a row (gap below it,
	 * when the member sits ABOVE). Never into empty space, never over a row.
	 */
	readonly gap?: { after?: RowId; before?: RowId };
}

/** A ribbon the owner decided on. */
export interface Ribbon {
	readonly id: string;
	/** Semantic colour key (duplicate / unique / changed / …). */
	readonly tone?: string;
	readonly label?: string;
	readonly ends: readonly RibbonEnd[];
	/** The exact text ranges this ribbon is about, per end. */
	readonly anchors?: readonly RibbonTextAnchor[];
}

/** The connector piece between two neighbouring columns of a ribbon. */
export interface RibbonConnector {
	readonly from: string;
	readonly to: string;
	readonly path: string;
	readonly height: number;
	/** Centre of the connector, where action icons sit. */
	readonly cx: number;
	readonly cy: number;
}

/** The vertical span a lane sweeps inside the corridor: its waist plus the
 *  cubic approach runs at the corridor edges. Slot allocation reserves it so
 *  two lanes never own the same corridor height. */
export interface RibbonSwept {
	readonly top: number;
	readonly bottom: number;
}

/** A lane's vertical extent on ONE column, counting only its REAL rows (a
 *  synthetic gap tip is not a row). These are the intervals the grouping law
 *  walks to cut a corridor into walls. */
export interface RibbonSpan {
	readonly column: string;
	readonly top: number;
	readonly bottom: number;
}

/** A lane's natural vertical facts, INDEPENDENT of any allocation: where its
 *  plateau wants to sit (`center`), the span its two ends cover, and how thick
 *  its band is (a label needs room, a red lane is thin, a gap stub hairline). */
export interface RibbonNatural {
	/** The plateau's natural centre: the gap Y for a gap-ended lane, else the
	 *  midpoint of its outer ends. */
	readonly center: number;
	/** The block midpoint this lane belongs to, used ONLY for packing order: a
	 *  gap lane hugs a block so its plateau packs next to that block's lanes;
	 *  every other lane hugs itself (`hug === center`). */
	readonly hug: number;
	/** The topmost end box (the lane's span starts here). */
	readonly top: number;
	/** The bottommost end box (the lane's span ends here). */
	readonly bottom: number;
	/** The band thickness (label / red / gap). */
	readonly thickness: number;
	/** The lane's REAL rows per column (synthetic gap tips excluded). This is
	 *  what grouping reads: a shared plateau only covers real, visible rows. */
	readonly spans: readonly RibbonSpan[];
}


/** A caption: its anchor, the corridor it must stay inside, and the fitted
 *  text. `title` carries the full label when `text` is truncated. */
export interface RibbonCaption {
	readonly x: number;
	readonly y: number;
	readonly maxWidth: number;
	readonly text: string;
	readonly title?: string;
}

/** A measured ribbon: ONE entity. Its path is a single unbroken strip that
 *  covers its rows and the corridor between them — there are no separate
 *  "bands" or "ends": the ribbon itself is the whole highlight. */
export interface MeasuredRibbon extends Pick<Ribbon, "id"> {
	readonly tone: string;
	readonly label: string | null;
	readonly connectors: readonly RibbonConnector[];
	readonly caption: RibbonCaption | null;
	readonly box: Box | null;
	/** The full corridor sweep (waist + approaches), null when unmeasured. */
	readonly swept: RibbonSwept | null;
	/** The flat band of a two-column connector, null for N-end connectors (3+
	 *  columns) and for a zero-size plateau. The BLOCK paints it ONCE. */
	readonly plateau: PlateauBox | null;
	/** The unit's SLEEVES — the approaches and row coverage WITHOUT the flat
	 *  band. Null when there is no plateau (then the full path is painted). */
	readonly sleeves: string | null;
	/** The lane's natural vertical facts, before any slot is allocated. */
	readonly natural: RibbonNatural;
}
