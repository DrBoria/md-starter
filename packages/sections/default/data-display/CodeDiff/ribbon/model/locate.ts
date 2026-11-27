import type { RibbonTextAnchor } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";
import type { MarkRow } from "./types.js";
import { cellText } from "./text.js";
// `\b` in a JS regex is ASCII-word based (`\w` = [A-Za-z0-9_]): a boundary holds at
// a position when exactly one of the two neighbouring characters is a word
// character (nothing outside the string is one). Stated once, here, so finding a
// name never needs a pattern assembled from data.
const WORD_CHAR_RE = /[A-Za-z0-9_]/;

const isWordAt = (text: string, index: number): boolean => {
	const char = text.charAt(index);
	return char !== "" && WORD_CHAR_RE.test(char);
};

const isBoundaryAt = (text: string, index: number): boolean => isWordAt(text, index - 1) !== isWordAt(text, index);

export const rangeOf = (text: string, name: string): { from: number; to: number } | null => {
	if (!name) return null;
	// The first occurrence of the name that sits on a word boundary — the match
	// `\b<name>\b` finds, with no regex built from the name.
	for (let at = text.indexOf(name); at !== -1; at = text.indexOf(name, at + 1)) {
		if (isBoundaryAt(text, at) && isBoundaryAt(text, at + name.length)) return { from: at, to: at + name.length };
	}
	return null;
};

/** A located range: an anchor's text coordinates, before its column is known. */
export type Located = Pick<RibbonTextAnchor, "line" | "from" | "to">;

export interface LocateArgs {
	readonly rows: readonly MarkRow[];
	readonly column: number;
	readonly name: string;
	readonly predicate?: (text: string) => boolean;
	readonly line?: number;
	/** Exact span on `line`, when the caller already resolved it upstream. Both
	 *  must be present for the span to be honoured; an invalid span falls back
	 *  to the name search. */
	readonly from?: number;
	readonly to?: number;
}

/** The caller's explicit span, validated against the cell's text. A span is
 *  usable when `0 <= from < to <= text.length`; anything else is no span. */
const explicitSpan = (args: LocateArgs, text: string, line: string): Located | null => {
	const { from, to } = args;
	if (from === undefined || to === undefined) return null;
	if (!Number.isInteger(from) || !Number.isInteger(to)) return null;
	if (from < 0 || from >= to || to > text.length) return null;
	return { line, from, to };
};

/** The range a name occupies in ONE row's cell, if the row admits it. An
 *  explicit caller span WINS (the caller already knows where the value sits);
 *  only when it is absent (or invalid) do we search the name in the text. */
const locatedIn = (row: MarkRow, args: LocateArgs): Located | null => {
	const cell = row.cells[args.column];
	if (!cell || cell.no == null) return null;
	const text = cellText(cell);
	if (args.predicate && !args.predicate(text)) return null;
	const line = String(cell.no);
	if (args.from !== undefined && args.to !== undefined) {
		// A span belongs to the line it was resolved on; other rows cannot use it.
		if (args.line != null && line !== String(args.line)) return null;
		const span = explicitSpan(args, text, line);
		if (span !== null) return span;
	}
	const range = rangeOf(text, args.name);
	if (!range) return null;
	return { line, from: range.from, to: range.to };
};

/** The range a name occupies in one column's rows; the asked line wins. */
export const locate = (args: LocateArgs): Located | null => {
	let fallback: Located | null = null;
	const visit = (list: readonly MarkRow[]): Located | null => {
		for (const row of list) {
			if (row.type === "fold") {
				const nested = row.rows ? visit(row.rows) : null;
				if (nested) return nested;
				continue;
			}
			const found = locatedIn(row, args);
			if (found === null) continue;
			if (args.line != null && found.line === String(args.line)) return found;
			fallback ??= found;
		}
		return null;
	};
	return visit(args.rows) ?? fallback;
};
