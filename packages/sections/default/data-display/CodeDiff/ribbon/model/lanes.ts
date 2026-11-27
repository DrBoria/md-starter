import type {
	Ribbon,
	RibbonEnd,
	RibbonTextAnchor,
} from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";
import { oneSidedGap, placedIn } from "@md-code/sections/default/data-display/CodeDiff/ribbon/gap.js";
import type { MarkRow, MemberLink, MemberLinkEnd } from "./types.js";
import { cellText, normRowText } from "./text.js";
import type { RowTexts } from "./text.js";
import { locate } from "./locate.js";
import type { Located, LocateArgs } from "./locate.js";
import type { KeyedMark } from "./keys.js";
import { pairTwins, columnIndex } from "./keys.js";
/** One link's located ends, as keyed marks ready for twin pairing. A name that
 *  exists on ONE side only still gets a lane (one end, one mark): an added or
 *  removed member is part of the comparison, not invisible. */
const laneMarks = (
	rows: readonly MarkRow[],
	columns: readonly string[],
	link: MemberLink,
): { left: Located | null; right: Located | null; marks: KeyedMark[] } | null => {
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
	const mark = (column: string, end: MemberLinkEnd, at: Located): KeyedMark => ({
		column,
		line: at.line,
		from: at.from,
		to: at.to,
		name: end.name,
		...(end.key === undefined ? {} : { key: end.key }),
	});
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
const draftText = (
	texts: RowTexts,
	columns: readonly string[],
	link: MemberLink,
	left: Located | null,
	right: Located | null,
): string | null => {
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
	if (previous.link.leftColumn !== next.link.leftColumn || previous.link.rightColumn !== next.link.rightColumn)
		return false;
	if (previous.leftLine === null || previous.rightLine === null || next.leftLine === null || next.rightLine === null)
		return false;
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
	return [...byColumn.entries()].map(([column, set]) => ({
		column,
		rows: [...set].sort((a, b) => Number(a) - Number(b)),
	}));
};

/** Resolve semantic links into ribbons with anchors + duplicates, GLUING
 *  adjacent same-text members of one category into a single lane. The lane's
 *  granularity is the correspondence run: three names of DIFFERENT text are
 *  three lanes, never one "variable declarations" rope. */
export const resolveLanes = (
	rows: readonly MarkRow[],
	columns: readonly string[],
	links: readonly MemberLink[],
	textsArg?: RowTexts,
): Ribbon[] => {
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
			anchors: marks.map(({ column, line, from, to, duplicate }) =>
				duplicate === undefined ? { column, line, from, to } : { column, line, from, to, duplicate },
			),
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
