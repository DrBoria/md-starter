"use strict";

// Applies the filter registry to raw matches.
//
// Each filter is either a plain `{ name, test(match) }` (test returns a reason
// string when the match must be dropped, or null to keep it) or a factory
// `{ name, makeTest(tuning) }` that produces such a test from the tuning.
// A match survives only if no filter rejects it.

import * as dropInheritance from "./inheritance.js";
import * as dropUsages from "./usages.js";
import * as dropStoreLinked from "./store-linked.js";
import * as frameworkResidual from "./framework-residual.js";
import * as dropSameSymbol from "./same-symbol.js";

const REGISTRY: any[] = [dropInheritance, dropUsages, dropStoreLinked, frameworkResidual, dropSameSymbol];

const applyFilters = (matches, { tuning }: any = {}) => {
	const tests = REGISTRY.map((f) => ({
		name: f.name,
		test: typeof f.makeTest === "function" ? f.makeTest(tuning) : f.test,
	}));

	const kept = [];
	const dropped = [];
	for (const match of matches || []) {
		let reason = null;
		let filter = null;
		for (const t of tests) {
			const r = t.test(match);
			if (r) {
				reason = r;
				filter = t.name;
				break;
			}
		}
		if (reason) dropped.push({ ...match, reason, filter });
		else kept.push(match);
	}

	return { kept, dropped };
};

export {  applyFilters, REGISTRY  };
