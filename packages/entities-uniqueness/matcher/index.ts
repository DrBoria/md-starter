"use strict";

// Aggregates the per-signal matchers into a single signal bundle.
//
// Each signal reports { score, hasEvidence, evidence } so the decision maker
// can weight them and explain its verdict. See ./properties.js, ./methods.js,
// ./signature.js, ./values.js, ./inheritance.js for the individual matchers.
//
// `name` is computed too, but it is NOT a verdict tab: it is the always-on bonus
// the decision-maker folds into the signature verdict (a name is part of a
// signature). The report shows it inside the Signature group, never on its own.

import * as properties from "./properties.js";
import * as methods from "./methods.js";
import * as signature from "./signature.js";
import * as values from "./values.js";
import * as name from "./name.js";
import * as inheritance from "./inheritance.js";
import { createComparisonCache } from "./comparison-cache";

// The comparison itself. With a per-run cache in `opts.comparisonCache` (see
// ./comparison-cache.ts) an identical comparison — same content on both sides,
// whatever paths it came from — is computed once and reused.
const compareSignals = (a, b, opts: any = {}): any => ({
	properties: properties.score(a, b, opts),
	methods: methods.score(a, b, opts),
	signature: signature.score(a, b, opts),
	values: values.score(a, b, opts),
	inheritance: inheritance.score(a, b, opts),
	name: name.score(a, b, opts),
});

const matchSignals = (a, b, opts: any = {}): Record<string, any> =>
	opts.comparisonCache
		? opts.comparisonCache.compare(a, b, () => compareSignals(a, b, opts))
		: compareSignals(a, b, opts);

export { matchSignals, createComparisonCache, properties, methods, signature, values, name, inheritance };
