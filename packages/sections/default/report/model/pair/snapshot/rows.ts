// ── THE FIVE-COLUMN SNAPSHOT SHAPE: ROWS AND COLUMNS ───────────────────────
//
// Structure, Accessibility and Styles are five-column screens, exactly like the
// utils AST tab:
//
//   0 code · 1 snapshot · 2 match · 3 snapshot · 4 code
//
// Columns 1 and 3 are NOT the source: they are what the framework BUILDS from the
// component. The code columns of this board list the ALIGNED source rows, so a
// snapshot row sits beside the line that produced it. Everything here is
// arrangement: no affinity, no alignment, no colour.

import { diffLines, locate, rangeOf } from "@md-code/sections/default/data-display/CodeDiff/model/index.js";
import type { LineRow } from "@md-code/sections/default/data-display/CodeDiff/model/index.js";
import type {
	PaintedColumn,
	PaintedItem,
	PaintedMark,
} from "@md-code/sections/default/report/model/pair/marks.js";
import { flatten, spanOf, textOf } from "@md-code/sections/default/report/model/pair/text.js";
import type { PairRange, ReportPair, ReportSnapshotRow } from "@md-code/sections/default/report/model/types.js";

/** A mark that knows WHICH line it sits on (the index below is built from these). */
export interface LineMark extends PaintedMark {
	line: string;
}

/** Where the marks of each painted code row live: `column\0line` → ranges. */
export type MarksByLine = Map<string, PaintedMark[]>;

/** The aligned source rows, as plain cells — the material the code columns list. */
export const codeRowsOf = (pair: ReportPair | null | undefined): LineRow[] =>
	flatten(diffLines(spanOf(pair?.left ?? {}), spanOf(pair?.right ?? {})).rows);

/** Add a mark to the per-line index the code columns paint from. */
export const pushMark = (index: MarksByLine, column: string, mark: LineMark | null): void => {
	if (!mark) return;
	const key = `${column}\u0000${mark.line}`;
	index.set(key, [...(index.get(key) ?? []), { from: mark.from, to: mark.to }]);
};

/** One CODE column: its own lines, painted with the ranges the lanes name. */
export const codeColumnOf = (
	rows: readonly LineRow[],
	side: 0 | 1,
	id: string,
	path: string | undefined,
	marksByLine: MarksByLine,
): PaintedColumn => ({
	id,
	kind: "items",
	mirrored: side === 1,
	ratio: 2,
	path,
	items: rows.flatMap((row): PaintedItem[] => {
		const cell = row.cells?.[side];
		if (!cell) return [];
		const line = String(cell.no);

		return [{ id: line, plate: line, text: textOf(cell), marks: marksByLine.get(`${id}\u0000${line}`) ?? [] }];
	}),
});

/**
 * The character range of a NAME inside a code line, or `null`. The view computes the
 * range; the model only named the line and the word. The anchor is the ROOT usage
 * name (`Button`, `Input`) on the line the parser reported — never a deep library
 * name (`Loader`) that is not written in this file.
 */
export const codeMark = (
	rows: readonly LineRow[],
	side: 0 | 1,
	row: ReportSnapshotRow,
): LineMark | null => {
	const line = row.codeLine ?? row.line;
	const name = row.codeName ?? row.via ?? row.tag;
	if (!line || !name) return null;
	const at = locate({ rows, column: side, name, line: Number(line) });

	return at === null ? null : { line: at.line, from: at.from, to: at.to };
};

/**
 * Pair the marks of two columns inside one lane, so hovering either lights both.
 * Every piece of a lane must twin with its counterpart, or half the duplicate stays
 * dark.
 */
export const twinsOf = <T extends PairRange>(marks: T[], left: string, right: string): void => {
	const lm = marks.find((mark) => mark.column === left);
	const rm = marks.find((mark) => mark.column === right);
	if (!lm || !rm) return;
	lm.twin = { column: right, line: rm.line, from: rm.from, to: rm.to };
	rm.twin = { column: left, line: lm.line, from: lm.from, to: lm.to };
};

/** The range of a word inside a painted row's own text. */
export const wordRangeOf = (text: string, word: string | null | undefined): PaintedMark | null => {
	if (!word) return null;
	const range = rangeOf(text, String(word));

	return range === null ? null : { from: range.from, to: range.to };
};

/**
 * The snapshot column: one row per node, capped so it scrolls beside its code.
 * `indent` draws the tree, `blockParent` marks a row that heads its own group, and a
 * mark stands on the tag word so every piece of a lane is highlighted even before
 * the pointer arrives.
 */
export const snapshotColumnOf = (
	rows: readonly ReportSnapshotRow[],
	id: string,
	mirrored: boolean,
	parentIds?: ReadonlySet<string>,
): PaintedColumn => ({
	id,
	kind: "items",
	mirrored,
	ratio: 1,
	cap: true,
	items: rows.map((row) => ({
		id: row.id,
		text: row.text,
		line: row.line ?? undefined,
		indent: row.depth ?? 0,
		blockParent: parentIds?.has(row.id) === true,
		marks: [wordRangeOf(row.text, row.tag)].filter((mark): mark is PaintedMark => mark !== null),
	})),
});

/**
 * A column of painted rows that are not snapshot nodes: the comparison word of each
 * row is named by `label`, so the model marks it without knowing what it means.
 */
export const matchColumnOf = (
	items: readonly { id: string; text: string; line?: string | null; indent?: number; blockParent?: boolean; label?: string | null }[],
	id = "2",
	mirrored = false,
): PaintedColumn => ({
	id,
	kind: "items",
	mirrored,
	ratio: 1,
	items: items.map((item) => ({
		id: item.id,
		text: item.text,
		line: item.line ?? undefined,
		indent: item.indent ?? 0,
		...(item.blockParent === true ? { blockParent: true } : {}),
		marks: [wordRangeOf(item.text, item.label)].filter((mark): mark is PaintedMark => mark !== null),
	})),
});
