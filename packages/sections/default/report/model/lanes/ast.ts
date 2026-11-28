// ── THE AST BOARD ───────────────────────────────────────────────────────────
//
// Five columns: code, tree, code (where the two sides intersect), tree, code.
// A row of the tree is a BLOCK — a matched construct (`if`, `call:log`,
// `var:const`, `return`, `func`) — never a leaf: an `Identifier` is part of the
// piece it sits in.
//
// ONE LANE PER BLOCK, BOTH SIDES IN THE SAME LANE:
//
//   the block's rows  ←→  its construct  ←→  the match row  ←→  its construct  ←→  its rows
//
// A block index is ONE matched pair, so both sides of it are the same subject: a
// lane built per side lit three columns on the left and left the duplicate dark.

import type { PairRange, ReportPair, ReportPairEnd, ReportPairRow, ReportPairSpan } from "@md-code/sections/default/report/model/types.js";
import type { PaintedColumn, PaintedMark } from "@md-code/sections/default/report/model/pair/marks.js";
import { columnOf } from "@md-code/sections/default/report/model/lanes/paint.js";
import { astItemsOf, astRootOf, eachNode } from "@md-code/sections/default/report/model/lanes/tree.js";
import type { AstNode } from "@md-code/sections/default/report/model/lanes/tree.js";

/** One ribbon of the AST board: the block, its ends, and the heads it underlines. */
export interface AstLane {
	id: string;
	tone: string;
	label: string | null;
	ends: ReportPairEnd[];
	marks: readonly PairRange[];
	segments: readonly ReportPairSpan[];
}

/**
 * What the AST group actually MATCHED: one row per block, with the piece it is and
 * what it is worth. The rows come from the data (`ast.blocks`), so the caption and
 * the verdict count the same blocks. Pieces compared and NOT corresponding
 * (`ast.unmatched`) get a row too, with no number: they are in no percentage, and
 * a board that lists their rows while the middle column says nothing leaves them
 * dangling.
 */
export const astMatchOf = (pair: ReportPair | null | undefined): { id: string; text: string }[] => [
	...(pair?.analysis?.ast?.blocks ?? []).map((block) => ({
		id: `m:${block.index}`,
		// The piece and, ONLY when it is not an exact match, its share.
		text: block.percent === null ? block.form : `${block.form} · ${block.percent}%`,
	})),
	// A ONE-SIDED piece has no counterpart, so it has no MATCH row: it exists on one
	// side only, and its green stub lane is its whole statement.
	...(pair?.analysis?.ast?.unmatched ?? [])
		.filter((block) => block.oneSided !== true)
		.map((block) => ({ id: `m:${block.index}`, text: block.form })),
];

/** The five columns of the AST board, in drawing order. */
export const astColumnsOf = (
	list: readonly ReportPairRow[],
	pair: ReportPair | null | undefined,
	chosen: ReadonlySet<string>,
	marksAtFor: (column: string) => ((line: string | number | undefined) => readonly PaintedMark[]) | null,
): PaintedColumn[] => {
	// Each rendered column gets its OWN id and its share of the width — the board is
	// laid out as `2fr 1.2fr 1fr 1.2fr 2fr`: code keeps the largest share, the trees a
	// little more room for long syntax names. A tree column FITS its strip (`rubber`):
	// a name wider than the column ellipsizes with a tooltip instead of spilling into
	// the neighbour's text.
	const code = (side: 0 | 1, id: string, mirrored: boolean): PaintedColumn => ({
		...columnOf(list, side, 2, pair, chosen, false, marksAtFor(id)),
		id,
		mirrored,
		ratio: 2,
	});
	const tree = (side: 0 | 1, id: string, mirrored: boolean): PaintedColumn => ({
		id,
		mirrored,
		ratio: 1.2,
		cap: true,
		fit: "rubber",
		items: astItemsOf(pair, side),
	});
	// The middle column is the MATCH, not the code: one row per piece, with what it is
	// worth. Each match row states the BLOCK it stands for and the same arithmetic the
	// verdict uses, so a stronger piece reads as stronger evidence.
	const match: PaintedColumn = {
		id: "2",
		mirrored: false,
		ratio: 1,
		fit: "rubber",
		items: astMatchOf(pair).map((entry) => ({ id: entry.id, text: entry.text })),
	};

	// 0 code · 1 tree · 2 match · 3 tree · 4 code
	return [code(0, "0", false), tree(0, "1", false), match, tree(1, "3", true), code(1, "4", true)];
};

// The kinds whose `columnEnd` is the CLOSING bracket, possibly on another row: their own
// head is two ranges (opening and closing). Everything else has one token on its row.
const BRACED_HEADS = new Set(["object", "array", "var-destr"]);

const headSpans = (root: AstNode): boolean => BRACED_HEADS.has(root.khind) && root.endLine !== null && root.endLine !== root.line;

const headMarksOf = (root: AstNode, column: string): PairRange[] => {
	if (root.from === null || root.to === null || root.line === "") return [];
	const marks: PairRange[] = headSpans(root)
		? [
				{ column, line: root.line, from: root.from, to: root.from + 1 },
				{ column, line: String(root.endLine), from: root.to - 1, to: root.to },
			]
		: [{ column, line: root.line, from: root.from, to: root.to }];

	return marks.filter((mark) => mark.to > mark.from);
};

const headLinesOf = (root: AstNode): string[] => {
	const lines = [root.line];
	if (headSpans(root)) lines.push(String(root.endLine));

	return lines.filter((line) => line !== "");
};

/**
 * ONE LANE PER BLOCK. The lane names five ends — the block's rows on each side, the
 * construct on each side, and the match row — and underlines the head of each
 * construct: the root node's own token (plus the closing bracket for a multi-row
 * object/array/pattern), never its descendants, since a descendant has its own lane.
 */
export const astConnectionsOf = (pair: ReportPair | null | undefined): AstLane[] => {
	// The pieces that were compared and did not correspond: they get a lane too, in the
	// `differs` tone and with no number — they are in no percentage, but their rows are
	// on the board and silence about them read as a bug.
	const unmatched = new Set((pair?.analysis?.ast?.unmatched ?? []).map((block) => block.index));
	const sides = ([0, 1] as const).map((side) => {
		const byBlock = new Map<number, AstNode>();
		eachNode(astRootOf(pair, side), (node) => {
			if (node.ownBlock < 0) return;
			byBlock.set(node.ownBlock, node);
		});

		return { codeColumn: side === 0 ? "0" : "4", treeColumn: side === 0 ? "1" : "3", byBlock };
	});

	const lanes: AstLane[] = [];
	const blocks = new Set<number>();
	for (const { byBlock } of sides) for (const block of byBlock.keys()) blocks.add(block);
	for (const block of [...blocks].sort((a, b) => a - b)) {
		const ends: ReportPairEnd[] = [];
		const marks: PairRange[] = [];
		const codeLines: { "0": string[]; "4": string[] } = { "0": [], "4": [] };
		let sideCount = 0;
		for (const { codeColumn, treeColumn, byBlock } of sides) {
			const root = byBlock.get(block);
			// An unpaired block exists on one side only: that side's head is the whole lane.
			if (root === undefined) continue;
			sideCount += 1;
			marks.push(...headMarksOf(root, codeColumn));
			const lines = headLinesOf(root);
			if (lines.length > 0) {
				ends.push({ column: codeColumn, items: lines });
				codeLines[codeColumn as "0" | "4"].push(...lines);
			}
			ends.push({ column: treeColumn, items: [root.id] });
		}
		if (ends.length === 0) continue;
		// ONE SHAPE FOR EVERY LANE — one-sided or not: the block's own head rows per side
		// as a segment. A green stub is the SAME shape with one side empty.
		const segments: ReportPairSpan[] = [{ left: codeLines["0"], right: codeLines["4"] }];
		if (sideCount === 1) {
			const column = codeLines["0"].length > 0 ? "0" : "4";
			if (codeLines[column].length === 0) continue;
			lanes.push({
				id: `b:${block}:stub`,
				tone: "differs",
				label: null,
				ends: [{ column, items: codeLines[column] }],
				marks,
				segments,
			});
			continue;
		}
		ends.push({ column: "2", items: [`m:${block}`] });
		// ONE BLOCK, ONE DUPLICATE: the range in the left code column and its range in the
		// right one are the same construct, so each carries the other and a hover lights both.
		const left = marks.filter((mark) => mark.column === "0");
		const right = marks.filter((mark) => mark.column === "4");
		for (let index = 0; index < Math.min(left.length, right.length); index += 1) {
			const a = left[index];
			const b = right[index];
			if (a === undefined || b === undefined) continue;
			a.twin = { column: b.column, line: b.line, from: b.from, to: b.to };
			b.twin = { column: a.column, line: a.line, from: a.from, to: a.to };
		}
		lanes.push({ id: `b:${block}`, tone: unmatched.has(block) ? "differs" : "same", label: null, ends, marks, segments });
	}

	return lanes;
};
