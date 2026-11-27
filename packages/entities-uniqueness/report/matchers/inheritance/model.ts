"use strict";

// The INHERITANCE model: the two heritage sets (extends ∪ implements), the bases
// they share, and the ALIAS fact (`type X = Y`). `extends` may be a single string
// or an array; normalize both to a list so a single base is not spread into
// characters. An alias is shown as its own row so the board can draw the link.

import { score } from "@md-code/entities-uniqueness/matcher/inheritance.js";
import { effectiveHeritage } from "@md-code/entities-uniqueness/matcher/heritage.js";
import { ignoredOf } from "@md-code/entities-uniqueness/report/matchers/effective.js";

const listOf = (value) => (value == null ? [] : Array.isArray(value) ? value : [value]);

const heritage = (entity) => [...new Set([...listOf(entity.extends), ...listOf(entity.implements)])];

const build = (left, right, opts: any = {}) => {
	if (!left || !right) return null;
	const ignored = ignoredOf(opts);
	const signal = score(left, right, opts);
	// With the entity index the rows show the TRANSITIVE closure (the same sets
	// the score used); without it, the direct heritage. Ignored member names are
	// never shown as heritage rows either.
	const effective = opts.entities ? effectiveHeritage(left, right, opts.entities) : null;
	const A = (effective ? [...effective.A] : heritage(left)).filter((name) => !ignored.has(name));
	const B = (effective ? [...effective.B] : heritage(right)).filter((name) => !ignored.has(name));
	const bSet = new Set(B);
	const names = [...new Set([...A, ...B])];
	const rows = names.map((name) => ({
		name,
		left: A.includes(name),
		right: bSet.has(name),
		shared: A.includes(name) && bSet.has(name),
	}));

	// The alias fact, if any: which side is the alias and which is the target.
	const alias = signal.evidence.alias ?? null;

	return {
		rows,
		left: A,
		right: B,
		shared: A.filter((x) => bSet.has(x)),
		alias,
		score: signal.score,
		hasEvidence: signal.hasEvidence,
		evidence: signal.evidence,
	};
};

export { build };
