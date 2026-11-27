"use strict";

// ── AST MATCHER · the model ─────────────────────────────────────────────────
//
// What group 3 compares: the PIECES the two bodies are built from. A piece is a
// BLOCK — a pair of subtrees with the same FORM at their root (`if:if`, `call:log`,
// `var:const`) — and inside a block the children are aligned in order. A body of 40
// statements where 12 are the same 12 statements has twelve shared pieces, not zero.
//
// One implementation feeds both the score and the page (`matcher/ast-blocks.js`), so
// a block the board draws a lane for is a block the score counted.
//
// The model ships each tree as nested arrays
// `[kind, label, block, children, start, end, syntax, column, columnEnd]`, where
// `block` is the index of the block the node belongs to (-1 = no block). That index
// is the whole picture: rows, lanes and ranges are all derived from it — never from
// comparing rows or from an exact-subtree hash.

import { matchBlocks, formOf, massOf } from "@md-code/utils-uniqueness/matcher/blocks.js";
import { matchAst } from "@md-code/utils-uniqueness/matcher/tree.js";
import { correspondence, GROUP_WEIGHT, saturate, percentOf } from "@md-code/utils-uniqueness/evidence.js";

const countNodes = (node) => {
	if (!node) return 0;

	return 1 + (node.children ?? []).reduce((sum, child) => sum + countNodes(child), 0);
};

const serialize = (node, blockOf, matched) => {
	if (!node) return null;
	const kids = [];
	for (const child of node.children ?? []) {
		const out = serialize(child, blockOf, matched);
		if (out) kids.push(out);
	}

	// [ kind, label, block, children, startLine, endLine, syntaxName, column, columnEnd, matched ]
	// — `block` says which piece the node belongs to (-1 = container/none) and `matched`
	// says whether it was paired at all, so a block can underline its WHOLE matched
	// subtree and not only the construct at its root.
	return [
		node.kind,
		node.label ?? "",
		blockOf.get(node) ?? -1,
		kids,
		node.start ?? 0,
		node.end ?? 0,
		node.syntax ?? node.kind,
		node.column ?? null,
		node.columnEnd ?? null,
		matched.has(node) ? 1 : 0,
	];
};

const build = (leftCandidate, rightCandidate) => {
	if (!leftCandidate || !rightCandidate) return null;
	const leftTree = leftCandidate.tree ?? null;
	const rightTree = rightCandidate.tree ?? null;
	const matched = matchBlocks(leftTree, rightTree);
	const floor = correspondence(1, 2);

	// ONE-SIDED PIECES get a block INDEX on the side that has them, so the tree column
	// can name the construct and the board draws its green stub. They are pieces no block
	// pairs, so the index is free.
	for (const piece of matched.unmatchedBlocks ?? []) {
		(piece.side === "left" ? matched.leftBlock : matched.rightBlock).set(piece.node, piece.index);
	}

	const serialized = (block) => ({
		index: block.index,
		kind: block.kind,
		label: block.label,
		form: block.form,
		// The share of the piece that corresponds — the same number its caption prints
		// and the same one the score multiplies by.
		share: Math.round(block.share * 100) / 100,
		percent: block.share >= 1 ? null : percentOf(block.share),
		weight: block.weight,
		confidence: Math.round(saturate(block.matched, GROUP_WEIGHT.ast) * 100) / 100,
	});

	// A block is a CORRESPONDENCE when its root forms are the SAME construct (`return:return`,
	// `if:if`) — the construct exists on both sides even when its body differs, so it is a
	// PARTIAL duplicate (red, with its %), never `unmatched`. A cross-kind rewrite is a
	// correspondence only once its share clears the floor.
	const corresponds = (block) => block.sameForm === true || block.share >= floor;

	return {
		left: serialize(leftTree, matched.leftBlock, matched.leftMatched),
		right: serialize(rightTree, matched.rightBlock, matched.rightMatched),
		// Only the blocks that actually correspond are pieces of the picture.
		blocks: matched.blocks.filter(corresponds).map(serialized),
		// THE PIECES THAT DID NOT CORRESPOND: a cross-kind pair under the floor, and the
		// constructs genuinely present on ONE side. They are in no percentage, but their
		// rows are on the board, so they get a lane that says `differs` and no number.
		unmatched: [
			...matched.blocks.filter((block) => !corresponds(block)).map(serialized),
			...(matched.unmatchedBlocks ?? []).map((block) => ({ ...serialized(block), oneSided: true })),
		],
		// The nodes both trees actually share — the number the verdict counts.
		sharedCount: matched.matched,
		leftCount: countNodes(leftTree),
		rightCount: countNodes(rightTree),
		leftMass: Math.round(massOf(leftTree) * 100) / 100,
		rightMass: Math.round(massOf(rightTree) * 100) / 100,
		// THE verdict's own number: the board and the decision read one score, never
		// two slightly different arithmetics.
		score: matchAst(leftCandidate, rightCandidate).score,
	};
};

export { build, formOf };
