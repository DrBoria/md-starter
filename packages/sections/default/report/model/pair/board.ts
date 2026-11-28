// ── THE BOARD MODEL ────────────────────────────────────────────────────────
//
// All the visual math is code-diff's: it aligns the two spans into rows
// (`diffLines`) and resolves the model's semantic links into drawn lanes with
// marks and twins (`resolveLanes`). This module only arranges the result into the
// columns/items code-diff renders — it never computes a range or pairs a row.

import { diffLines, resolveLanes } from "@md-code/sections/default/data-display/CodeDiff/model/index.js";
import type {
	LegacyColumn,
	LegacyItem,
	LineRow,
	MemberLink,
	Ribbon,
} from "@md-code/sections/default/data-display/CodeDiff/model/index.js";
import { marksFor } from "@md-code/sections/default/report/model/pair/marks.js";
import { flatten, spanOf, textOf } from "@md-code/sections/default/report/model/pair/text.js";
import type { ReportPair } from "@md-code/sections/default/report/model/types.js";

/** One column of items: only the rows that carry a cell in this column. */
const columnOf = (
	rows: readonly LineRow[],
	lanes: readonly Ribbon[],
	index: number,
	path: string | undefined,
	parentLine: number | string | undefined,
	blockParent: boolean,
): LegacyColumn => {
	const items: LegacyItem[] = [];
	for (const row of rows) {
		const cell = row.cells[index];
		if (!cell) continue;
		const id = String(cell.no);
		items.push({
			id,
			plate: id,
			text: textOf(cell),
			// `blockParent` marks the entity's declaration line. Only the domains that
			// group a body use it; the others pass no option and their items carry no
			// such field at all (the payload they hand over stays exactly as before).
			...(blockParent ? { blockParent: parentLine != null && id === String(parentLine) } : {}),
			marks: marksFor(lanes, String(index), id),
		});
	}

	return {
		id: String(index),
		mirrored: index >= 1,
		path,
		items,
	};
};

/** Everything one pair needs to be drawn: the aligned rows, the lanes, the columns. */
export interface PairBoard {
	readonly rows: readonly LineRow[];
	readonly connections: readonly Ribbon[];
	readonly columns: readonly LegacyColumn[];
}

export interface PairBoardOptions {
	/**
	 * Whether a column marks its entity's declaration line (`blockParent`). Only
	 * the entity domains do; the component one never did, and its board must keep
	 * handing over exactly what it handed over before.
	 */
	readonly blockParent?: boolean;
}

/**
 * Build everything code-diff needs for one pair and one selected signal:
 * the aligned rows, the resolved lanes (connections), and the two columns.
 *
 * Rows carry NO background tint: ribbons and word marks show the comparison, not
 * a wash.
 */
export const buildPairBoard = (pair: ReportPair, signal: string, options?: PairBoardOptions): PairBoard => {
	const { rows } = diffLines(spanOf(pair.left), spanOf(pair.right));
	const flat = flatten(rows);
	const columns = ["0", "1"];
	const links: readonly MemberLink[] = pair.links?.[signal] ?? [];
	const lanes = resolveLanes(flat, columns, links);
	const paths = pair.columns ?? [{}, {}];
	const blockParent = options?.blockParent === true;

	return {
		rows,
		connections: lanes,
		columns: [
			columnOf(flat, lanes, 0, paths[0]?.path, pair.left?.startLine, blockParent),
			columnOf(flat, lanes, 1, paths[1]?.path, pair.right?.startLine, blockParent),
		],
	};
};
