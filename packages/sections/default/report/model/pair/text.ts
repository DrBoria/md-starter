// ── THE TEXT OF A PAIR ──────────────────────────────────────────────────────
//
// What one side of one row says, and how a pair's rows are laid out for the
// board. Pure: no colour, no React, no knowledge of what a lane is.

import type { LineRow, Span } from "@md-code/sections/default/data-display/CodeDiff/model/index.js";

/**
 * The text one side of a row holds: a word list when the engine split it, else
 * the line. Joining the words is not a search — the split IS the line.
 */
export const textOf = (
	side: { readonly text?: string; readonly words?: readonly { readonly text: string }[] } | null | undefined,
): string =>
	side?.words ? side.words.map((word) => word.text).join("") : (side?.text ?? "");

/** The rows the board aligns, as a plain span of text per side. */
export const spanOf = (
	side: { readonly startLine?: number; readonly lines?: readonly string[] } | undefined,
): Span => ({
	startLine: side?.startLine ?? 0,
	lines: side?.lines ?? [],
});

/**
 * Flatten folded runs so a lane can name any row, then keep the fold structure
 * for the renderer (a fold row carries its hidden rows).
 */
export const flatten = (rows: readonly LineRow[]): LineRow[] => {
	const out: LineRow[] = [];
	for (const row of rows) {
		if (row.type === "fold" && row.rows) out.push(...flatten(row.rows));
		else out.push(row);
	}

	return out;
};
