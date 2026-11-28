// ── THE AST AS A TREE, ONCE ─────────────────────────────────────────────────
//
// The parser hands its tree over as positional tuples:
// `[kind, label, block, kids, start, end, syntax, column, columnEnd, matched]`,
// where `block` is the matched piece the node belongs to (−1 = a container
// inside one) and `matched` says the node was paired at all. This module turns
// that into records, and answers the three questions every AST view asks: the
// root of a side, every node of it, and the rows one tree column lists.
//
// Blind to drawing: no colour, no width, no row id scheme beyond `n…`/`b…`.

import type { ReportAstNode, ReportPair } from "@md-code/sections/default/report/model/types.js";
import type { PaintedItem } from "@md-code/sections/default/report/model/pair/marks.js";

/** One AST node, addressed by the payload's own order. */
export interface AstNode {
	id: string;
	/** The parser's node kind (`CallExpression`), for a caller that needs it. */
	khind: string;
	/** The syntax name a tree column prints (`call:log`, `if`, `var:const`). */
	kind: string;
	line: string;
	/** The row a MULTI-LINE construct closes on. */
	endLine: string | null;
	/** The matched piece this node opens, or −1 for a node inside one. */
	ownBlock: number;
	/** The piece this node belongs to (−1 = the top). */
	block: number;
	matched: boolean;
	from: number | null;
	to: number | null;
	children: AstNode[];
}

/** The two sides of a pair, in the order the payload writes them. */
const SIDES = ["left", "right"] as const;

const buildTree = (
	node: ReportAstNode | null | undefined,
	inherited: number,
	counter: { at: number },
): AstNode | null => {
	if (!Array.isArray(node)) return null;
	const [kind, , block, kids, start, end, syntax, column, columnEnd, matched] = node;
	const ownBlock = typeof block === "number" ? block : -1;
	const record: AstNode = {
		id: `n${counter.at}`,
		khind: String(kind),
		kind: String(syntax ?? kind),
		line: String(start ?? ""),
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

/** The root of one side's tree, or `null` when the side was not parsed. */
export const astRootOf = (pair: ReportPair | null | undefined, side: 0 | 1): AstNode | null =>
	buildTree(pair?.analysis?.ast?.[SIDES[side]] ?? null, -1, { at: 0 });

/** Every node of a tree, root first, children after their parent. */
export const eachNode = (node: AstNode | null, visit: (node: AstNode) => void): void => {
	if (!node) return;
	visit(node);
	for (const child of node.children) eachNode(child, visit);
};

/**
 * One tree row per block: the construct's own syntax name, as the parser reported
 * it. `indent` is how deep the construct sits in the tree, so a nested piece (`if`
 * inside `func`) reads indented under its parent even before any hover.
 */
export const astItemsOf = (pair: ReportPair | null | undefined, side: 0 | 1): PaintedItem[] => {
	const rows: PaintedItem[] = [];
	const walk = (node: AstNode | null, depth: number): void => {
		if (!node) return;
		if (node.ownBlock >= 0) rows.push({ id: node.id, text: node.kind, line: node.line, indent: depth });
		for (const child of node.children) walk(child, node.ownBlock >= 0 ? depth + 1 : depth);
	};
	walk(astRootOf(pair, side), 0);

	return rows;
};
