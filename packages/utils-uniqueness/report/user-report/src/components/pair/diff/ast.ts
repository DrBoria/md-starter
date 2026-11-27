"use strict";

import { columnOf } from "./marks";

// ── THE AST BOARD ──────────────────────────────────────────────────────────
//
// Five columns: code, tree, code (where the two sides intersect), tree, code.
// A row of the tree is a BLOCK — a matched construct (`if`, `call:log`, `var:const`,
// `return`, `func`) — never a leaf: an `Identifier` is part of the piece it sits in.
// `[kind, label, block, kids, start, end, syntax, column, columnEnd, matched]`, where
// `block` is the piece the node belongs to (-1 = a container inside one) and `matched`
// says the node was paired at all.
const SIDES = ["left", "right"];

const buildTree = (node, inherited, counter) => {
	if (!Array.isArray(node)) return null;
	const [kind, , block, kids, start, end, syntax, column, columnEnd, matched] = node;
	const ownBlock = typeof block === "number" ? block : -1;
	const record = {
		id: `n${counter.at}`,
		khind: String(kind),
		kind: String(syntax ?? kind),
		line: String(start ?? ""),
		// The row a MULTI-LINE construct closes on. Its closing bracket is part of the
		// construct, so the lane marks it on that row too — and nowhere in between.
		endLine: typeof end === "number" ? String(end) : null,
		ownBlock,
		block: ownBlock >= 0 ? ownBlock : inherited,
		matched: matched === 1,
		from: typeof column === "number" ? column - 1 : null,
		to: typeof columnEnd === "number" ? columnEnd : null,
		children: [],
	};
	counter.at += 1;
	for (const kid of kids ?? []) {
		const child = buildTree(kid, record.block, counter);
		if (child) record.children.push(child);
	}

	return record;
};

const astRootOf = (pair, side) => buildTree(pair?.analysis?.ast?.[SIDES[side]] ?? null, -1, { at: 0 });

const eachNode = (node, visit) => {
	if (!node) return;
	visit(node);
	for (const child of node.children) eachNode(child, visit);
};

/** One tree row per block: the construct's own syntax name, as the parser reported it.
 *  `indent` is how deep the construct sits in the tree, so a nested piece (`if` inside
 *  `func`) reads indented under its parent even before any hover. */
const astItemsOf = (pair, side) => {
	const rows = [];
	const root = astRootOf(pair, side);
	const walk = (node, depth) => {
		if (!node) return;
		if (node.ownBlock >= 0)
			rows.push({ id: node.id, text: node.kind, line: node.line === "" ? undefined : node.line, indent: depth });
		for (const child of node.children) walk(child, node.ownBlock >= 0 ? depth + 1 : depth);
	};
	walk(root, 0);

	return rows;
};

/**
 * What the AST group actually MATCHED: one row per block, with the piece it is, the
 * nodes it covers and what it is worth. The rows come from the data (`ast.blocks`),
 * so the caption and the verdict count the same blocks.
 *
 * The pieces that were compared and did NOT correspond (`ast.unmatched`) get a row too,
 * with no number: they are in no percentage, and a board that lists their rows in the
 * tree while the middle column says nothing left them dangling.
 */
export const astMatchOf = (pair) => [
	...(pair?.analysis?.ast?.blocks ?? []).map((block) => ({
		id: `m:${block.index}`,
		// The piece and, ONLY when it is not an exact match, its share. `2 / 2 nodes`
		// was a count nobody could use.
		text: block.percent === null ? block.form : `${block.form} · ${block.percent}%`,
	})),
	// A ONE-SIDED piece has no counterpart, so it has no MATCH row: it exists on one side
	// only, and its green stub lane is its whole statement.
	...(pair?.analysis?.ast?.unmatched ?? [])
		.filter((block) => block.oneSided !== true)
		.map((block) => ({ id: `m:${block.index}`, text: block.form })),
];

const astColumnsOf = (list, pair, chosen, marksAtFor) => {
	// Each rendered column gets its OWN id and its share of the width — the board is
	// laid out as `2fr 1.2fr 1fr 1.2fr 2fr`: code keeps the largest share, the trees
	// a little more room for long syntax names. A tree column FITS its strip
	// (`rubber`): a name wider than the column ellipsizes with a tooltip instead of
	// spilling across the corridor into the neighbour's text.
	const code = (side, id, mirrored) => ({
		...columnOf(list, side, 2, pair, chosen, false, marksAtFor(id)),
		id,
		mirrored,
		ratio: 2,
	});
	const tree = (side, id, mirrored) => ({
		id,
		kind: "items",
		mirrored,
		ratio: 1.2,
		cap: true,
		fit: "rubber",
		items: astItemsOf(pair, side),
	});
	// The middle column is the MATCH, not the code: each row is one node name that is
	// shared, with how many times it occurs on each side.
	const match = {
		id: "2",
		kind: "items",
		mirrored: false,
		ratio: 1,
		fit: "rubber",
		// Each match row states the BLOCK it stands for and what that block is worth: a
		// longer piece and a rarer construct are stronger evidence, and the number is the
		// same arithmetic the verdict uses.
		items: astMatchOf(pair).map((entry) => ({ id: entry.id, text: entry.text })),
	};

	// 0 code · 1 tree · 2 match · 3 tree · 4 code
	return [code(0, "0", false), tree(0, "1", false), match, tree(1, "3", true), code(1, "4", true)];
};

/**
 * ONE LANE PER BLOCK — BOTH SIDES IN THE SAME LANE:
 *
 *   the block's rows  ←→  its construct  ←→  the match row  ←→  its construct  ←→  its rows
 *
 * A block index is ONE matched pair, so both sides of it are the same subject: the lane
 * has to name five ends, not one side at a time. Built per side, the pointer on the left
 * `call:toLowerCase` lit three columns and the duplicate on the right stayed dark — a
 * "duplicates" screen where the duplicate cannot be seen.
 *
 * `marks` are the ranges of the construct's OWN head — the root node's token (plus the
 * closing bracket on its row for a multi-row object/array/pattern). NOT its descendants:
 * a descendant has its own lane, so hovering a word lights the narrowest construct that
 * writes it instead of the function around it.
 */
// The kinds whose `columnEnd` is the CLOSING bracket, possibly on another row: their own
// head is two ranges (opening on the start row, closing on the end row). Everything else
// is marked by its own token on its start row.
const BRACED_HEADS = new Set(["object", "array", "var-destr"]);

const headSpans = (root) => {
	const braced = BRACED_HEADS.has(root.khind) && root.endLine !== null && root.endLine !== root.line;

	return braced;
};

const headMarksOf = (root, column) => {
	if (root.from === null || root.to === null || root.line === "") return [];
	const marks = headSpans(root)
		? [
				{ column, line: root.line, from: root.from, to: root.from + 1 },
				{ column, line: String(root.endLine), from: root.to - 1, to: root.to },
			]
		: [{ column, line: root.line, from: root.from, to: root.to }];

	return marks.filter((mark) => mark.to > mark.from);
};

const headLinesOf = (root) => {
	const lines = [root.line];
	if (headSpans(root)) lines.push(String(root.endLine));

	return lines.filter((line) => line !== "");
};

const astConnectionsOf = (pair) => {
	// The pieces that were compared and did not correspond: they get a lane too, in the
	// `differs` tone and with no number — they are in no percentage, but their rows are on
	// the board and silence about them read as a bug.
	const unmatched = new Set((pair?.analysis?.ast?.unmatched ?? []).map((block) => block.index));
	// Per side: which block a construct belongs to. The lane marks the construct's OWN
	// head, never its descendants — a descendant has its own lane.
	const sides = [0, 1].map((side) => {
		const byBlock = new Map();
		eachNode(astRootOf(pair, side), (node) => {
			if (node.ownBlock < 0) return;
			byBlock.set(node.ownBlock, node);
		});

		return { codeColumn: side === 0 ? "0" : "4", treeColumn: side === 0 ? "1" : "3", byBlock };
	});

	const rows = [];
	const blocks = new Set();
	for (const { byBlock } of sides) for (const block of byBlock.keys()) blocks.add(block);
	for (const block of [...blocks].sort((a, b) => a - b)) {
		const ends = [];
		const marks = [];
		const codeLines = { "0": [], "4": [] };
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
				codeLines[codeColumn].push(...lines);
			}
			ends.push({ column: treeColumn, items: [root.id] });
		}
		if (ends.length === 0) continue;
		// ONE SHAPE FOR EVERY LANE — one-sided or not: the block's own head rows per side
		// as a segment. A green stub is the SAME shape with one side empty.
		const segments = [{ left: codeLines["0"], right: codeLines["4"] }];
		if (sideCount === 1) {
			const column = codeLines["0"].length > 0 ? "0" : "4";
			if (codeLines[column].length === 0) continue;
			rows.push({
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
		rows.push({
			id: `b:${block}`,
			tone: unmatched.has(block) ? "differs" : "same",
			label: null,
			ends,
			marks,
			segments,
		});
	}

	return rows;
};

export { astColumnsOf, astConnectionsOf };
