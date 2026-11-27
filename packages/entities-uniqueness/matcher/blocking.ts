"use strict";

// ── BLOCKING: FEATURES, PAIR COUNTS, AND PROVABLE UPPER BOUNDS ──────────────
//
// The full scan used to call `matchSignals` on every unordered pair — at 1.5k
// entities that is ~1.1M comparisons and almost all of the run's time and
// memory. This module replaces the blind double loop with a JOIN over shared
// features, plus an UPPER BOUND of what `decide` could possibly return for a
// pair. The bound is the pruning rule, so it has to be a proof, not a guess.
//
// THE PROOF.
//
// `decide` reports a pair when one of these holds:
//
//   (A1) alias          a.aliasOf === b.name (or the reverse)      → error 0.9
//   (A2) sameValueSet   both `values` non-empty, equal size, A ⊆ B  → error 0.95
//   (A3) storeModelCopy one side `type` with ≥3 props, other `storeModel`,
//                       overlap ≥ 0.6, typeAgreement ≥ 0.75         → error ≥ 0.95
//   (A4) valuesIdentical  the value TREES are identical             → error 0.93
//   (A5) values-only    no structural evidence, values score ≥ warn
//   (A6) identicalShape equal kinds, ≥3 props each, overlap = 1,
//                       typeAgreement = 1, name score ≥ 0.6         → error 0.92
//   (A7) the weighted blend: 0.15·name + Σ_k score_k·(w_k/Σ_evid·w)·0.85
//                       reaching the warn threshold.
//
// Every one of them requires at least one SHARED feature:
//   A1 shares the alias name; A2/A4/A5 share a literal value or a value-tree
//   label; A3/A6 share property names (A3: overlap ≥ 0.6 of ≥3 props → ≥2
//   shared; A6: overlap = 1 with ≥3 props → ≥3 shared); A7 needs one weighted
//   signal with score > 0, and each of properties/methods/signature/inheritance
//   is 0 without a shared name/base.
//
// For A7 the score of every signal is bounded from above by a function of the
// SHARED-NAME COUNTS alone:
//   properties  0.6·j + 0.4·o with j = inter/union, o = inter/min (each further
//               factor of `properties.score` — the type discount, the generic,
//               tiny-shape, single-shared and brand discounts — is ≤ 1);
//   methods     the same shape, with `inter` replaced by the paired weight,
//               which is at most Σ_class min(countA, countB) over the classes of
//               method names the pairer could join (see `nameClasses`);
//   signature   match/shared ≤ 1, and ≤ 0.7 when at most one name can be paired;
//   inheritance 1 when the pair shares a heritage name, else 0 (the closure and
//               the own-name insertion only ADD shared names);
//   values      weight 0 ⇒ it never contributes to the blend at all.
// Since Σ_k score_k·(w_k/Σ_evid·w) is a weighted average, it is at most
// max_k bound_k, so
//
//   confidence ≤ 0.15·name + 0.85·max_k bound_k,                     (★)
//
// and `decide` rounds the confidence with Math.round: anything below
// 0.345 − 1e-9 cannot round up to the lowest reported tier (0.35). A pair is
// therefore dropped only when (★) with the EXACT name score is below that cut AND
// none of A1–A6 can fire — A1 is restored by an explicit lookup, A2–A5 need a
// shared value/label, A3/A6 need ≥2 shared property names of the right kinds.
//
// Nothing here decides a verdict: a surviving pair goes through the real
// `matchSignals` + `decide`, so the result is identical to the brute force.

import { createInvertedIndex, createUnionFind, hash32 } from "@md-code/utils/algos";
import { ignoredOf } from "./properties";
import { countNodes } from "./values";
import { levenshtein } from "./name";

// Feature spaces. A handle is `space · 2^32 + hash(text)`, so the space of a
// handle is recoverable from the handle itself and two handles from different
// spaces can never collide. Inside one space a hash collision merely MERGES two
// features, which inflates a shared count — i.e. it can only loosen a bound,
// never tighten it, so it cannot make the prune unsound.
const SPACE = {
	props: 1,
	propsRaw: 2,
	methodClass: 3,
	sigClass: 4,
	heritage: 5,
	labels: 6,
	valueStrings: 7,
};
const SPACE_STEP = 4294967296;
const handle = (space: number, text: string): number => space * SPACE_STEP + hash32(text);
const spaceOf = (feature: number): number => Math.floor(feature / SPACE_STEP);

/** The lowest confidence `decide` still reports, minus the rounding slack. */
const WARN_CUT = 0.345 - 1e-9;

type PairCounts = {
	/** shared non-ignored property names */
	p: number;
	/** shared property names, ignores NOT applied (A3/A6 need the raw overlap) */
	pr: number;
	/** Σ_class min(countA, countB) over method-name classes */
	mc: number;
	/** the same, over the RAW method names (signature pairs raw names) */
	sc: number;
	/** shared heritage names (closure ∪ own name) */
	h: number;
	/** Σ_label min(countA, countB) over value-tree labels */
	lb: number;
	/** Σ_value min(countA, countB) over closed value-set literals */
	vs: number;
};

type EntityBlock = {
	/** The entity's own name — the `name` signal is the only one not blocked. */
	name: string;
	featureIds: number[];
	/** Multiplicity of a feature inside THIS entity (labels, value literals, classes). */
	counts: Map<number, number>;
	/** |non-ignored property names| */
	props: number;
	/** |property names|, ignores not applied */
	propsRaw: number;
	/** |filtered method names| — the set `methods.score` reads */
	methods: number;
	/** countNodes(valueTree) — the denominator floor of `values.score` */
	valueNodes: number;
	/** |values| (closed value set) */
	values: number;
	isType: boolean;
	isStore: boolean;
	typeProps: number;
};

type Blocks = { blocks: EntityBlock[] };

const emptyCounts = (): PairCounts => ({ p: 0, pr: 0, mc: 0, sc: 0, h: 0, lb: 0, vs: 0 });

// ── Method-name classes ─────────────────────────────────────────────────────
//
// `method-pairs.ts` pairs two method names when `sim = 1 − lev/maxLen ≥ 0.8`
// (optionally through the ceremony-prefix rule). The class relation below is a
// SUPERSET of that: same name, same 4-character case-insensitive prefix, or a
// length-compatible pair whose shared-bigram count passes the standard q-gram
// bound and whose real similarity is ≥ 0.8. Over-approximating is what keeps
// the bound sound — a wrongly separated class could only make it too tight.

const bigramsOf = (text: string): Set<string> => {
	const out = new Set<string>();
	for (let i = 0; i + 1 < text.length; i += 1) out.add(text.slice(i, i + 2));

	return out;
};

const NEAR_MISS_FLOOR = 0.8;
const PREFIX_LENGTH = 4;

const nameClasses = (names: string[]): Map<string, number> => {
	const list = Array.from(new Set(names));
	const index = new Map<string, number>();
	list.forEach((name, i) => index.set(name, i));
	const uf = createUnionFind(list.length);

	// Same ceremony prefix: `prefixPairs` accepts a uniform prefix ≥ 4 chars.
	const byPrefix = new Map<string, number[]>();
	list.forEach((name, i) => {
		const key = name.toLowerCase().slice(0, PREFIX_LENGTH);
		if (key.length < PREFIX_LENGTH) return;
		const bucket = byPrefix.get(key);
		if (bucket) bucket.push(i);
		else byPrefix.set(key, [i]);
	});
	byPrefix.forEach((bucket) => {
		for (let k = 1; k < bucket.length; k += 1) uf.union(bucket[0], bucket[k]);
	});

	// Near-miss pairs: a length filter, then the q-gram bound, then the real
	// distance. The lowercased strings are what `simOf` compares.
	const lower = list.map((name) => name.toLowerCase());
	const grams = lower.map((name) => bigramsOf(name));
	for (let i = 0; i < list.length; i += 1) {
		for (let j = i + 1; j < list.length; j += 1) {
			// Ceremony prefix: `prefixPairs` joins `prefix + Name` with `name` when the
			// prefix is at least 4 characters long. It matches case-insensitively at
			// the END of the longer name, so "one name is a suffix of the other" is a
			// sound over-approximation of that pairing.
			const short = lower[i].length <= lower[j].length ? lower[i] : lower[j];
			const long = lower[i].length <= lower[j].length ? lower[j] : lower[i];
			if (long.length - short.length >= PREFIX_LENGTH && long.endsWith(short)) {
				uf.union(i, j);
				continue;
			}
			const maxLen = Math.max(lower[i].length, lower[j].length);
			if (maxLen === 0) {
				uf.union(i, j);
				continue;
			}
			const slack = 1 - NEAR_MISS_FLOOR;
			if (Math.abs(lower[i].length - lower[j].length) / maxLen > slack) continue;
			const edits = Math.floor(slack * maxLen);
			const needed = maxLen - 1 - 2 * edits;
			if (needed > 0) {
				let shared = 0;
				grams[i].forEach((gram) => {
					if (grams[j].has(gram)) shared += 1;
				});
				if (shared < needed) continue;
			}
			if (1 - levenshtein(lower[i], lower[j]) / maxLen >= NEAR_MISS_FLOOR) uf.union(i, j);
		}
	}

	const classes = new Map<string, number>();
	list.forEach((name) => classes.set(name, uf.find(index.get(name) as number)));

	return classes;
};

// ── Value-tree labels ───────────────────────────────────────────────────────
//
// A matched node always pairs a node with a node of the SAME label: a primitive
// by its literal, an opaque by its text, a function with any function (markers),
// an array with an equal-length array, an object with an equal-arity object
// (both the key-union and the positional "renamed" mode require equal arity).
// Unresolved references are neutral in `walk` — they are skipped, never matched.
const labelTree = (node, add: (label: string) => void): void => {
	if (node == null || typeof node !== "object") {
		add("null:");

		return;
	}
	const kind = node.kind;
	if (kind === "unresolved") return;
	if (kind === "primitive") {
		add(`p:${node.value}`);

		return;
	}
	if (kind === "opaque") {
		add(`o:${node.text}`);

		return;
	}
	if (kind === "function") {
		add("fn:");

		return;
	}
	if (kind === "array") {
		const items = node.items || [];
		add(`a:${items.length}`);
		for (const item of items) labelTree(item, add);

		return;
	}
	if (kind === "object") {
		const entries = node.entries || {};
		const keys = Object.keys(entries);
		add(`b:${keys.length}`);
		for (const key of keys) labelTree(entries[key], add);
	}
};

const listOf = (value) => (Array.isArray(value) ? value : []);

const buildBlock = (entity, ignored: Set<string>, classes: Map<string, number>): EntityBlock => {
	const features = new Set<number>();
	const counts = new Map<number, number>();
	const bump = (feature: number) => {
		features.add(feature);
		counts.set(feature, (counts.get(feature) || 0) + 1);
	};
	const once = (feature: number) => {
		features.add(feature);
		if (!counts.has(feature)) counts.set(feature, 1);
	};

	const props = listOf(entity.properties);
	const rawNames = new Set<string>();
	const names = new Set<string>();
	for (const prop of props) {
		if (!prop || !prop.name) continue;
		rawNames.add(prop.name);
		if (!ignored.has(prop.name)) names.add(prop.name);
	}
	rawNames.forEach((name) => once(handle(SPACE.propsRaw, name)));
	names.forEach((name) => once(handle(SPACE.props, name)));

	const methods = listOf(entity.methods);
	const methodNames = new Set<string>();
	const rawMethodNames = new Set<string>();
	for (const method of methods) {
		const name = method && method.name;
		if (!name) continue;
		rawMethodNames.add(name);
		if (name === "new" || name === "call" || ignored.has(name)) continue;
		methodNames.add(name);
	}
	// One class handle per DISTINCT name, carrying the entity's count in that
	// class: the paired weight is bounded by Σ_class min(countA, countB), and a
	// shared class already covers an exact name match.
	methodNames.forEach((name) => bump(handle(SPACE.methodClass, String(classes.get(name)))));
	rawMethodNames.forEach((name) => bump(handle(SPACE.sigClass, String(classes.get(name)))));

	// The heritage space is the direct bases PLUS the entity's own name: the
	// effective sets of `heritage.ts` insert a side's own name when the other side
	// descends from it, so the own name has to be a feature of its own entity.
	const heritage = new Set<string>();
	if (entity.name) heritage.add(String(entity.name));
	for (const base of heritageOf(entity)) heritage.add(base);
	heritage.forEach((name) => once(handle(SPACE.heritage, name)));

	for (const value of listOf(entity.values)) bump(handle(SPACE.valueStrings, String(value)));
	if (entity.valueTree) labelTree(entity.valueTree, (label) => bump(handle(SPACE.labels, label)));

	return {
		name: String(entity.name || ""),
		featureIds: Array.from(features),
		counts,
		props: names.size,
		propsRaw: rawNames.size,
		methods: methodNames.size,
		valueNodes: entity.valueTree ? countNodes(entity.valueTree) : 0,
		values: listOf(entity.values).length,
		isType: entity.kind === "type",
		isStore: Boolean(entity.storeModel),
		typeProps: props.filter((prop) => prop && prop.name).length,
	};
};

const heritageOf = (entity): string[] => {
	const out = [];
	for (const base of listOf(entity.extends))
		if (typeof base === "string" && base.length > 0) out.push(base.replace(/<[\s\S]*$/, "").trim());
	for (const base of listOf(entity.implements))
		if (typeof base === "string" && base.length > 0) out.push(base.replace(/<[\s\S]*$/, "").trim());

	return out;
};

// A blocking build depends only on (entities, ignored list) — both `matchPairs`
// and `findCandidates` walk the same array in one run, so the features are built
// once and shared. The pairs themselves are NOT cached: each consumer needs its
// own counters and frees them when it is done.
const cache = new WeakMap<object, { ignored: Set<string>; blocks: Blocks }>();

/** Features + per-entity sizes for one run. Built once per (entities, ignored). */
const blocksFor = (entities, ignoredMembers): Blocks => {
	const ignored = ignoredOf(ignoredMembers);
	const cached = cache.get(entities);
	if (cached && cached.ignored === ignored) return cached.blocks;

	// One vocabulary for both method sets: the classes must cover every name the
	// pairer can see, filtered or raw.
	const vocabulary: string[] = [];
	for (const entity of entities)
		for (const method of listOf(entity && entity.methods)) if (method && method.name) vocabulary.push(method.name);
	const classes = nameClasses(vocabulary);
	const blocks = entities.map((entity) => buildBlock(entity, ignored, classes));
	const result = { blocks };

	cache.set(entities, { ignored, blocks: result });

	return result;
};

/** Every unordered pair that shares at least one feature, with its shared counts. */
const pairCounts = (entities, blocks: EntityBlock[]): Map<number, PairCounts> => {
	const n = entities.length;
	const index = createInvertedIndex();
	for (let i = 0; i < n; i += 1) index.addAll(blocks[i].featureIds, i);
	const out = new Map<number, PairCounts>();
	index.forEachCooccurrence((a, b, feature) => {
		const key = a * n + b;
		let entry = out.get(key);
		if (!entry) {
			entry = emptyCounts();
			out.set(key, entry);
		}
		const space = spaceOf(feature);
		if (space === SPACE.props) entry.p += 1;
		else if (space === SPACE.propsRaw) entry.pr += 1;
		else if (space === SPACE.heritage) entry.h += 1;
		else {
			const ca = blocks[a].counts.get(feature) || 0;
			const cb = blocks[b].counts.get(feature) || 0;
			const shared = Math.min(ca, cb);
			if (space === SPACE.methodClass) entry.mc += shared;
			else if (space === SPACE.sigClass) entry.sc += shared;
			else if (space === SPACE.labels) entry.lb += shared;
			else if (space === SPACE.valueStrings) entry.vs += shared;
		}
	});

	return out;
};

/**
 * Pairs that the alias fast path (A1) can report. They are added explicitly:
 * an alias pair shares no other feature, so the join would never enumerate it
 * and the bound of (★) does not cover a fast path that bypasses the blend.
 */
const aliasPairs = (entities, n: number): Set<number> => {
	const byName = new Map<string, number[]>();
	entities.forEach((entity, i) => {
		const name = entity && entity.name;
		if (!name) return;
		const bucket = byName.get(name);
		if (bucket) bucket.push(i);
		else byName.set(name, [i]);
	});
	const out = new Set<number>();
	entities.forEach((entity, i) => {
		const alias = entity && entity.aliasOf;
		if (!alias) return;
		for (const j of byName.get(alias) || []) {
			if (j === i) continue;
			out.add(Math.min(i, j) * n + Math.max(i, j));
		}
	});

	return out;
};

const propBound = (inter: number, a: number, b: number): number => {
	const min = Math.min(a, b);
	if (min === 0) return 0;
	const union = a + b - inter;
	const j = union === 0 ? 0 : inter / union;
	const o = inter / min;

	return Math.min(1, 0.6 * j + 0.4 * o);
};

const methodBound = (mass: number, a: number, b: number): number => {
	const min = Math.min(a, b);
	if (min === 0) return 0;
	const paired = Math.min(mass, min);
	const union = a + b - paired;
	const j = union === 0 ? 0 : paired / union;
	const o = paired / min;

	return Math.min(1, 0.6 * j + 0.4 * o);
};

const signatureBound = (mass: number): number => (mass >= 2 ? 1 : mass === 1 ? 1 - 0.3 : 0);

/** The largest contribution ANY weighted signal can make to the blend. */
const identityBound = (a: EntityBlock, b: EntityBlock, counts: PairCounts): number => {
	// Raw (unrounded) bounds: `properties.score` rounds only its evidence, so a
	// rounded-down bound could sit below the score it is supposed to dominate.
	return Math.max(
		propBound(counts.p, a.props, b.props),
		methodBound(counts.mc, a.methods, b.methods),
		signatureBound(counts.sc),
		counts.h > 0 ? 1 : 0,
	);
};

/** True when one of the off-blend branches (A2–A6) still needs an exact look. */
const needsExactLook = (a: EntityBlock, b: EntityBlock, counts: PairCounts): boolean => {
	// A6: overlap = 1 with ≥3 props on both sides ⇒ ≥3 shared raw names.
	if (counts.pr >= 3) return true;
	// A3: one side a `type` with ≥3 props, the other a store model, overlap ≥ 0.6
	// of the smaller shape — at least 2 shared raw names.
	if (counts.pr >= 2 && ((a.isType && a.typeProps >= 3 && b.isStore) || (b.isType && b.typeProps >= 3 && a.isStore)))
		return true;
	// A2/A4/A5: any shared literal or any shared value-tree label.
	if (counts.vs > 0) return true;
	if (counts.lb > 0) return true;

	return false;
};

/**
 * The blend bound of (★) with a given name score. `decide` rounds the total, so
 * anything strictly below 0.345 cannot reach the 0.35 tier.
 */
const blendBound = (nameScore: number, identity: number): number => 0.15 * nameScore + 0.85 * identity;

/** A cheap upper bound of the name score from the lengths alone (no DP). */
const nameUpperBound = (a: string, b: string): number => {
	const maxLen = Math.max(a.length, b.length);
	if (maxLen === 0) return 1;

	return 0.5 * (1 - Math.abs(a.length - b.length) / maxLen) + 0.5;
};

export {
	SPACE,
	WARN_CUT,
	blocksFor,
	pairCounts,
	aliasPairs,
	identityBound,
	needsExactLook,
	blendBound,
	nameUpperBound,
	propBound,
	methodBound,
	signatureBound,
	labelTree,
	nameClasses,
};
export type { PairCounts, EntityBlock, Blocks };
