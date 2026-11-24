/**
 * ── RIBBON MODEL HELPERS ───────────────────────────────────────────────────
 *
 * Pure display math the owner's domain uses to turn semantic facts into ribbons:
 * locate a name in the rows, pair each range with its duplicate, resolve links
 * into ribbons, and group consecutive rows into one ribbon. No DOM, no colour.
 */
import type { Ribbon, RibbonEnd, RibbonTextAnchor } from "./types.js";
import { oneSidedGap, placedIn } from "./gap.js";
import type { LineCell, LineRow } from "@md-code/sections/default/data-display/CodeDiff/rows/diff.js";

/** One row/cell as mark resolution needs it: the comparison's own row shape,
 *  widened only where a fold may nest rows. */
export type MarkCell = Omit<LineCell, "no"> & { readonly no: number | string };
export type MarkRow = Omit<LineRow, "cells" | "rows"> & {
	readonly cells: readonly (MarkCell | null)[];
	readonly rows?: readonly MarkRow[];
};
export interface MemberLinkEnd {
	readonly name: string;
	readonly key?: string;
	readonly line?: number;
	/** Exact character span of the value inside the line's text, when the caller
	 *  already knows it (e.g. a value anchor after the key's colon). Honoured
	 *  as-is instead of re-searching the first `\bname\b` occurrence. */
	readonly from?: number;
	readonly to?: number;
}
export interface MemberLink {
	readonly connectionId: string;
	readonly label?: string;
	readonly tone?: string;
	readonly leftColumn: string;
	readonly rightColumn: string;
	/** Null when the member does not exist on that side (one-sided link). */
	readonly left: MemberLinkEnd | null;
	readonly right: MemberLinkEnd | null;
}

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
export const normRowText = (text: unknown): string => String(text ?? "").replace(/\s+/g, " ").trim();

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
	[...new Set(lines.filter((line) => line !== null && line !== undefined))].sort((a, b) => Number(a) - Number(b)).map(String);

const stepOfLine = (previous: number | null, line: number, hidden?: ReadonlySet<number>): number | null => {
	if (previous === null) return null;
	const delta = line - previous;
	if (delta < 0) return delta;
	if (delta <= 1) return delta;
	for (let at = previous + 1; at < line; at += 1) if (!hidden?.has(at)) return delta;
	return 1;
};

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
		.map((pair) => ({ left: lineNumberOf(pair?.left), right: lineNumberOf(pair?.right), text: pairText(lineNumberOf(pair?.left), lineNumberOf(pair?.right), texts) }))
		.filter((pair): pair is { left: number; right: number; text: string | null } => pair.left !== null && pair.right !== null)
		.sort((a, b) => a.left - b.left || a.right - b.right);
	const segments: { left: number[]; right: number[] }[] = [];
	let current: { left: number[]; right: number[] } | null = null;
	let currentText: string | null = null;
	let lastLeft: number | null = null;
	let lastRight: number | null = null;
	for (const pair of ordered) {
		const leftStep = stepOfLine(lastLeft, pair.left, hidden.left);
		const rightStep = stepOfLine(lastRight, pair.right, hidden.right);
		const adjacent = current !== null && leftStep !== null && leftStep >= 0 && leftStep <= 1 && rightStep !== null && rightStep >= 0 && rightStep <= 1;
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
	return segments.map((segment) => ({ left: uniqueSortedLines(segment.left), right: uniqueSortedLines(segment.right) }));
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
		for (const line of [...(lines ?? [])].map(Number).filter((value) => Number.isFinite(value)).sort((a, b) => a - b)) {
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

export const rangeOf = (text: string, name: string): { from: number; to: number } | null => {
	if (!name) return null;
	const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	const match = new RegExp(`\\b${escaped}\\b`).exec(text);
	if (!match) return null;
	return { from: match.index, to: match.index + name.length };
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

/** A mark carrying the identity the model gave it, before duplicates resolve.
 *  `duplicate` is mutable here: pairing writes the twin into the mark itself. */
export interface KeyedMark extends Omit<RibbonTextAnchor, "duplicate"> {
	readonly name: string;
	readonly key?: string;
	duplicate?: { column: string; line: string; from: number; to: number };
}

const dupOf = (mark: RibbonTextAnchor): { column: string; line: string; from: number; to: number } => ({ column: mark.column, line: mark.line, from: mark.from, to: mark.to });

/** Pair the k-th occurrence on one side with the k-th on the other, for one group. */
const pairSides = (group: readonly KeyedMark[]): void => {
	const sides = new Map<string, KeyedMark[]>();
	for (const mark of group) {
		const list = sides.get(mark.column) ?? [];
		list.push(mark);
		sides.set(mark.column, list);
	}
	const [first, second] = [...sides.values()];
	if (first === undefined || second === undefined) return;
	for (let index = 0; index < Math.min(first.length, second.length); index += 1) {
		const a = first[index];
		const b = second[index];
		if (!a || !b) continue;
		a.duplicate = dupOf(b);
		b.duplicate = dupOf(a);
	}
};

const groupBy = (marks: readonly KeyedMark[], keyOf: (mark: KeyedMark) => string): Map<string, KeyedMark[]> => {
	const groups = new Map<string, KeyedMark[]>();
	for (const mark of marks) {
		const key = keyOf(mark);
		const list = groups.get(key) ?? [];
		list.push(mark);
		groups.set(key, list);
	}
	return groups;
};

/** Resolve duplicates: by KEY first (identity), then by NAME for what is left. */
export const pairTwins = (marks: readonly KeyedMark[]): RibbonTextAnchor[] => {
	for (const group of groupBy(marks, (m) => m.key ?? m.name).values()) pairSides(group);
	const unpaired = marks.filter((m) => m.duplicate === undefined);
	for (const group of groupBy(unpaired, (m) => m.name).values()) pairSides(group);
	return marks.map(({ column, line, from, to, duplicate }) => (duplicate === undefined ? { column, line, from, to } : { column, line, from, to, duplicate }));
};

const columnIndex = (columns: readonly string[], id: string): number => {
	const index = columns.indexOf(id);
	return index === -1 ? 0 : index;
};

/** One link's located ends, as keyed marks ready for twin pairing. A name that
 *  exists on ONE side only still gets a lane (one end, one mark): an added or
 *  removed member is part of the comparison, not invisible. */
const laneMarks = (rows: readonly MarkRow[], columns: readonly string[], link: MemberLink): { left: Located | null; right: Located | null; marks: KeyedMark[] } | null => {
	// An end that already carries its exact value span hands it straight to
	// `locate` — the row search then honours it instead of painting the key.
	const endArgs = (end: MemberLinkEnd, column: string): LocateArgs => ({
		rows,
		column: columnIndex(columns, column),
		name: end.name,
		...(end.line === undefined ? {} : { line: end.line }),
		...(end.from === undefined ? {} : { from: end.from }),
		...(end.to === undefined ? {} : { to: end.to }),
	});
	const left = link.left === null ? null : locate(endArgs(link.left, link.leftColumn));
	const right = link.right === null ? null : locate(endArgs(link.right, link.rightColumn));
	if (!left && !right) return null;
	const mark = (column: string, end: MemberLinkEnd, at: Located): KeyedMark => ({ column, line: at.line, from: at.from, to: at.to, name: end.name, ...(end.key === undefined ? {} : { key: end.key }) });
	const marks: KeyedMark[] = [];
	if (left && link.left !== null) marks.push(mark(link.leftColumn, link.left, left));
	if (right && link.right !== null) marks.push(mark(link.rightColumn, link.right, right));
	return { left, right, marks };
};

/** The board's row-text knowledge, derived from the rows themselves: column
 *  index → line → normalized text. This is where `resolveLanes` reads the text
 *  it glues on — a consumer never has to hand it a second text table. */
export const rowTextsOf = (rows: readonly MarkRow[]): RowTexts => {
	const byColumn = new Map<number, Map<string, string>>();
	let width = 0;
	const visit = (list: readonly MarkRow[]): void => {
		for (const row of list) {
			if (row.type === "fold") {
				if (row.rows) visit(row.rows);
				continue;
			}
			width = Math.max(width, row.cells.length);
			row.cells.forEach((cell, index) => {
				if (!cell || cell.no == null) return;
				const map = byColumn.get(index) ?? new Map<string, string>();
				map.set(String(cell.no), cellText(cell));
				byColumn.set(index, map);
			});
		}
	};
	visit(rows);
	const count = Math.max(2, width);
	return Array.from({ length: count }, (_, index) => byColumn.get(index) ?? new Map<string, string>());
};

/** The normalized text a draft lane is about, or null when its two ends differ
 *  (only a same-text pair may glue to a neighbour). */
const draftText = (texts: RowTexts, columns: readonly string[], link: MemberLink, left: Located | null, right: Located | null): string | null => {
	if (left === null || right === null) return null;
	const lt = normRowText(texts[columnIndex(columns, link.leftColumn)]?.get(left.line) ?? "");
	const rt = normRowText(texts[columnIndex(columns, link.rightColumn)]?.get(right.line) ?? "");
	return lt !== "" && lt === rt ? lt : null;
};

interface Draft {
	readonly link: MemberLink;
	readonly left: Located | null;
	readonly right: Located | null;
	readonly ends: RibbonEnd[];
	readonly anchors: RibbonTextAnchor[];
	readonly tone: string;
	readonly twoSided: boolean;
	readonly leftLine: number | null;
	readonly rightLine: number | null;
	readonly text: string | null;
}

/** Two drafts glue into ONE lane ONLY when both are two-sided, share the SAME
 *  normalized text, belong to the same category (label/tone) and sit on adjacent
 *  rows on BOTH sides. Anything else is its own lane. */
const canGlue = (previous: Draft, next: Draft): boolean => {
	if (!previous.twoSided || !next.twoSided) return false;
	if (previous.text === null || next.text !== previous.text) return false;
	if ((previous.link.label ?? "") !== (next.link.label ?? "")) return false;
	if (previous.tone !== next.tone) return false;
	if (previous.link.leftColumn !== next.link.leftColumn || previous.link.rightColumn !== next.link.rightColumn) return false;
	if (previous.leftLine === null || previous.rightLine === null || next.leftLine === null || next.rightLine === null) return false;
	const leftStep = next.leftLine - previous.leftLine;
	const rightStep = next.rightLine - previous.rightLine;
	return leftStep >= 0 && leftStep <= 1 && rightStep >= 0 && rightStep <= 1;
};

/** Collapse the rows a glued run names, per column (in first-seen column order). */
const mergeRunEnds = (run: readonly Draft[]): RibbonEnd[] => {
	const byColumn = new Map<string, Set<string>>();
	for (const draft of run) {
		for (const end of draft.ends) {
			if (end.gap !== undefined) continue;
			const set = byColumn.get(end.column) ?? new Set<string>();
			for (const id of end.rows) set.add(String(id));
			byColumn.set(end.column, set);
		}
	}
	return [...byColumn.entries()].map(([column, set]) => ({ column, rows: [...set].sort((a, b) => Number(a) - Number(b)) }));
};

/** Resolve semantic links into ribbons with anchors + duplicates, GLUING
 *  adjacent same-text members of one category into a single lane. The lane's
 *  granularity is the correspondence run: three names of DIFFERENT text are
 *  three lanes, never one "variable declarations" rope. */
export const resolveLanes = (rows: readonly MarkRow[], columns: readonly string[], links: readonly MemberLink[], textsArg?: RowTexts): Ribbon[] => {
	const texts = textsArg ?? rowTextsOf(rows);
	const lanes: { link: MemberLink; left: Located | null; right: Located | null; marks: KeyedMark[] }[] = [];
	for (const link of links) {
		const resolved = laneMarks(rows, columns, link);
		if (resolved !== null) lanes.push({ link, ...resolved });
	}
	pairTwins(lanes.flatMap((lane) => lane.marks));
	// Where the two-sided members sit per column — a one-sided member's block
	// on the opposite side is the run of rows its neighbours belong to.
	const placedOf = (column: string): string[] => lanes.flatMap((l) => placedIn(l, column));

	const drafts: Draft[] = lanes.map(({ link, left, right, marks }) => {
		const ends: RibbonEnd[] = [];
		if (left !== null) ends.push({ column: link.leftColumn, rows: [left.line] });
		if (right !== null) ends.push({ column: link.rightColumn, rows: [right.line] });
		const gapEnd = oneSidedGap({ rows, columns, link, left, right, placedOf });
		if (gapEnd !== null) ends.push(gapEnd);
		return {
			link,
			left,
			right,
			ends,
			anchors: marks.map(({ column, line, from, to, duplicate }) => (duplicate === undefined ? { column, line, from, to } : { column, line, from, to, duplicate })),
			tone: link.tone ?? (left !== null && right !== null ? "duplicate" : "unique"),
			twoSided: left !== null && right !== null,
			leftLine: left === null ? null : Number(left.line),
			rightLine: right === null ? null : Number(right.line),
			text: draftText(texts, columns, link, left, right),
		};
	});

	const ribbons: Ribbon[] = [];
	const flush = (run: Draft[]): void => {
		if (run.length === 0) return;
		const first = run[0]!;
		const ends = run.length === 1 ? first.ends : mergeRunEnds(run);
		const anchors = run.length === 1 ? first.anchors : run.flatMap((draft) => draft.anchors);
		ribbons.push({
			id: first.link.connectionId,
			...(first.link.label === undefined ? {} : { label: first.link.label }),
			tone: first.tone,
			ends,
			...(anchors.length === 0 ? {} : { anchors }),
		});
	};
	let run: Draft[] = [];
	for (const draft of drafts) {
		const last = run[run.length - 1];
		if (last !== undefined && canGlue(last, draft)) {
			run.push(draft);
			continue;
		}
		flush(run);
		run = [draft];
	}
	flush(run);
	return ribbons;
};

// Row-level grouping lives in its own file (group.ts), which callers import
// directly — no re-export here.
