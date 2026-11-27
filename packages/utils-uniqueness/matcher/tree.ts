"use strict";

import { matchBlocks, massOf, isPiece, weightOf } from "./blocks";
import { signatureOf } from "@md-code/utils-uniqueness/normalize/subtree.js";
import { coverageScore } from "@md-code/utils-uniqueness/evidence.js";

// Leaves and glue inside an otherwise matched block: `return iso` vs `return raw`,
// a different literal, a different property. They are not pieces of their own, and
// when a leaf pair DISAGREES it is NOT matched — its weight leaves the numerator
// (it stays in the denominator as uncovered), however well its skeleton aligns.
//
// A LITERAL-ONLY difference is a parameterization, not a different operation, so
// only half its weight is removed.

const NON_PIECE = new Set(["ident", "lit", "expr", "block", "seq"]);

const leafMismatches = (blocks) => {
	let excludedWeight = 0;
	let mismatches = 0;
	for (const block of blocks) {
		const stack = [[block.left, block.right]];
		while (stack.length > 0) {
			const [l, r] = stack.pop();
			const lk = l.children ?? [];
			const rk = r.children ?? [];
			for (let i = 0; i < Math.max(lk.length, rk.length); i += 1) {
				const a = lk[i];
				const b = rk[i];
				if (!a || !b) continue;
				if (NON_PIECE.has(a.kind) && NON_PIECE.has(b.kind)) {
					if (signatureOf(a) !== signatureOf(b)) {
						// A differing leaf is NOT a match: its weight leaves the numerator
						// (it stays in the denominator). A literal-only difference is a
						// parameterization, so only half its weight is removed.
						const literalOnly = a.kind === "lit" && b.kind === "lit";
						excludedWeight += weightOf(a) * (literalOnly ? 0.5 : 1);
						mismatches += literalOnly ? 0.5 : 1;
					}
					continue;
				}
				stack.push([a, b]);
			}
		}
	}

	return { excludedWeight, mismatches };
};

const walk = (node, at) => {
	if (!node) return;
	at(node);
	for (const kid of node.children ?? []) walk(kid, at);
};

// The PIECES of a tree that no matched block covers — a coarse per-piece
// observation, never one per leaf: leaves and glue are counted INSIDE the piece
// they sit in (the same vocabulary `ast-blocks` uses), so an unmatched `if` with
// ten leaves is one refutation, not eleven.
const unmatchedPieces = (tree, matchedSet) => {
	const kinds = [];
	walk(tree, (node) => {
		if (!isPiece(node) || matchedSet.has(node)) return;
		kinds.push(node.kind);
	});

	return { kinds };
};

// ── THE AST GROUP · WEIGHTED COVERAGE ──────────────────────────────────────
//
//   score = Σ weight(matched nodes) / mass of the LARGER tree
//
// A matched block contributes the weight of every node it covers; a leaf inside a
// matched block that DISAGREES is not matched, so its weight is removed from the
// numerator. The denominator is the full mass of the larger tree, so the uncovered
// remainder is the refutation — counted once, never as a separate contra set.
//
// PARTIAL: the candidate is a fragment, so the denominator is the FRAGMENT's own
// mass — the canonical function's surrounding scaffolding is not refutation.
const matchAst = (candidate, canon, opts: any = {}) => {
	const matched = matchBlocks(candidate.tree, canon.tree);
	const leftMass = massOf(candidate.tree);
	const rightMass = massOf(canon.tree);
	const partial = !!candidate.partial;

	const denominator = partial ? leftMass : Math.max(leftMass, rightMass);
	const leaves = leafMismatches(matched.blocks);
	const numerator = Math.max(0, matched.matchedMass - leaves.excludedWeight);

	// The pieces the larger tree leaves unmatched — DISPLAY data (the green stubs
	// the report draws), counted once per piece.
	const useLeftForMass = partial || leftMass >= rightMass;
	const massTree = useLeftForMass ? candidate.tree : canon.tree;
	const massMatched = useLeftForMass ? matched.leftMatched : matched.rightMatched;
	const unmatched = unmatchedPieces(massTree, massMatched);
	const coverage = coverageScore(numerator, denominator);

	return {
		score: coverage,
		evidence: {
			blocks: matched.blocks.length,
			matchedNodes: matched.matched,
			candidateMass: Math.round(leftMass * 100) / 100,
			canonicalMass: Math.round(rightMass * 100) / 100,
			coverage: Math.round(coverage * 100) / 100,
			leafMismatches: leaves.mismatches,
			// `pieces` is every block the board draws a lane for (matched or not).
			pieces: matched.blocks.length,
			unmatchedPieces: unmatched.kinds.length,
			numerator: Math.round(numerator * 100) / 100,
			denominator: Math.round(denominator * 100) / 100,
		},
	};
};

export { matchAst };
