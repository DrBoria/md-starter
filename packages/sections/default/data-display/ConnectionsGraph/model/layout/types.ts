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

/** One routed arrow: its edge, its corners, its SVG path, and (once placed) the
 *  label's centre-x and baseline-y. */
export type Link = { edge: GraphEdge; kind: string; points: Point[]; path: string; lx?: number; ly?: number };
