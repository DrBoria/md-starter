"use strict";

// ── PER-SEGMENT LANE MARKS ────────────────────────────────────────────────
//
// A lane carries its correspondence as SEGMENTS (each contiguous on both
// sides), so the board draws ONE RIBBON per segment. Every ribbon must carry
// ONLY the ranges written on ITS OWN segment's rows — and its twins WITHIN that
// segment — never the whole lane's flat mark list. Copying the full list onto
// every ribbon made a hover on one row light the ranges of every other row in
// the bundle (the "hover lights the whole bundle" bug): ribbon #2 (the max row)
// carried the anchors for min + max + value, so pointing at any of them lit all.
//
// Pure and data-only: it filters by the segment's own row ids (column "0" ←
// `left`, column "1" ← `right`) and pairs the k-th range on the left with the
// k-th on the right. Blind to what the rows MEAN, so it serves returns,
// parameter types, structure kinds, control-flow steps — any multi-segment lane.

export interface SegmentSpan {
	readonly left: readonly (string | number)[];
	readonly right: readonly (string | number)[];
}

export interface RangedMark {
	readonly column: string;
	readonly line: string | number;
	readonly from: number;
	readonly to: number;
}

export interface TwinRange {
	readonly column: string;
	readonly line: string | number;
	readonly from: number;
	readonly to: number;
}

/** A mark that may carry a twin (the same construct on the other side). */
export type TwinnedMark<T extends RangedMark> = T & { twin?: TwinRange };

/** The row ids a segment claims on each side, keyed by column. */
const rowsOf = (span: SegmentSpan): ReadonlyMap<string, ReadonlySet<string>> =>
	new Map([
		["0", new Set((span.left ?? []).map(String))],
		["1", new Set((span.right ?? []).map(String))],
	]);

/** Pair the k-th range on the left with the k-th on the right, in place. */
const pairWithin = <T extends RangedMark>(marks: TwinnedMark<T>[]): void => {
	const left = marks.filter((mark) => String(mark.column) === "0");
	const right = marks.filter((mark) => String(mark.column) === "1");
	const count = Math.min(left.length, right.length);
	for (let index = 0; index < count; index += 1) {
		const a = left[index];
		const b = right[index];
		if (a === undefined || b === undefined) continue;
		a.twin = { column: b.column, line: b.line, from: b.from, to: b.to };
		b.twin = { column: a.column, line: a.line, from: a.from, to: a.to };
	}
};

/**
 * One mark list PER SEGMENT: only the ranges on that segment's rows, their
 * twins recomputed inside the segment. The lane's flat list may pair a range
 * with one from a DIFFERENT segment; pairing by the segment's own rows is exact
 * (`segment.left[k]` ↔ `segment.right[k]`).
 */
export const segmentMarksOf = <T extends RangedMark>(
	marks: readonly T[],
	segments: readonly SegmentSpan[],
): TwinnedMark<T>[][] =>
	segments.map((segment) => {
		const rows = rowsOf(segment);
		const own: TwinnedMark<T>[] = marks
			.filter((mark) => rows.get(String(mark.column))?.has(String(mark.line)) === true)
			// Spread so a per-segment twin never mutates the shared mark; clear any
			// pre-existing twin so a flat-lane pairing (which may cross segments) cannot
			// leak into a ribbon that does not cover that range.
			.map((mark) => ({ ...mark, twin: undefined }));
		pairWithin(own);
		return own;
	});
