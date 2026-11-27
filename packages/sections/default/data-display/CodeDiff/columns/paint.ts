import type { Column } from "./types.js";
import type {
	Row,
	RowTextSpan,
	TextRangeHighlight,
	Token,
} from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import type { BoardProps } from "@md-code/sections/default/data-display/CodeDiff/board/types.js";
import { buildSpans } from "@md-code/sections/default/data-display/CodeDiff/rows/paint.js";
import type { ThemeInterface, ThemeStatusKeys } from "@md/styles/types";

/**
 * The pure view-model of one row: which spans to draw, which paint its marks
 * use, which ink its explanation uses. No React, no events — ColumnRow
 * renders exactly what this decides. Every colour is read from the nearest
 * `@md` contract theme's `colors.status` map (README §3.4): a row's `paint` is
 * its status `paint` (else the zone's `highlighted`), and an explanation's ink
 * is its status `content` (absent → the styled `dim` chrome fallback).
 */
export interface RowView {
	readonly spans: readonly RowTextSpan[];
	readonly paint: string | undefined;
	readonly explanationInk: string | undefined;
}

export interface RowViewArgs {
	readonly row: Row;
	readonly column: Column;
	readonly focus: readonly TextRangeHighlight[];
	readonly theme: ThemeInterface;
	/** Data tone key → theme `colors.status` key (identity when omitted). */
	readonly tones: Readonly<Record<string, ThemeStatusKeys>>;
	readonly tokenize: BoardProps["tokenize"];
}

/** The row's text spans: explicit spans win; else tokens + marks + focus. */
const spansOf = (
	row: Row,
	column: Column,
	focus: readonly TextRangeHighlight[],
	tokenize: BoardProps["tokenize"],
): readonly RowTextSpan[] => {
	if (row.spans !== undefined) return row.spans;
	if (row.text === undefined) return [{ text: String(row.id) }];
	// WORD-NARROWING: a hot chain paints ONLY its own ranges. When a focus is
	// present it REPLACES the row's standing marks rather than adding to them —
	// hovering one word must never light its sibling marks on the same row.
	const marks = focus.length === 0 ? (row.marks ?? []) : focus;
	const tokens: readonly Token[] = tokenize?.(row.text, column.id) ?? [{ text: row.text }];
	return buildSpans(row.text, tokens, marks);
};

export const rowViewOf = ({ row, column, focus, theme, tones, tokenize }: RowViewArgs): RowView => {
	const statusOf = (key: string): { readonly content: string; readonly paint?: string } | undefined =>
		theme.colors.status?.[tones[key] ?? key];
	const explanationTone = row.explanation?.tone ?? row.tone;
	return {
		spans: spansOf(row, column, focus, tokenize),
		paint: row.tone === undefined ? undefined : (statusOf(row.tone)?.paint ?? theme.colors.highlighted),
		explanationInk: explanationTone === undefined ? undefined : statusOf(explanationTone)?.content,
	};
};
