/**
 * ── LANE DATA ──────────────────────────────────────────────────────────────
 *
 * A board "lane" is a scored fact drawn as a set of SEGMENTS: each segment
 * names the rows it covers on both columns, and a one-sided member is a green
 * STUB (one end, the other empty). These helpers are display-side and
 * domain-blind: they know a segment has a `left` and a `right` list of line
 * numbers and a stub has one empty side, nothing more. The flat `{ column,
 * items }` ends every legacy reader wants are DERIVED from the segments, so the
 * two can never disagree about which rows a lane covers.
 *
 * The line numbers a lane covers are de-duplicated and ordered numerically
 * HERE: a lane speaks in line numbers, and the generic list helper only sorts.
 */
import { uniqueSorted } from "@md-code/utils/collection";

/** A contiguous correspondence: which rows each column covers. */
export interface LaneSegment {
	readonly left: readonly (string | number)[];
	readonly right: readonly (string | number)[];
}

/** The flat union a legacy reader wants, per column. */
export interface LaneEnd {
	readonly column: string;
	readonly items: readonly string[];
}

/** The connection a stub segment becomes: one end drawn, the other empty. */
export interface LaneConnection {
	readonly connectionId: string;
	readonly label: string;
	readonly tone: "diff";
	readonly segments: readonly LaneSegment[];
	readonly ends: readonly LaneEnd[];
}

/** The distinct line numbers of one column, as display strings in numeric order. */
const lineNumbers = (lines: readonly (string | number)[]): string[] =>
	uniqueSorted(
		lines.filter((line) => line !== null && line !== undefined),
		(left, right) => Number(left) - Number(right),
	).map(String);

/** The flat `{ column, items }` union, derived FROM the segments. */
export const segmentsToEnds = (segments: readonly LaneSegment[]): LaneEnd[] => [
	{ column: "0", items: lineNumbers(segments.flatMap((segment) => segment.left)) },
	{ column: "1", items: lineNumbers(segments.flatMap((segment) => segment.right)) },
];

/** A one-sided member is a green STUB: one end, the other empty. */
export const stubConnection = (
	connectionId: string,
	label: string,
	column: string,
	line: number | string,
): LaneConnection => {
	const segments = [column === "0" ? { left: [String(line)], right: [] } : { left: [], right: [String(line)] }];

	return { connectionId, label, tone: "diff", segments, ends: segmentsToEnds(segments) };
};
