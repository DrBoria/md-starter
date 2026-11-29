/**
 * The generic graph model — the shapes the layout and the drawing share. NONE of
 * this knows what a node or an edge MEANS: `id`/`label`/`detail`/`badge`/`count`
 * are display fields, `from`/`to`/`kind` are relation fields. A consumer adds a
 * new language, project, rule or dataset by passing more nodes/edges/edgeKinds —
 * there is no vocabulary to edit here (the core is generic by construction).
 */

/** One box the layout places and the canvas draws. */
export interface GraphNode {
	/** Stable identity — the arrow endpoints are ids. */
	id: string;
	/** The title drawn in the box. */
	label: string;
	/** One description line under the title (optional). */
	detail?: string;
	/** One badge subline under the title — a single chip (optional). */
	badge?: string;
	/** A numeric count drawn in the box's top-right corner (optional). */
	count?: number;
	/** Extra sublines listed under the title — the box's own list (optional). */
	lines?: string[];
	/** List EVERY line, not the first three + `+N more` (the selected box's
	 *  per-kind counts are the box's content, so they are all shown and the box
	 *  grows with them). */
	allLines?: boolean;
	/**
	 * A consumer's LAYER hint: the box goes in this column (0 = first). Edges
	 * between neighbouring columns run in the empty strip between them, so an
	 * explicit layering needs no lanes and the canvas is as tall as the rows.
	 * Without it the columns come from the edges alone.
	 */
	column?: number;
	/** Draw the border dashed (an "empty"/placeholder box). */
	dashed?: boolean;
	/** Declared parents: used only to place isolated boxes (no edge touches them). */
	parents?: string[];
	/**
	 * A consumer-chosen paint for this box (a verdict): it replaces the resting
	 * and active wash with the caller's own pair. `borderWidth`/`borderDash`
	 * override the default rectangle outline, so a "wrong"/"right" mark can read
	 * as a dashed, thicker frame. Resolved in the consumer — the drawing never
	 * invents a colour.
	 */
	tone?: BoxTone;
}

/** The caller's paint for one box: fill, stroke and an optional outline override. */
export interface BoxTone {
	fill: string;
	stroke: string;
	borderWidth?: number;
	borderDash?: string;
}

/** One arrow the layout routes and the canvas draws. */
export interface GraphEdge {
	from: string;
	to: string;
	/** The edge's primary kind key (matches an `EdgeKind.key`). */
	kind: string;
	/** Optional caption (also the self-loop's `who` label). */
	label?: string;
	/** A human name for the `from` end in the hover line (defaults to `from`). */
	fromLabel?: string;
	/** A human name for the `to` end in the hover line (defaults to `to`). */
	toLabel?: string;
	/** A finding arrow: drawn highlighted and dashed. */
	broken?: boolean;
	/** Both ends are the same instance (a "same" note in the hover line). */
	same?: boolean;
	/** Merged kinds shown on one arrow (falls back to `[kind]`). */
	kinds?: string[];
	/** Alternative reach mechanisms listed in the arrow's pill (optional). */
	via?: string[];
	/** How many places perform the relation — drawn as `kind ×N` (optional). */
	count?: number;
	/** Declared but never observed: the wire is dashed and dimmed (optional). */
	muted?: boolean;
	/** Refused instances folded INTO this wire: the pill says `kind ×N · ✕b`, the
	 *  wire itself stays solid because at least one of its instances was observed. */
	refused?: number;
	/** An extra sentence the consumer's own hover line (`renderEdgeDetail`) reads. */
	detail?: string;
}

/**
 * One entry of the kind vocabulary: a key and the status TONE it paints. The
 * drawing resolves `theme.colors.status[tone]` for the edge colour, so a new
 * kind is a new entry in this array — never a core edit.
 */
export interface EdgeKind {
	/** The kind key edges reference (`kind`, `kinds`). */
	key: string;
	/** A status key: the drawing reads `theme.colors.status[tone]`. */
	tone?: string;
	/** A human label (optional; the drawing shows the key otherwise). */
	label?: string;
}

/** One placed box: its rectangle in graph units. */
export type Box = { x: number; y: number; w: number; h: number };

/** A point in graph units. */
export type Point = [number, number];

/** One routed arrow: its edge, its corners and its SVG path. The arrow carries no
 *  label of its own — its kind's ribbon does (see `Ribbon`). */
export type Link = {
	edge: GraphEdge;
	kind: string;
	points: Point[];
	path: string;
	/** The pair runs INTO the central box: its arrowhead is on the trunk's base. */
	inward?: boolean;
};

/** One member of a ribbon: an arrow of the ribbon's kind, its other end, and the
 *  y it starts at on the box side. */
export type RibbonSeat = { edge: GraphEdge; other: string; y: number };

/**
 * ONE RIBBON: every arrow of ONE kind that leaves (`out`) or enters (`in`) ONE
 * side of ONE box. Its members share a single port on the box and a single lane
 * in the strip, so a kind reads as ONE wire that fans out only where it lands —
 * and the ribbon, not the arrow, carries the count and the one pill.
 */
export interface Ribbon {
	/** The box the ribbon belongs to (its own port and pill are on this box). */
	box: string;
	/** The box side the ribbon leaves/enters. */
	side: "left" | "right";
	/** `out` = leaving the box, `in` = entering it. */
	dir: "out" | "in";
	/** The kind every member shares. */
	kind: string;
	/** The instances the members account for (`count ?? 1`, summed). */
	count: number;
	/** How many of those instances the architecture refuses. */
	broken: number;
	/** How many distinct boxes are at the other end. */
	others: number;
	/** The members, ordered by the y of their other end. */
	seats: RibbonSeat[];
	/** The ribbon's own y on the box side (the middle of its seats). */
	y: number;
	/** The one pill's rectangle in graph units. */
	pill: Box;
	/** The pill's text: `kind ×N`, `✕ kind ×N`, `kind ×N · ✕b`. */
	text: string;
}
