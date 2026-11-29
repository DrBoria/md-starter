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

// How many lines the TITLE may take before it is cut at a boundary: the box
// grows by `LINE` per extra title line, so a long path is READ, not amputated.
export const NAME_LINES = 3;

// The title's own type: its size and the corner room a count reserves.
const NAME_SIZE = 10.5;
const COUNT_RESERVED = 26;

// The text block's line positions and total height.
type TextFlow = {
	nameY: number;
	nameLines: string[];
	nameYs: number[];
	lineYs: number[];
	overflowY: number | null;
	labelY: number | null;
	badgeYs: number[];
	height: number;
};

const lineY = (i: number): number => 16 + i * LINE;

// The character budget of ONE line at `size` px inside the box, less the room a
// count takes in the corner. Monospace hairline arithmetic (~0.6em per glyph) —
// the renderer and the layout both measure with it, so a line can never be wider
// on screen than it is in the arithmetic.
export const budgetOf = (size: number, reserved = 0): number =>
	Math.max(4, Math.floor((COL.width - 12 - reserved) / (size * 0.6)));

// The break opportunities of a label: a path separator or a space stays WITH the
// piece on its right (so `/routes` reads as a path continuation and `a b` keeps
// its gap), which lets the wrapped lines be the text itself, only re-cut.
const tokensOf = (text: string): string[] => text.split(/(?=[/\\ ])/).filter((t) => t.length > 0);

// One line as text. A line that starts on a break opportunity starts with the
// separator itself: a leading GAP is the break, so it is not part of the line.
const joinLine = (line: readonly string[]): string => line.join("").replace(/^\s+/, "");

// One token wider than the whole line (`overflow-wrap: anywhere`): slices from
// its head, in order.
const chunksOf = (token: string, budget: number): string[] => {
	const out: string[] = [];
	for (let i = 0; i < token.length; i += budget) out.push(token.slice(i, i + budget));
	return out;
};

// Fill the lines from the TAIL: the last segment (the file/folder the node names)
// is the part a reader needs, so it is placed first and the path grows leftwards.
// Every line is a list of whole tokens; a single oversized token is chunked.
const fillFromTail = (tokens: readonly string[], budget: number): string[][] => {
	const lines: string[][] = [];
	let current: string[] = [];
	for (let i = tokens.length - 1; i >= 0; i -= 1) {
		const token = tokens[i];
		if ([token, ...current].join("").length <= budget) {
			current.unshift(token);
			continue;
		}
		if (current.length) {
			lines.unshift(current);
			current = [];
		}
		if (token.length > budget) {
			const chunks = chunksOf(token, budget);
			for (let k = chunks.length - 1; k > 0; k -= 1) lines.unshift([chunks[k]]);
			current = [chunks[0]];
		} else current = [token];
	}
	if (current.length) lines.unshift(current);
	return lines;
};

// Wrap a label into at most `maxLines` lines of at most `budget` characters,
// never cutting a segment in the middle. When the path is longer than the budget
// can show, the DROPPED end is the leftmost one (the repository root, the least
// informative part) and it is marked with `…`.
export const wrapText = (text: string | null | undefined, budget: number, maxLines = NAME_LINES): string[] => {
	const s = String(text ?? "");
	const width = Math.max(4, Math.floor(budget));
	if (!s) return [];
	if (s.length <= width) return [s];
	const lines = fillFromTail(tokensOf(s), width);
	if (lines.length <= maxLines) return lines.map(joinLine);
	const kept = lines.slice(lines.length - maxLines);
	const head = kept[0];
	while (head.length > 1 && `…${joinLine(head)}`.length > width) head.shift();
	const headText = `…${joinLine(head)}`;
	kept[0] = [headText.length > width ? `…${headText.slice(headText.length - (width - 1))}` : headText];
	return kept.map(joinLine);
};

// The title's lines: the node's own label, wrapped inside the box at the title's
// size. The count's corner room is reserved, so the count never sits on the text.
export const titleLines = (node: GraphNode | null | undefined): string[] => {
	const lines = wrapText(node?.label, budgetOf(NAME_SIZE, node?.count ? COUNT_RESERVED : 0), NAME_LINES);
	return lines.length ? lines : [""];
};

// The listed lines and the `+N more` line (on the NEXT line of the same rhythm).
const lineLines = (
	lines: number,
	base: number,
	all = false,
): { lineYs: number[]; overflowY: number | null; shown: number } => {
	const shown = all ? lines : Math.min(lines, 3);
	const lineYs: number[] = [];
	for (let i = 0; i < shown; i += 1) lineYs.push(lineY(base + i));
	const overflowY = !all && lines > 3 ? lineY(base + shown) : null;
	return { lineYs, overflowY, shown };
};

// How many text lines the block has: the list (plus overflow), or the one
// description line, or none.
const textLineCount = (lines: number, shown: number, labelY: number | null): number => {
	if (lines) return shown + (lines > 3 && shown < lines ? 1 : 0);
	return labelY != null ? 1 : 0;
};

// The self-relation badge lines, one per loop, below the text block.
const badgeLines = (loops: number, textLines: number, base: number): number[] =>
	Array.from({ length: loops }, (_, i) => lineY(base + textLines + i));

// The description line a list-less box may carry (its `detail`, or the caller's
// own subline label).
const sublineOf = (
	node: GraphNode | null | undefined,
	lines: number,
	label: string | null,
	base: number,
): number | null => {
	const subline = label ?? node?.detail ?? null;
	return !lines && subline ? lineY(base) : null;
};

export const textFlow = (node: GraphNode | null | undefined, loops = 0, label: string | null = null): TextFlow => {
	const nameLines = titleLines(node);
	// Everything below the title starts after the title's OWN lines: a wrapped
	// title pushes the list down, it never shares its line with it.
	const base = nameLines.length;
	const lines = node?.lines?.length ?? 0;
	const { lineYs, overflowY, shown } = lineLines(lines, base, node?.allLines === true);
	const labelY = sublineOf(node, lines, label, base);
	const badgeYs = badgeLines(loops, textLineCount(lines, shown, labelY), base);
	const last = badgeYs.length ? badgeYs[badgeYs.length - 1] : lineY(base + textLineCount(lines, shown, labelY));
	return {
		nameY: lineY(0),
		nameLines,
		nameYs: nameLines.map((_, i) => lineY(i)),
		lineYs,
		overflowY,
		labelY,
		badgeYs,
		height: last + 8,
	};
};

export type { TextFlow };
