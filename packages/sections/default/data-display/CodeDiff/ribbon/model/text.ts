import type { MarkCell } from "./types.js";
export const cellText = (cell: MarkCell | null | undefined): string => {
	if (cell == null) return "";
	if (cell.words) return cell.words.map((word) => word.text).join("");
	return cell.text ?? "";
};

// ── THE ONE PAIRING LAW (gluing) ──────────────────────────────────────────
//
// The SINGLE place the gluing rule lives. A consumer feeds FACTS (which entities
// correspond and where their ends sit); THIS owner decides how those facts group
// into lanes. Two rows correspond IF AND ONLY IF their TEXT is the same
// (whitespace-normalized); adjacent corresponding rows glue into one segment,
// different-text rows NEVER glue — not even when both happen to be adjacent on
// screen, nor when they share a category. Positional k-th↔k-th zipping is
// forbidden as a pairing rule.

/** Whitespace-normalized row text: the ONE thing two rows correspond on. */
export const normRowText = (text: unknown): string =>
	String(text ?? "")
		.replace(/\s+/g, " ")
		.trim();

/** Row-text knowledge per column: index → line → normalized text. The data the
 *  pairing/gluing law reads. */
export type RowTexts = readonly ReadonlyMap<string, string>[];

/** The normalized text a pair is about, or null when the two rows differ. */
export const pairText = (left: number | null, right: number | null, texts: RowTexts | undefined): string | null => {
	if (texts === undefined) return null;
	const lt = normRowText(texts[0]?.get(String(left)) ?? "");
	const rt = normRowText(texts[1]?.get(String(right)) ?? "");
	return lt !== "" && lt === rt ? lt : null;
};

const lineNumberOf = (side: unknown): number | null => {
	const raw = side !== null && typeof side === "object" ? (side as { line?: unknown }).line : side;
	const value = Number(raw);
	return Number.isFinite(value) ? value : null;
};

const uniqueSortedLines = (lines: readonly (number | string)[]): string[] =>
	[...new Set(lines.filter((line) => line !== null && line !== undefined))]
		.sort((a, b) => Number(a) - Number(b))
		.map(String);

const stepOfLine = (previous: number | null, line: number, hidden?: ReadonlySet<number>): number | null => {
	if (previous === null) return null;
	const delta = line - previous;
	if (delta < 0) return delta;
	if (delta <= 1) return delta;
	for (let at = previous + 1; at < line; at += 1) if (!hidden?.has(at)) return delta;
	return 1;
};
export { lineNumberOf, uniqueSortedLines, stepOfLine };
