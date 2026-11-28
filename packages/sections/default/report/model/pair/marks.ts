import type { TextRangeHighlight } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import type { ReportPairNote } from "@md-code/sections/default/report/model/types.js";

// ── MARKS: THE CHARACTER RANGES A LANE PAINTS ───────────────────────────────
//
// Two jobs, one subject. A lane is about ranges of characters, never about
// substrings a view goes looking for: every range here comes from a column the
// data reported. `marksFor` answers "what sits on this row of this column", and
// `segmentMarksOf` splits a lane's flat list into one list PER SEGMENT (each
// contiguous correspondence draws one ribbon, and a ribbon must carry only the
// ranges written on its own rows). Blind to what the rows MEAN, so it serves
// returns, parameter types, structure kinds, control-flow steps — any lane.

/** A range the data located: a column, a line, and half-open character offsets. */
export interface RangedMark {
	readonly column: string | number;
	readonly line: string | number;
	readonly from: number;
	readonly to: number;
}

/** The same construct as it is written on the other side. */
export type TwinRange = RangedMark;

/** A mark that may carry a twin (the same construct on the other side). */
export type TwinnedMark<T extends RangedMark> = T & { twin?: TwinRange };

/** The row ids a segment claims on each side. */
export interface SegmentSpan {
	readonly left?: readonly (string | number)[];
	readonly right?: readonly (string | number)[];
}

/** One lane's anchors: what `resolveLanes` puts on a ribbon. */
interface LaneAnchors {
	readonly anchors?: readonly RangedMark[];
	/** Older lanes spell the same list `marks`. */
	readonly marks?: readonly RangedMark[];
}

/**
 * The standing marks of one item: every lane mark that sits on this
 * column/line. The board paints these behind the glyphs; the lane under the
 * pointer adds the focused (strong) mark itself, from the connection's anchors.
 *
 * `resolveLanes` spells the ranges `anchors` (new shape); older lanes use
 * `marks`.
 */
export const marksFor = (lanes: readonly LaneAnchors[], column: string, line: string): { from: number; to: number }[] => {
	const marks: { from: number; to: number }[] = [];
	for (const lane of lanes) {
		for (const mark of lane.anchors ?? lane.marks ?? []) {
			if (mark.column === column && String(mark.line) === String(line)) marks.push({ from: mark.from, to: mark.to });
		}
	}

	return marks;
};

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
 *
 * Copying the whole lane's flat list onto every ribbon made a hover on one row
 * light the ranges of every other row in the bundle ("hover lights the whole
 * bundle"): ribbon #2 (the max row) carried the anchors for min + max + value,
 * so pointing at any of them lit all.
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

// ── WHAT A RANGE IS PAINTED AS ──────────────────────────────────────────────
//
// The painted shapes live with the ranges they carry: a mark is a range, a note
// is a count, and a column is a list of rows. No view decides any of them.

/**
 * One painted range of a row: half-open offsets, plus the difference channel.
 * The CodeDiff rows paint with the same shape, so the declaration lives there and
 * the pair boards borrow it rather than spell it a second time.
 */
export type PaintedMark = TextRangeHighlight;

/** A number the tab counts with — the payload's own shape, named for its use here. */
export type PaintedNote = ReportPairNote;

/** One row of a painted column. */
export interface PaintedItem {
	id: string;
	plate?: string;
	text?: string;
	/** THIS row's own tone, when it breaks the lane it belongs to. */
	tone?: string;
	marks?: readonly PaintedMark[];
	notes?: readonly PaintedNote[];
	/** How deep the construct sits in a tree column (`0` = a top-level piece). */
	indent?: number;
	/** The code line this row stands for, when it is not a line of its own. */
	line?: string;
	/** Painted pieces instead of one `text` (the code column of a pair). */
	segments?: readonly { text: string; paint?: boolean; ink?: string }[];
	/** This row HEADS a block: its subtree reads as one group. */
	blockParent?: boolean;
}

/** One column of painted rows. */
export interface PaintedColumn {
	id: string;
	kind?: "items";
	mirrored: boolean;
	items: readonly PaintedItem[];
	/** Share of the free width, in `fr`. */
	ratio?: number;
	/** A fixed width, when the column is a caption and not code. */
	width?: number;
	/** Cap this column's height to the board's; it scrolls inside. */
	cap?: boolean;
	/** How a narrow column treats a long name: `rubber` ellipsizes + tooltips. */
	fit?: "scroll" | "rubber";
	/** The file this column shows, when it is code. */
	path?: string;
}
