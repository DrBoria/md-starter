import type { LineCell, LineRow } from "@md-code/sections/default/data-display/CodeDiff/rows/diff.js";
/** One row/cell as mark resolution needs it: the comparison's own row shape,
 *  widened only where a fold may nest rows. */
export type MarkCell = Omit<LineCell, "no"> & { readonly no: number | string };
export type MarkRow = Omit<LineRow, "cells" | "rows"> & {
	readonly cells: readonly (MarkCell | null)[];
	readonly rows?: readonly MarkRow[];
};
export interface MemberLinkEnd {
	readonly name: string;
	readonly key?: string;
	readonly line?: number;
	/** Exact character span of the value inside the line's text, when the caller
	 *  already knows it (e.g. a value anchor after the key's colon). Honoured
	 *  as-is instead of re-searching the first `\bname\b` occurrence. */
	readonly from?: number;
	readonly to?: number;
}
export interface MemberLink {
	readonly connectionId: string;
	readonly label?: string;
	readonly tone?: string;
	readonly leftColumn: string;
	readonly rightColumn: string;
	/** Null when the member does not exist on that side (one-sided link). */
	readonly left: MemberLinkEnd | null;
	readonly right: MemberLinkEnd | null;
}
