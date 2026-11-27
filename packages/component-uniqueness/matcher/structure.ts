"use strict";

import { isPascalCase, tagAffinity, GENERIC_CONTAINER_TAGS } from "@md-code/component-uniqueness/normalize/dom.js";

const CONFLICT_PENALTY = 0.6;
const NEAR_IDENTICAL_CEILING = 0.98;
// A partial duplicate is a *faithful copy* of a region of the canonical: every
// matched node must closely resemble its counterpart (tag + styling). A short
// chain of generic containers that only shares tag names (e.g. a wireframe
// div>span>strong matching a dynamic list's div>span) has one weakly-matched
// node whose similarity is well below this floor, so the chain is not a real
// copy and the structure signal is zeroed out. We check the *minimum* per-node
// similarity, not the average: the average can be inflated by a single strong
// node (e.g. a matching font-size) while the rest of the chain is generic.
const MIN_PARTIAL_NODE_SIM = 0.8;

const isTextNode = (node) => node.tag === "children" || node.tag === "text";
const isIconNode = (node) => isPascalCase(node.tag);

const nodeCount = (tree) => {
	if (!tree) return 0;
	const own = tree.tag === "fragment" || tree.tag === "children" ? 0 : 1;

	return own + (tree.children || []).reduce((sum, child) => sum + nodeCount(child), 0);
};

// A component's flattened node list and node count depend only on its own tree,
// never on the pair it is aligned against. `bestChain`/`alignTrees` re-flattened
// both trees for every pair (O(n²) walks); memoised per tree object.
const chainCache = new WeakMap();
const countCache = new WeakMap();
const chainListCached = (node) => {
	if (!node) return [];
	let value = chainCache.get(node);
	if (!value) {
		value = chainList(node);
		chainCache.set(node, value);
	}

	return value;
};
const nodeCountCached = (tree) => {
	if (!tree) return 0;
	let value = countCache.get(tree);
	if (value === undefined) {
		value = nodeCount(tree);
		countCache.set(tree, value);
	}

	return value;
};

const pairsOf = (css) => new Set(Object.entries(css || {}).map(([prop, value]) => `${prop}:${value}`));

const overlap = (a, b) => [...a].filter((pair) => b.has(pair)).length;

const jaccard = (a, b) => {
	const union = a.size + b.size - overlap(a, b);

	return union === 0 ? 0 : overlap(a, b) / union;
};

const textSim = (a, b) => {
	const ta = String(a.text || "")
		.toLowerCase()
		.trim();
	const tb = String(b.text || "")
		.toLowerCase()
		.trim();
	if (!ta && !tb) return 1;
	if (!ta || !tb) return 0;

	return ta === tb ? 1 : 0;
};

const tagMatch = (a, b) => {
	if (a.interactive && b.interactive) return 1;
	const affinity = tagAffinity(a.tag, b.tag);
	if (affinity > 0) return affinity;

	return 0;
};

const nodeSimilarity = (a, b) => {
	if (isTextNode(a) && isTextNode(b)) return textSim(a, b);
	if (isIconNode(a) && isIconNode(b)) return a.tag === b.tag ? 1 : 0.1;
	const tag = tagMatch(a, b);
	const pa = pairsOf(a.css);
	const pb = pairsOf(b.css);
	let score = pa.size === 0 && pb.size === 0 ? tag : 0.6 * tag + 0.4 * jaccard(pa, pb);
	const ta = String(a.text || "").trim();
	const tb = String(b.text || "").trim();
	if (ta || tb) score = 0.7 * score + 0.3 * textSim(a, b);

	return score;
};

const chainList = (node) => {
	const list = [];
	const walk = (n, parentIdx) => {
		if (!n) return;
		if (n.tag === "fragment" || n.tag === "children") {
			for (const child of n.children || []) walk(child, parentIdx);
			return;
		}
		if (n.tag === "text") return;
		const idx = list.length;
		list.push({ node: n, parent: parentIdx });
		for (const child of n.children || []) walk(child, idx);
	};
	walk(node, -1);

	return list;
};

const bestChain = (a, b) => {
	const xs = chainListCached(a);
	const ys = chainListCached(b);
	const refSize = Math.max(xs.length, ys.length);
	if (xs.length === 0 || ys.length === 0) return { score: 0, quality: 0, chainSize: 0, refSize, pairs: [] };
	const dp = xs.map(() => new Array(ys.length).fill(0));
	const len = xs.map(() => new Array(ys.length).fill(0));
	let best = { score: 0, quality: 0, chainSize: 0, i: -1, j: -1 };
	for (let i = 0; i < xs.length; i += 1) {
		for (let j = 0; j < ys.length; j += 1) {
			const sim = nodeSimilarity(xs[i].node, ys[j].node);
			let value = sim;
			let length = 1;
			const pi = xs[i].parent;
			const pj = ys[j].parent;
			if (pi >= 0 && pj >= 0 && dp[pi][pj] > 0) {
				value += dp[pi][pj];
				length += len[pi][pj];
			}
			dp[i][j] = value;
			len[i][j] = length;
			const quality = value / length;
			const score = quality * (length / refSize);
			if (score > best.score) best = { score, quality, chainSize: length, i, j };
		}
	}
	const pairs = [];
	if (best.i >= 0) {
		let i = best.i;
		let j = best.j;
		while (i >= 0 && j >= 0) {
			pairs.unshift([xs[i].node, ys[j].node]);
			i = xs[i].parent;
			j = ys[j].parent;
		}
	}

	return { score: best.score, quality: best.quality, chainSize: best.chainSize, refSize, pairs };
};

const cssStats = (pairs) => {
	let comparable = 0;
	let conflicts = 0;
	let shared = 0;
	let union = 0;
	for (const [a, b] of pairs) {
		for (const [prop, value] of Object.entries(a.css || {})) {
			if (!Object.prototype.hasOwnProperty.call(b.css || {}, prop)) continue;
			comparable += 1;
			if (b.css[prop] !== value) conflicts += 1;
		}
		const pa = pairsOf(a.css);
		const pb = pairsOf(b.css);
		shared += overlap(pa, pb);
		union += pa.size + pb.size - overlap(pa, pb);
	}

	return {
		conflicts,
		ratio: comparable === 0 ? 0 : conflicts / comparable,
		agreement: union === 0 ? 0 : shared / union,
	};
};

// ── FULL-TREE ALIGNMENT ─────────────────────────────────────────────────────
//
// A component is a TREE, not a chain: a page has a header AND a main AND a
// footer, each with its own subtree. The best single root-to-leaf chain covers
// only one branch of such a tree, so two wide pages that render the same HTML
// scored near zero. The full comparison aligns BOTH flattened node lists in
// document order (LCS-style DP over nodeSimilarity): every branch can match its
// counterpart, unmatched nodes lower the score instead of disappearing, and the
// order keeps a header from matching a footer.
const MIN_ALIGN_SIM = 0.5;

const alignTrees = (a, b) => {
	const xs = chainListCached(a);
	const ys = chainListCached(b);
	const refSize = Math.max(xs.length, ys.length);
	if (xs.length === 0 || ys.length === 0) return { score: 0, quality: 0, matched: 0, refSize, pairs: [] };
	const n = xs.length;
	const m = ys.length;
	const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
	for (let i = n - 1; i >= 0; i -= 1) {
		for (let j = m - 1; j >= 0; j -= 1) {
			const s = nodeSimilarity(xs[i].node, ys[j].node);
			const take = s >= MIN_ALIGN_SIM ? s + dp[i + 1][j + 1] : -1;
			dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1], take);
		}
	}
	const pairs = [];
	let i = 0;
	let j = 0;
	while (i < n && j < m) {
		const s = nodeSimilarity(xs[i].node, ys[j].node);
		if (s >= MIN_ALIGN_SIM && Math.abs(dp[i][j] - (s + dp[i + 1][j + 1])) < 1e-9) {
			pairs.push([xs[i].node, ys[j].node]);
			i += 1;
			j += 1;
		} else if (dp[i + 1][j] >= dp[i][j + 1]) {
			i += 1;
		} else {
			j += 1;
		}
	}
	const total = dp[0][0];
	// A structural correspondence must cover MOST of the larger tree. A few
	// coincidentally similar nodes (a shared nav row, a generic container) are
	// not a copied structure: below half coverage the signal is zero, so shared
	// styles/behavior alone cannot carry an unrelated pair into a verdict.
	const coverage = pairs.length / refSize;
	const score = coverage >= 0.5 ? total / refSize : 0;
	return { score, quality: pairs.length > 0 ? total / pairs.length : 0, matched: pairs.length, refSize, pairs };
};

const isInformative = (node) => !!node && (node.tag !== "fragment" || (node.children || []).some(isInformative));

const classTokensDiffer = (a, b) => {
	const A = new Set(a || []);
	const B = new Set(b || []);
	if (A.size === 0 && B.size === 0) return false;
	for (const token of A) if (!B.has(token)) return true;
	for (const token of B) if (!A.has(token)) return true;

	return false;
};

const treeSimilarity = (a, b) => {
	const result = bestChain(a, b);
	// A genuine partial duplicate is a *faithful copy*: every matched node closely
	// resembles its counterpart. The average `quality` alone is not enough — a weak
	// generic container (div>div>strong) can ride along with one strong node and push
	// the average up while the chain as a whole is not a real copy. The minimum
	// per-node similarity exposes that weak link.
	let minNodeSim = 1;
	for (const [x, y] of result.pairs) {
		const sim = nodeSimilarity(x, y);
		if (sim < minNodeSim) minNodeSim = sim;
	}
	return {
		score: result.score,
		quality: result.quality,
		minNodeSim,
		detail: {
			similarity: result.score,
			quality: result.quality,
			minNodeSim,
			chainSize: result.chainSize,
			refSize: result.refSize,
			pairs: result.pairs.length,
		},
	};
};

const firstReal = (node) => {
	if (!node) return null;
	if (node.tag === "fragment" || node.tag === "children" || node.tag === "text") {
		for (const child of node.children || []) {
			const found = firstReal(child);
			if (found) return found;
		}
		return null;
	}
	return node;
};

const rootSimilarity = (a, b) => {
	const ra = firstReal(a);
	const rb = firstReal(b);
	if (!ra || !rb) return { score: 0, detail: { rootSim: 0 } };

	return { score: nodeSimilarity(ra, rb), detail: { rootSim: nodeSimilarity(ra, rb) } };
};

const MIN_CROSS_TAG_CLASS_OVERLAP = 3;

const rootClassOverlap = (candidate, canon) => {
	const rt = firstReal(candidate.tree);
	if (!rt) return 0;
	const partToks = new Set(
		String(rt.className || "")
			.split(/\s+/)
			.filter(Boolean),
	);
	const canonToks = new Set(canon.rawClasses || []);
	let n = 0;
	for (const t of partToks) if (canonToks.has(t)) n += 1;

	return n;
};

const matchStructure = (candidate, canon) => {
	const cand = candidate.dom && candidate.dom.tree;
	const target = canon.dom && canon.dom.tree;
	const mode = candidate.partial ? "partial" : "tree";
	const applicable = isInformative(cand) || isInformative(target);
	let score = 0;
	let detail = null;
	if (applicable && cand && target) {
		if (candidate.partial) {
			const singleton = nodeCount(target) === 1;
			const partNodes = nodeCount(cand);
			const classesDiffer = classTokensDiffer(candidate.rawClasses, canon.rawClasses);
			if (singleton) {
				const ra = firstReal(cand);
				const rb = firstReal(target);
				const partTag = ra ? ra.tag : "";
				const canonTag = rb ? rb.tag : "";
				const crossTag =
					GENERIC_CONTAINER_TAGS.has(partTag) && GENERIC_CONTAINER_TAGS.has(canonTag) && partTag !== canonTag;
				if (crossTag) {
					const overlap = rootClassOverlap(candidate, canon);
					if (overlap < MIN_CROSS_TAG_CLASS_OVERLAP) {
						score = 0;
						detail = { singleton, crossTag, overlap, rejected: true };
					} else {
						score = Math.min(0.9, 0.5 + 0.05 * overlap);
						detail = { singleton, crossTag, overlap };
					}
				} else if (partNodes > 4) {
					score = 0;
					detail = { singleton, partNodes, leafVsWrapper: true };
				} else {
					const { score: q, detail: d } = rootSimilarity(cand, target);
					score = Math.min(q, classesDiffer ? NEAR_IDENTICAL_CEILING : 1);
					detail = { ...d, singleton, classesDiffer };
				}
			} else {
				const { quality, minNodeSim, detail: d } = treeSimilarity(cand, target);
				const sizeFactor = Math.min(1, nodeCount(target) / nodeCount(cand));
				const base = quality * sizeFactor;

				if (minNodeSim < MIN_PARTIAL_NODE_SIM) {
					score = 0;
					detail = { ...d, singleton, sizeFactor, classesDiffer, rejected: true, reason: "node-sim-below-floor" };
				} else {
					score = Math.min(base, classesDiffer ? NEAR_IDENTICAL_CEILING : 1);
					detail = { ...d, singleton, sizeFactor, classesDiffer };
				}
			}
		} else {
			// Full-tree alignment: every branch of both trees can match, not just
			// the single best root-to-leaf chain (a wide page is many branches).
			const result = alignTrees(cand, target);
			const stats = cssStats(result.pairs);
			const classesDiffer = classTokensDiffer(candidate.rawClasses, canon.rawClasses);
			const ceiling = classesDiffer ? NEAR_IDENTICAL_CEILING : 1;
			score = Math.max(0, Math.min(result.score, ceiling) - CONFLICT_PENALTY * stats.ratio);
			// WHICH nodes correspond: the aligned tag pairs with their source lines,
			// so the report can name the intersection instead of a bare count.
			const nodes = result.pairs.map(([x, y]) => ({
				left: x.tag,
				right: y.tag,
				leftLine: x.line ?? null,
				rightLine: y.line ?? null,
			}));
			detail = {
				similarity: result.score,
				quality: result.quality,
				chainSize: result.matched,
				refSize: result.refSize,
				ceiling,
				classesDiffer,
				conflicts: stats.conflicts,
				conflictRatio: stats.ratio,
				agreement: stats.agreement,
				nodes,
			};
		}
	}

	return { score, applicable, evidence: { mode, ...(detail || {}) } };
};

// ── A PROVABLE CEILING ON THE FULL-TREE SCORE ───────────────────────────────
//
// `alignTrees` scores a pair as `total / max(n, m)`, where `n` and `m` are the
// sizes of the two flattened node lists and `total` is the SUM of
// `nodeSimilarity` values over an order-preserving matching. Every term is ≤ 1
// and every matched node is consumed on both sides, so at most `min(n, m)` terms
// can contribute:
//
//     total ≤ min(n, m)   ⇒   score ≤ min(n, m) / max(n, m)
//
// (and the score is 0 outright when coverage falls under half). Two list sizes
// therefore bound this group WITHOUT the O(n·m) alignment — that is what lets a
// caller carry a proven ceiling for it instead of the pessimistic 1. Only the
// full-tree mode has this ceiling: a partial match has a singleton branch that
// scores by class overlap, not by alignment.
const structureScoreUpperBound = (candidate, canon) => {
	const xs = chainListCached(candidate && candidate.dom && candidate.dom.tree);
	const ys = chainListCached(canon && canon.dom && canon.dom.tree);
	const refSize = Math.max(xs.length, ys.length);

	return refSize === 0 ? 0 : Math.min(xs.length, ys.length) / refSize;
};

export {
	matchStructure,
	bestChain,
	alignTrees,
	chainList,
	nodeSimilarity,
	chainListCached,
	nodeCountCached,
	structureScoreUpperBound,
};
