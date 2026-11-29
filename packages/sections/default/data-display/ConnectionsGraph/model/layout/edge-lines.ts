// WHAT IS WRITTEN ON AN ARROW, line by line: one kind per line (a merged pair
// carries several), then HOW the same relation may occur another way — the
// edge's `via` mechanisms. The prefix is part of the TEXT, not of the renderer:
// the pill's width is measured from these strings, and a label the layout thinks
// is narrower than it is drawn is exactly how a pill ends up on top of an arrow.

import type { GraphEdge } from "./types";

// A relation seen in N places says so on its own line: the number is part of the
// TEXT, so the pill is measured with it and never clips it. A relation nobody saw
// (a declared-only rule) carries no number at all — never "×0".
const withCount = (kind: string, count: number | undefined): string =>
	typeof count === "number" && count > 0 ? `${kind} ×${count}` : kind;

export const edgeLines = (edge: GraphEdge): { kinds: string[]; via: string[] } => {
	const kinds = (edge.kinds ?? [edge.kind]).map(String).map((k) => withCount(k, edge.count));
	const via = edge.via ?? [];
	if (!via.length) return { kinds, via: [] };
	const out: string[] = [];
	for (let i = 0; i < via.length; i += 3) {
		const chunk = via.slice(i, i + 3).join(", ");
		out.push(i === 0 ? `via ${chunk}` : chunk);
	}
	return { kinds, via: out };
};

// The width of one glyph and one text line — the pill geometry every label
// (an arrow's own lines and a ribbon's one pill) is measured with.
export const CHAR_W = 5.4;
export const LINE_H = 11;
const labelWidth = (text: string): number => String(text ?? "").length * CHAR_W + 10;

// The widest line decides the pill's width; the number of lines its height.
export const pillSize = (edge: GraphEdge): { w: number; h: number; count: number } => {
	const { kinds, via } = edgeLines(edge);
	const lines = [...kinds, ...via];
	return { w: Math.max(...lines.map(labelWidth)), h: lines.length * LINE_H + 2, count: lines.length };
};
