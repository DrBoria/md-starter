// ── THE STYLES BOARD ───────────────────────────────────────────────────────
//
// Five columns like Structure, but the middle columns are the RESOLVED CSS
// DECLARATIONS of each matched node — one row per property that matters for its
// element role (`display: flex`, `cursor: pointer`). The center says, per
// property, whether the two sides agree: a button and a button is fine, but is
// the color the same? The COMPARISON is the engine's (which properties matter for
// an element role is a matcher rule), so the comparator is INJECTED.

import type { PaintedColumn } from "@md-code/sections/default/report/model/pair/marks.js";
import type { ReportPair } from "@md-code/sections/default/report/model/types.js";
import {
	codeColumnOf,
	codeMark,
	codeRowsOf,
	matchColumnOf,
	pushMark,
	twinsOf,
	wordRangeOf,
} from "@md-code/sections/default/report/model/pair/snapshot/rows.js";
import type { MarksByLine } from "@md-code/sections/default/report/model/pair/snapshot/rows.js";
import { matchRows } from "@md-code/sections/default/report/model/pair/snapshot/match.js";
import type { SnapshotBoard } from "@md-code/sections/default/report/model/pair/snapshot/board.js";
import type { SnapshotLane, SnapshotMark } from "@md-code/sections/default/report/model/pair/snapshot/lanes.js";

/** One resolved property, as the engine compared it. */
export interface CssComparisonRow {
	prop: string;
	left: string | null;
	right: string | null;
	same: boolean;
}

/** What the engine says about two matched elements' styles. */
export interface CssComparison {
	rows: readonly CssComparisonRow[];
	same: number;
	total: number;
	score: number;
}

/** One row of a painted comparison column, before it becomes a column. */
export interface PaintedSnapshotRow {
	id: string;
	text: string;
	line?: string | null;
	indent?: number;
	blockParent?: boolean;
	label?: string | null;
}

const valueText = (prop: string, value: string | null): string => (value === null ? `${prop}: —` : `${prop}: ${value}`);

/** The five-column styles board for one pair; `compareCss` is the engine's own. */
export const buildStylesBoard = (
	pair: ReportPair | null | undefined,
	compareCss: (leftTag: string | undefined, leftCss: unknown, rightTag: string | undefined, rightCss: unknown) => CssComparison,
	similarity: (a: string, b: string) => number,
): SnapshotBoard | null => {
	const leftRows = pair?.snapshots?.left?.html;
	const rightRows = pair?.snapshots?.right?.html;
	if (!pair || !leftRows || !rightRows) return null;

	const rows = codeRowsOf(pair);
	const paths = pair.columns ?? [];
	const pairs = matchRows(leftRows, rightRows, "structure");
	const styleLeft: PaintedSnapshotRow[] = [];
	const styleRight: PaintedSnapshotRow[] = [];
	const matchItems: PaintedSnapshotRow[] = [];
	const connections: SnapshotLane[] = [];
	const marksByLine: MarksByLine = new Map();

	pairs.forEach((nodePair, index) => {
		// The CSS of the matched nodes, over the properties that matter for their role.
		const cmp = compareCss(nodePair.left.tag, nodePair.left.css, nodePair.right.tag, nodePair.right.css);
		const nodeLabel = nodePair.left.tag ?? "";
		const rightLabel = nodePair.right.tag ?? "";

		// A header row per node, then one row per relevant property. The header EXPLAINS
		// itself: `div · no styles` when nothing was resolved for this role, otherwise
		// the tag. The center shows % only when it is not 100%. The header is the PARENT
		// of its block, indented to the node's own depth.
		const leftHeader = `sh${index}l`;
		const rightHeader = `sh${index}r`;
		const leftText = cmp.total === 0 ? `${nodeLabel} · no styles` : nodeLabel;
		const rightText = cmp.total === 0 ? `${rightLabel} · no styles` : rightLabel;
		const midText =
			cmp.total === 0
				? leftText
				: cmp.same === cmp.total
					? nodeLabel
					: `${nodeLabel} · ${Math.round((cmp.same / cmp.total) * 100)}%`;
		const nodeDepth = nodePair.left.depth ?? 0;
		const at = { line: nodePair.left.line, indent: nodeDepth, blockParent: true };
		styleLeft.push({ id: leftHeader, text: leftText, ...at, label: nodeLabel });
		styleRight.push({ id: rightHeader, text: rightText, ...at, line: nodePair.right.line, label: rightLabel });
		matchItems.push({ id: `sm${index}`, text: midText, ...at, label: nodeLabel });

		// THE HEADER LANE names ONLY the header rows — never the property rows: listing
		// them here made the geometry merge adjacent rows into one wide band.
		const ends = [
			{ column: "1", items: [leftHeader] },
			{ column: "2", items: [`sm${index}`] },
			{ column: "3", items: [rightHeader] },
		];
		const marks: SnapshotMark[] = [];
		const [leftSnapMark, midMark, rightSnapMark] = [leftText, midText, rightText].map((text) =>
			wordRangeOf(text, text === rightText ? rightLabel : nodeLabel),
		);
		if (leftSnapMark) marks.push({ column: "1", line: leftHeader, ...leftSnapMark });
		if (midMark) marks.push({ column: "2", line: `sm${index}`, ...midMark });
		if (rightSnapMark) marks.push({ column: "3", line: rightHeader, ...rightSnapMark });
		twinsOf(marks, "1", "3");

		cmp.rows.forEach((row, position) => {
			const leftId = `sp${index}l${position}`;
			const rightId = `sp${index}r${position}`;
			const midId = `spm${index}p${position}`;
			// THE COLOR MODEL: a property on BOTH sides is a duplicate — equal values are
			// 100% (no number), different values a partial duplicate, red. A one-sided
			// property is unique (green stub): the absent side's row leaves the lane.
			const shared = row.left !== null && row.right !== null;
			const leftLine = valueText(row.prop, row.left);
			const rightLine = valueText(row.prop, row.right);
			// The mid caption carries the COMPUTED value similarity, never a fixed 50%.
			const degree = shared ? similarity(row.left ?? "", row.right ?? "") : 1;
			const midLine = row.same ? row.prop : shared ? `${row.prop} · ${Math.round(degree * 100)}%` : row.prop;
			// A property is indented under its header; its OWN lane carries the comparison.
			const sub = { line: nodePair.left.line, indent: nodeDepth + 1, label: row.prop };
			styleLeft.push({ id: leftId, text: leftLine, ...sub });
			styleRight.push({ id: rightId, text: rightLine, ...sub, line: nodePair.right.line });
			matchItems.push({ id: midId, text: midLine, ...sub });
			// Each property is its own lane so its ribbon never breaks: the property word
			// on the left twins with the same word on the right, the center word too.
			const [leftMark, rightMark, centerMark] = [leftLine, rightLine, midLine].map((text) => wordRangeOf(text, row.prop));
			const propMarks: SnapshotMark[] = [];
			if (leftMark) propMarks.push({ column: "1", line: leftId, ...leftMark });
			if (centerMark) propMarks.push({ column: "2", line: midId, ...centerMark });
			if (rightMark) propMarks.push({ column: "3", line: rightId, ...rightMark });
			twinsOf(propMarks, "1", "3");
			// A one-sided property keeps ONLY its own snapshot end (+ the match row), so its
			// ribbon draws one body.
			const propEnds = [{ column: "2", items: [midId] }];
			if (row.left !== null) propEnds.unshift({ column: "1", items: [leftId] });
			if (row.right !== null) propEnds.push({ column: "3", items: [rightId] });
			connections.push({
				id: `style:${index}:p${position}`,
				tone: shared ? "same" : "differs",
				label: null,
				ends: propEnds,
				marks: propMarks,
			});
		});

		const leftCode = codeMark(rows, 0, nodePair.left);
		const rightCode = codeMark(rows, 1, nodePair.right);
		if (leftCode) {
			ends.unshift({ column: "0", items: [leftCode.line] });
			marks.push({ column: "0", ...leftCode, ...(rightCode ? { twin: { column: "4", ...rightCode } } : {}) });
			pushMark(marksByLine, "0", leftCode);
		}
		if (rightCode) {
			ends.push({ column: "4", items: [rightCode.line] });
			marks.push({ column: "4", ...rightCode, ...(leftCode ? { twin: { column: "0", ...leftCode } } : {}) });
			pushMark(marksByLine, "4", rightCode);
		}
		connections.push({ id: `style:${index}`, tone: "same", label: null, ends, marks });
	});

	const columns: PaintedColumn[] = [
		codeColumnOf(rows, 0, "0", paths[0]?.path, marksByLine),
		matchColumnOf(styleLeft, "1"),
		matchColumnOf(matchItems, "2"),
		matchColumnOf(styleRight, "3", true),
		codeColumnOf(rows, 1, "4", paths[1]?.path, marksByLine),
	];

	return { rows, connections, blocks: [], columns };
};
