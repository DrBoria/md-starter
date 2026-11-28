// ── THE LANES OF A SNAPSHOT BOARD ──────────────────────────────────────────
//
// Structure and Accessibility are FIVE-column screens, exactly like the utils AST
// tab:
//
//   0 code · 1 snapshot · 2 match · 3 snapshot · 4 code
//
// Columns 1 and 3 are NOT the source: they are what the framework BUILDS from the
// component — the expanded HTML tree (Structure) or only what a screen reader
// announces (Accessibility). A `Button` becomes `button + span + icon` there, and
// the reader sees which node is the duplicate. The middle column lists what the
// two snapshots share.
//
// This module builds ONE LANE PER MATCHED NODE — its five ends and the marks that
// underline the same word in every column; the board module arranges the columns.

import type { LineRow } from "@md-code/sections/default/data-display/CodeDiff/model/index.js";
import type { PairRange, ReportPairEnd } from "@md-code/sections/default/report/model/types.js";
import { sameTag } from "@md-code/sections/default/report/model/pair/snapshot/match.js";
import type { matchRows, SnapshotSignal } from "@md-code/sections/default/report/model/pair/snapshot/match.js";
import { codeMark, pushMark, twinsOf, wordRangeOf } from "@md-code/sections/default/report/model/pair/snapshot/rows.js";
import type { MarksByLine } from "@md-code/sections/default/report/model/pair/snapshot/rows.js";

/** A range on a painted row: the pair range, on a row of a snapshot board. */
export type SnapshotMark = PairRange;

/** One ribbon of a snapshot board: the matched node and every place it appears. */
export interface SnapshotLane {
	id: string;
	tone: string;
	label: string | null;
	ends: ReportPairEnd[];
	marks: readonly SnapshotMark[];
}

/** The word a matched pair is compared ON: the element role, else its tag. */
export const labelOf = (left: { tag?: string | null; role?: string | null; name?: string | null }, signal: SnapshotSignal): string =>
	signal === "a11y" ? left.role || left.name || left.tag || "" : left.tag || "";

/**
 * The middle column's text: the label, and the share ONLY when the two are not the
 * same thing. Same tag (or a synonym) needs no number — it IS the duplicate; a
 * reader row speaks for itself when its role and name agree.
 */
export const matchTextOf = (
	pair: { sim: number; left: { tag?: string | null }; right: { tag?: string | null } },
	label: string,
	signal: SnapshotSignal,
): string => {
	const exact = signal === "a11y" ? pair.sim >= 1 : sameTag(pair.left.tag ?? undefined, pair.right.tag ?? undefined);
	return exact ? label : `${label} · ${Math.round(pair.sim * 100)}%`;
};

/**
 * ONE LANE PER MATCHED NODE — all five columns in the same lane:
 *   code line ← snapshot row ← match row ← snapshot row ← code line
 * The marks underline the tag / component in both code columns and the node in
 * both snapshot columns, so pointing at any of them lights the whole duplicate.
 */
export const connectionsOf = (
	pairs: ReturnType<typeof matchRows>,
	rows: readonly LineRow[],
	signal: SnapshotSignal,
): { connections: SnapshotLane[]; marksByLine: MarksByLine } => {
	const connections: SnapshotLane[] = [];
	const marksByLine: MarksByLine = new Map();

	pairs.forEach((pair, index) => {
		// Every shown pair IS a duplicate (unmatched rows are dropped), so the lane is
		// red. Green would claim "unique", which is the opposite of what is on screen.
		const label = labelOf(pair.left, signal);
		const ends: ReportPairEnd[] = [];
		const marks: SnapshotMark[] = [];
		const leftCode = codeMark(rows, 0, pair.left);
		const rightCode = codeMark(rows, 1, pair.right);
		if (leftCode) {
			ends.push({ column: "0", items: [leftCode.line] });
			marks.push({ column: "0", ...leftCode });
			pushMark(marksByLine, "0", leftCode);
		}
		ends.push({ column: "1", items: [pair.left.id] });
		const leftSnap = wordRangeOf(pair.left.text, pair.left.tag);
		if (leftSnap) marks.push({ column: "1", line: pair.left.id, ...leftSnap });
		ends.push({ column: "2", items: [`m${index}`] });
		const midText = matchTextOf(pair, label, signal);
		const midMark = wordRangeOf(midText, label);
		if (midMark) marks.push({ column: "2", line: `m${index}`, ...midMark });
		ends.push({ column: "3", items: [pair.right.id] });
		const rightSnap = wordRangeOf(pair.right.text, pair.right.tag);
		if (rightSnap) marks.push({ column: "3", line: pair.right.id, ...rightSnap });
		if (rightCode) {
			ends.push({ column: "4", items: [rightCode.line] });
			marks.push({ column: "4", ...rightCode });
			pushMark(marksByLine, "4", rightCode);
		}
		// Twins: every piece pairs with its counterpart so hovering any word lights the
		// same word on the other side — code↔code and snapshot↔snapshot.
		twinsOf(marks, "0", "4");
		twinsOf(marks, "1", "3");
		connections.push({ id: `snap:${index}`, tone: "same", label: null, ends, marks });
	});

	return { connections, marksByLine };
};
