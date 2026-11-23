// WHERE the text of a box goes and how tall the block is — ONE arithmetic,
// shared by the layout (which sizes the box) and the renderer (which draws the
// lines), and ONE rhythm: every line is 12px below the one above it, whatever it
// is — the title, a listed line, `+N more`, a `↻` badge. Two copies of this
// arithmetic is how a badge ended up printed on the line above it.

import type { GraphNode } from "./types";

// Sized so four columns fit a normal side panel; the canvas scales to the
// panel width, so nothing is ever cut in half at the edge.
export const COL = { width: 200, gapX: 92, row: 70, gapY: 46 };

export const LINE = 12;

// The text block's line positions and total height.
type TextFlow = { nameY: number; lineYs: number[]; overflowY: number | null; labelY: number | null; badgeYs: number[]; height: number };

const lineY = (i: number): number => 16 + i * LINE;

// The listed lines and the `+N more` line (on the NEXT line of the same rhythm).
const lineLines = (lines: number): { lineYs: number[]; overflowY: number | null; shown: number } => {
	const shown = Math.min(lines, 3);
	const lineYs: number[] = [];
	for (let i = 0; i < shown; i += 1) lineYs.push(lineY(1 + i));
	const overflowY = lines > 3 ? lineY(1 + shown) : null;
	return { lineYs, overflowY, shown };
};

// How many text lines the block has: the list (plus overflow), or the one
// description line, or none.
const textLineCount = (lines: number, shown: number, labelY: number | null): number => {
	if (lines) return shown + (lines > 3 ? 1 : 0);
	return labelY != null ? 1 : 0;
};

// The self-relation badge lines, one per loop, below the text block.
const badgeLines = (loops: number, textLines: number): number[] =>
	Array.from({ length: loops }, (_, i) => lineY(1 + textLines + i));

// The description line a list-less box may carry (its `detail`, or the caller's
// own subline label).
const sublineOf = (node: GraphNode | null | undefined, lines: number, label: string | null): number | null => {
	const subline = label ?? node?.detail ?? null;
	return !lines && subline ? lineY(1) : null;
};

export const textFlow = (node: GraphNode | null | undefined, loops = 0, label: string | null = null): TextFlow => {
	const lines = node?.lines?.length ?? 0;
	const { lineYs, overflowY, shown } = lineLines(lines);
	const labelY = sublineOf(node, lines, label);
	const badgeYs = badgeLines(loops, textLineCount(lines, shown, labelY));
	const last = badgeYs.length ? badgeYs[badgeYs.length - 1] : lineY(textLineCount(lines, shown, labelY));
	return { nameY: lineY(0), lineYs, overflowY, labelY, badgeYs, height: last + 8 };
};

export type { TextFlow };
