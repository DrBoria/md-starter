"use strict";

// ── The per-run comparison cache ────────────────────────────────────────────
//
// Owner's rule: the comparison step must not recompute the same comparison
// twice. The memo is keyed by the two sides' CONTENT — never by the file path
// and never by the object identity: the same shape copied from `a.ts` into
// `b.ts` is the SAME comparison, and two paths that happen to hold the same
// content must not be compared twice.
//
// `contentKey` serializes exactly the fields the matchers read (name, kind,
// properties with their canonical types, method names + signature, heritage,
// alias, literal values and the value tree), so an entity reached through a
// different path serializes to the same key. The per-entity WeakMap below is
// only a LOCAL memo for serializing an entity once per run — the comparison
// memo itself is keyed by the content hash.
//
// The cache lives in the run's own context: `main.run` builds ONE and hands it
// to `matchPairs` / `matchEntityAgainst` via `opts.comparisonCache`, then calls
// `clear()` in `finally`. It is NEVER module-global, so two runs cannot share a
// verdict.

import { createHash } from "node:crypto";

const list = (value) => (Array.isArray(value) ? value : []);

/** The content of an entity, as the matchers see it — path-free and stable. */
const contentKey = (entity) => {
	const e = entity || {};
	const properties = list(e.properties).map((p) => [p?.name ?? null, p?.type ?? null, p?.optional ?? null]);
	const methods = list(e.methods).map((m) => [
		m?.name ?? null,
		m?.paramTypes ?? m?.params ?? null,
		m?.returnType ?? null,
	]);

	return JSON.stringify([
		e.kind ?? null,
		e.name ?? null,
		properties,
		methods,
		e.extends ?? null,
		e.implements ?? null,
		e.aliasOf ?? null,
		e.values ?? null,
		e.valueTree ?? null,
	]);
};

/**
 * The 16-hex comparison key of a pair of entity content keys. The two keys are
 * sorted canonically: A→B and B→A are the SAME comparison, so both directions
 * share one entry.
 */
const pairHash = (leftKey, rightKey) =>
	createHash("sha256").update([leftKey, rightKey].sort().join("\u0000")).digest("hex").slice(0, 16);

/** A fresh cache for ONE run: identical comparisons return the first result. */
const createComparisonCache = () => {
	const memo = new Map<string, any>();
	let keys = new WeakMap<object, string>();
	const keyOf = (entity): string => {
		if (!entity || typeof entity !== "object") return contentKey(entity);
		let key = keys.get(entity);
		if (key === undefined) {
			key = contentKey(entity);
			keys.set(entity, key);
		}

		return key;
	};
	let hits = 0;
	let misses = 0;
	const compare = (left, right, compute: () => any): any => {
		const id = pairHash(keyOf(left), keyOf(right));
		const cached = memo.get(id);
		if (cached !== undefined) {
			hits += 1;

			return cached;
		}
		misses += 1;
		const value = compute();
		memo.set(id, value);

		return value;
	};

	const clear = () => {
		memo.clear();
		keys = new WeakMap();
		hits = 0;
		misses = 0;
	};

	return { compare, keyOf, clear, stats: () => ({ size: memo.size, hits, misses }) };
};

export { contentKey, pairHash, createComparisonCache };
