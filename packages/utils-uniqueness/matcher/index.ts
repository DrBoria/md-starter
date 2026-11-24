"use strict";

import { matchSignature } from "./signature";
import { matchStructure } from "./structure";
import { matchAst } from "./tree";
import { matchControlFlow } from "./control-flow";

// For a partial candidate (a block inside a function body), restrict the
// canonical side to the comparable sub-signals so the part is not penalized
// for the canonical function's surrounding scaffolding.
const restrictTo = (candidate, canon) => {
	if (!candidate.partial) return canon;
	const calls = new Set(candidate.calls || []);
	const sharedCalls = (canon.calls || []).filter((c) => calls.has(c));

	return {
		...canon,
		calls: sharedCalls,
		sharedSideEffects: canon.sideEffects.filter((effect) => candidate.sideEffects.some((own) => own.key === effect.key)),
	};
};

const matchSignals = (candidate, canon, opts) => {
	const target = restrictTo(candidate, canon);
	// WHICH WEIGHT ONE MATCH IS WORTH is the engine's default (`RELIABILITY`), and the
	// owner can set any of them from the ESLint config: `weights.evidence: { type: 0.3 }`.
	// The evidence LIMITS (`CONSTANT`s inside the maths) can be overridden the same
	// way: `limits: { VERDICT_BETA: 2 }`. Both are handed down as OVERRIDE maps, so a
	// matcher never reaches for configuration.
	const matcherOptions = { reliability: opts?.reliability ?? {}, limits: opts?.limits ?? {} };

	return {
		signature: matchSignature(candidate, target, matcherOptions),
		structure: matchStructure(candidate, target, matcherOptions),
		ast: matchAst(candidate, target, matcherOptions),
		controlFlow: matchControlFlow(candidate, target, matcherOptions),
	};
};

export {  matchSignals  };
