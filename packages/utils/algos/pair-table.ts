"use strict";

// ── "ARE THESE TWO LABELS THE SAME THING?" AS A TABLE ───────────────────────
//
// The vocabulary is a short list of GROUPS of interchangeable labels:
// `[template, bin]`, `[cond, if, try]`, … The question "are these two labels the
// same mechanism?" is asked in the innermost loop of every comparison between two
// labels, and
// answering it by scanning every group of the list is a linear search there — in
// a repo-wide scan that is tens of millions of linear searches for a handful of
// distinct answers.
//
// The answer depends on the two labels only, so it is a TABLE: `same(a, b)` is
// one map lookup. The groups stay the source of truth; the table is built from
// them once.
//
// SEMANTICS KEPT FROM THE GROUP SCAN: a label matches itself exactly when some
// group lists it (`groups.some(g => g.includes(a) && g.includes(b))` answers true
// for `a === b` inside a group), so `same(x, x)` is true for grouped labels and
// false for unknown ones. Symmetry is not assumed — it is built in both
// directions.
//
// What is deliberately NOT here: which labels belong together (the caller owns
// the vocabulary) and what a match is worth (the caller owns the weights).

export type PairTable = {
	/** True when some group lists both labels — including a grouped label with itself. */
	readonly same: (a: string, b: string) => boolean;
	/** Every label grouped with `a`, in group order, `a` itself excluded. */
	readonly partners: (a: string) => readonly string[];
	/** `a` followed by its partners: the whole family of one label. */
	readonly family: (a: string) => readonly string[];
};

const createPairTable = (groups: readonly (readonly string[])[]): PairTable => {
	const families = new Map<string, Set<string>>();
	for (const group of groups) {
		for (const label of group) {
			const seen = families.get(label);
			if (seen) {
				for (const other of group) seen.add(other);
				continue;
			}
			families.set(label, new Set(group));
		}
	}

	const partnersCache = new Map<string, readonly string[]>();
	const familyCache = new Map<string, readonly string[]>();
	const partners = (a: string): readonly string[] => {
		let value = partnersCache.get(a);
		if (!value) {
			const seen = families.get(a);
			value = seen ? Array.from(seen).filter((label) => label !== a) : [];
			partnersCache.set(a, value);
		}

		return value;
	};
	const family = (a: string): readonly string[] => {
		let value = familyCache.get(a);
		if (!value) {
			value = [a, ...partners(a)];
			familyCache.set(a, value);
		}

		return value;
	};
	const same = (a: string, b: string): boolean => families.get(a)?.has(b) ?? false;

	return { same, partners, family };
};

export { createPairTable };
