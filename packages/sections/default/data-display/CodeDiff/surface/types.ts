import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";

/**
 * ── SURFACE ────────────────────────────────────────────────────────────────
 *
 * The Surface is ONLY the backdrop: it measures real DOM boxes (rows + columns)
 * in content coordinates and exposes the SVG layer ribbons paint into. It holds
 * no row, column or ribbon logic — those live in their own features.
 */

/** A measured layout with the scroll taken out of every box. */
export interface SurfaceLayout {
	readonly columns: ReadonlyMap<string, Box>;
	/** Content coordinates: top/bottom ignore the pane's scroll. */
	readonly anchors: ReadonlyMap<string, Box>;
}

/** A lookup over a layout at a given scroll offset: content → screen box. */
export type AnchorLookup = (column: string, id: string) => Box | null;

export const anchorKey = (column: string, id: string): string => `${column}::${id}`;

/** The inverse of `anchorKey`: a key back into its column and row id. */
export const anchorParts = (key: string): { column: string; id: string } => {
	const separator = key.indexOf("::");
	return separator < 0 ? { column: "", id: key } : { column: key.slice(0, separator), id: key.slice(separator + 2) };
};
