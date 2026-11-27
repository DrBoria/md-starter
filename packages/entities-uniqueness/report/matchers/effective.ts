"use strict";

// THE EFFECTIVE COMPARED-MEMBER SET — the ONE source of truth for what a pair
// actually compares.
//
// The engine's matchers score a pair over its NON-IGNORED members only: the
// config list `ignoredProperties` / `ignoredMembers` (id, name, key, …) is
// stripped before scoring. The report models used to be built from the RAW
// entities, so an ignored member (`id`) was still painted as a red
// correspondence — the decision-maker and the page disagreed.
//
// Every report model (properties, methods, signature, values, inheritance) and
// every link builder derives its rows from `ignoredOf(opts)` here, and the
// explain payload carries `effectiveMembers(...)` — so the UI can only ever show
// what the decision actually compared. No model re-derives a comparison of its
// own.

export type EntityLike = {
	name?: string;
	properties?: { name?: string }[];
	methods?: { name?: string }[];
	extends?: string | string[];
	implements?: string | string[];
	valueTree?: unknown;
};

type Opts = { ignoredMembers?: unknown };

/** The config-supplied ignore set. Never invented here — an empty list when the
 *  consumer did not ask to ignore anything. */
const ignoredOf = (opts: Opts = {}): Set<string> =>
	new Set(Array.isArray(opts.ignoredMembers) ? (opts.ignoredMembers as unknown[]).map(String) : []);

/** Whether a member name is ignored (and therefore compared by nobody). */
const isIgnored = (name: string | null | undefined, ignored: Set<string>): boolean => !!name && ignored.has(name);

/** The list form of an `extends` / `implements` field (single string or array). */
const listOf = (value: string | string[] | undefined): string[] =>
	value == null ? [] : Array.isArray(value) ? value : [value];

/** The effective member NAMES per group for one pair — the material the report
 *  may show as a correspondence. Each list is the union across both sides with
 *  the ignored members removed; `signature` mirrors the method names whose
 *  signatures are compared. Value-tree keys are collected at any depth (the
 *  models align on a key NAME, not a path), exactly as the matchers do. */
const effectiveMembers = (
	left: EntityLike | null | undefined,
	right: EntityLike | null | undefined,
	opts: Opts = {},
) => {
	const ignored = ignoredOf(opts);
	const properties = new Set<string>();
	const methods = new Set<string>();
	const values = new Set<string>();
	const inheritance = new Set<string>();
	const sides = [left, right].filter(Boolean) as EntityLike[];
	for (const entity of sides) {
		for (const property of entity.properties ?? [])
			if (property?.name && !ignored.has(property.name)) properties.add(property.name);
		for (const method of entity.methods ?? []) if (method?.name && !ignored.has(method.name)) methods.add(method.name);
		for (const base of [...listOf(entity.extends), ...listOf(entity.implements)])
			if (base && !ignored.has(base)) inheritance.add(base);
	}
	// Value-tree keys, walked with an explicit stack so no accumulator helper is
	// introduced outside this function.
	const pending: unknown[] = sides.map((entity) => entity.valueTree);
	while (pending.length > 0) {
		const node = pending.pop();
		if (node == null || typeof node !== "object") continue;
		const tree = node as { kind?: string; entries?: Record<string, unknown>; items?: unknown[] };
		if (tree.kind === "object" && tree.entries) {
			for (const [key, child] of Object.entries(tree.entries)) {
				if (!ignored.has(key)) values.add(key);
				pending.push(child);
			}
		} else if (tree.kind === "array" && Array.isArray(tree.items)) {
			for (const item of tree.items) pending.push(item);
		}
	}

	return {
		properties: [...properties],
		methods: [...methods],
		signature: [...methods],
		values: [...values],
		inheritance: [...inheritance],
	};
};

export { ignoredOf, isIgnored, effectiveMembers };
