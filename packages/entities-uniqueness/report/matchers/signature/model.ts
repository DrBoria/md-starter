"use strict";

// The SIGNATURE model: the entity NAME plus, for methods the two entities
// CORRESPOND on (exact name or near-miss rename — the same pairing the methods
// matcher uses), whether the parameter TYPES and return types agree. A name is
// part of a signature, so the entity names are the first row here (there is no
// separate Name group). One row per corresponding method, `same` when the
// canonical shape key matches.

import { score, sigKey, shapesAgree, signatureFacts } from "@md-code/entities-uniqueness/matcher/signature.js";
import { correspondMethods } from "@md-code/entities-uniqueness/matcher/method-pairs.js";
import { score as nameScore, tokenize } from "@md-code/entities-uniqueness/matcher/name.js";
import { ignoredOf } from "@md-code/entities-uniqueness/report/matchers/effective.js";

const byName = (methods, ignored: Set<string>) => {
	const map = new Map();
	for (const m of methods ?? []) if (m && m.name && !ignored.has(m.name)) map.set(m.name, m);

	return map;
};

const build = (left, right, opts = {}) => {
	if (!left || !right) return null;
	// Only the effective methods are compared: an ignored member never gets a
	// signature row (and so never a ribbon / red mark).
	const ignored = ignoredOf(opts);
	const A = byName(left.methods, ignored);
	const B = byName(right.methods, ignored);
	const { pairs } = correspondMethods(new Set(A.keys()), new Set(B.keys()));
	const rows = pairs.map((p) => {
		const a = A.get(p.left);
		const b = B.get(p.right);
		const ka = sigKey(a);
		const kb = sigKey(b);
		// The matcher's OWN per-position verdicts — the report places ribbons for
		// exactly these facts instead of re-comparing types itself.
		const facts = signatureFacts(a, b);

		return {
			name: p.left,
			left: {
				key: ka,
				params: a.params ?? [],
				paramTypes: a.paramTypes ?? [],
				returnType: a.returnType ?? "",
				...(a.line ? { line: a.line } : {}),
			},
			right: {
				key: kb,
				params: b.params ?? [],
				paramTypes: b.paramTypes ?? [],
				returnType: b.returnType ?? "",
				...(b.line ? { line: b.line } : {}),
			},
			// Per-parameter-position agreement + the return verdict, one fact each.
			paramFacts: facts.params,
			returnSame: facts.returnType.same,
			same: shapesAgree(a, b),
			sim: p.sim,
			...(p.exact ? {} : { renamed: p.right }),
		};
	});
	const signal = score(left, right, opts);

	// The entity-name comparison (tokens + edit distance) lives inside Signature.
	const name = nameScore(left, right, opts);
	const aTokens = tokenize(left.name ?? "");
	const bTokens = tokenize(right.name ?? "");
	const bSet = new Set(bTokens);
	const nameModel = {
		left: { name: left.name ?? "", tokens: aTokens },
		right: { name: right.name ?? "", tokens: bTokens },
		common: aTokens.filter((t) => bSet.has(t)),
		score: name.score,
		hasEvidence: name.hasEvidence,
		evidence: name.evidence,
	};

	return {
		rows,
		sharedCount: rows.length,
		matchingCount: rows.filter((r) => r.same).length,
		name: nameModel,
		score: signal.score,
		hasEvidence: signal.hasEvidence,
		evidence: signal.evidence,
	};
};

export { build };
