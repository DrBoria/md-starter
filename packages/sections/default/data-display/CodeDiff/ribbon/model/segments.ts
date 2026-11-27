import { normRowText, pairText, lineNumberOf, uniqueSortedLines, stepOfLine } from "./text.js";
import type { RowTexts } from "./text.js";
export interface SegmentPair {
	readonly left: number | string | { line?: number | string } | null;
	readonly right: number | string | { line?: number | string } | null;
}
export interface Segment {
	readonly left: readonly string[];
	readonly right: readonly string[];
}

/** The ONE pairing rule, expressed as segments: adjacent SAME-TEXT pairs glue
 *  into one segment; a text change (or a gap) starts a new segment. Blind to
 *  what the rows mean — any array of pairs naming a line per side. */
export const segmentPairs = (
	pairs: readonly SegmentPair[],
	hidden: { readonly left?: ReadonlySet<number>; readonly right?: ReadonlySet<number> } = {},
	texts?: RowTexts,
): Segment[] => {
	const ordered = (pairs ?? [])
		.map((pair) => ({
			left: lineNumberOf(pair?.left),
			right: lineNumberOf(pair?.right),
			text: pairText(lineNumberOf(pair?.left), lineNumberOf(pair?.right), texts),
		}))
		.filter(
			(pair): pair is { left: number; right: number; text: string | null } => pair.left !== null && pair.right !== null,
		)
		.sort((a, b) => a.left - b.left || a.right - b.right);
	const segments: { left: number[]; right: number[] }[] = [];
	let current: { left: number[]; right: number[] } | null = null;
	let currentText: string | null = null;
	let lastLeft: number | null = null;
	let lastRight: number | null = null;
	for (const pair of ordered) {
		const leftStep = stepOfLine(lastLeft, pair.left, hidden.left);
		const rightStep = stepOfLine(lastRight, pair.right, hidden.right);
		const adjacent =
			current !== null &&
			leftStep !== null &&
			leftStep >= 0 &&
			leftStep <= 1 &&
			rightStep !== null &&
			rightStep >= 0 &&
			rightStep <= 1;
		const sameText = texts === undefined || (pair.text !== null && pair.text === currentText);
		if (adjacent && sameText) {
			current!.left.push(pair.left);
			current!.right.push(pair.right);
		} else {
			current = { left: [pair.left], right: [pair.right] };
			currentText = pair.text;
			segments.push(current);
		}
		lastLeft = pair.left;
		lastRight = pair.right;
	}
	return segments.map((segment) => ({
		left: uniqueSortedLines(segment.left),
		right: uniqueSortedLines(segment.right),
	}));
};

/** Pair two LINE LISTS by TEXT IDENTITY: the k-th occurrence of a given text on
 *  the left pairs with the k-th on the right. A row with no same-text twin is
 *  never paired — position is never a pairing rule. Ready for `segmentPairs`. */
export const pairLinesByText = (
	leftLines: readonly (number | string)[] | undefined,
	rightLines: readonly (number | string)[] | undefined,
	texts: RowTexts,
): { left: number; right: number }[] => {
	const group = (lines: readonly (number | string)[] | undefined, column: 0 | 1): Map<string, number[]> => {
		const byText = new Map<string, number[]>();
		for (const line of [...(lines ?? [])]
			.map(Number)
			.filter((value) => Number.isFinite(value))
			.sort((a, b) => a - b)) {
			const text = normRowText(texts[column]?.get(String(line)) ?? "");
			if (text === "") continue;
			const list = byText.get(text) ?? [];
			list.push(line);
			byText.set(text, list);
		}
		return byText;
	};
	const leftGroups = group(leftLines, 0);
	const rightGroups = group(rightLines, 1);
	const pairs: { left: number; right: number }[] = [];
	for (const [text, lefts] of leftGroups) {
		const rights = rightGroups.get(text);
		if (!rights) continue;
		const count = Math.min(lefts.length, rights.length);
		for (let at = 0; at < count; at += 1) pairs.push({ left: lefts[at]!, right: rights[at]! });
	}
	return pairs;
};
