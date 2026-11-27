"use strict";

// The sentence each GATE produces when it fires.
//
// A gate is a rule ("AST must agree", "the body is too small"), and the report
// owes the reader the reason a high score stopped short of "duplicate". The
// templates live with the rest of the wording; the floors are read from
// `GATE_LIMITS` so the sentence can never quote a number the engine no longer
// uses.

import { VETO, GATE_LIMITS } from "@md-code/utils-uniqueness/constants.js";
import { PHRASES, fill } from "./phrases";
import { num } from "./format";

const floor = (value) => value.toFixed(2);

const GATE_PHRASES = Object.freeze({
	[VETO.Ast]: (d) => fill(PHRASES.vetoAst, { score: num(d.ast), floor: floor(GATE_LIMITS.AST_VETO_THRESHOLD) }),
	[VETO.FindLookup]: (d) =>
		fill(PHRASES.vetoAst, { score: num(d.ast), floor: floor(GATE_LIMITS.FIND_LOOKUP_AST_VETO) }),
	[VETO.Template]: (d) => fill(PHRASES.vetoAst, { score: num(d.ast), floor: floor(GATE_LIMITS.TEMPLATE_AST_VETO) }),
	[VETO.ReturnRole]: () => PHRASES.vetoReturn,
	[VETO.Small]: (d) => fill(PHRASES.vetoSmall, { nodes: d.nodes ?? GATE_LIMITS.MIN_DUPLICATE_NODES }),
	[VETO.ShortBody]: (d) => fill(PHRASES.vetoSmall, { nodes: d.nodes ?? GATE_LIMITS.SHORT_BODY_NODES }),
	[VETO.NoInterface]: (d) => fill(PHRASES.vetoInterface, { score: num(d.signature) }),
	[VETO.PartAstFloor]: (d) => fill(PHRASES.vetoAst, { score: num(d.ast), floor: floor(GATE_LIMITS.PART_AST_FLOOR) }),
	// The law, in words: agreement on one or two elements is not a verdict.
	[VETO.ThinEvidence]: () =>
		`Too little evidence: the pair matched with fewer than ${GATE_LIMITS.MIN_EVIDENCE_PIECES} independent pieces, and one or two repeating matched elements can never make a duplicate.`,
});

const gatePhrase = (veto, context) => {
	const phrase = GATE_PHRASES[veto];
	return phrase ? phrase(context) : null;
};

export { GATE_PHRASES, gatePhrase };
