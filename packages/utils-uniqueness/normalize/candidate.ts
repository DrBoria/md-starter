"use strict";

import { buildSignature } from "./signature";
import * as tree_ from "./tree";
import { buildControlFlow } from "./control-flow";
import { buildAst } from "./ast";

// One site per (name, line, column): the declaration half comes from the raw
// descriptor and the body half from the tree, and the two overlap by design —
// a `const` in the body is in both. A name written once must not be counted
// twice, or the name bag stops describing the code.
const uniqueSites = (sites) => {
	const seen = new Set();
	return sites.filter((site) => {
		const key = `${site.name}\u0000${site.line}\u0000${site.column}`;
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
};

// ---------------------------------------------------------------------------
// Candidate identity.
//
// A `path#name` key is NOT unique: two anonymous arrows written on the SAME line
// both get `foo#anon@30`. The COLUMN is what tells them apart, so every map that
// holds candidates keys by `path#name@line:column` through THIS helper — one
// string format, so a miss is a real miss and never a formatting difference.
// ---------------------------------------------------------------------------

const candidateKey = (item) => `${item?.path ?? ""}#${item?.name ?? ""}@${item?.line ?? ""}:${item?.column ?? ""}`;

// The position-free identity, used ONLY as a fallback for a finding place that
// was recorded without a column (older code paths): every candidate that shares
// this file and name.
const candidateNameKey = (item) => `${item?.path ?? ""}#${item?.name ?? ""}`;

const flatType = (value) =>
	String(value ?? "")
		.replace(/\s+/g, " ")
		.trim();

// Build the two maps every lookup needs in one pass: the unique key, and the
// path#name bucket the column-less fallback scans.
const candidateIndex = (list) => {
	const byKey = new Map();
	const byName = new Map();
	for (const item of list ?? []) {
		if (!item) continue;
		byKey.set(candidateKey(item), item);
		const nameKey = candidateNameKey(item);
		const bucket = byName.get(nameKey);
		if (bucket) bucket.push(item);
		else byName.set(nameKey, [item]);
	}

	return { byKey, byName };
};

// Resolve the exact candidate a finding place names. Exact position first; when
// the place has no column, narrow by line (and, if still ambiguous, by the
// return type the finding recorded), then fall back to the first declaration
// (overloads resolve to the same body).
const lookupCandidate = (index, place, expectedReturnType = null) => {
	if (!index || !place) return null;
	if (place.line != null && place.column != null) {
		const exact = index.byKey.get(candidateKey(place));
		if (exact) return exact;
	}
	const same = index.byName.get(candidateNameKey(place)) ?? [];
	if (same.length === 0) return null;
	if (same.length === 1) return same[0];
	if (place.column != null) {
		const byColumn = same.filter((item) => item.column === place.column);
		if (byColumn.length === 1) return byColumn[0];
	}
	if (place.line != null) {
		const byLine = same.filter((item) => item.line === place.line);
		if (byLine.length === 1) return byLine[0];
		if (byLine.length > 1 && expectedReturnType != null) {
			const wanted = flatType(expectedReturnType);
			const matched = byLine.find((item) => flatType(item.returnType) === wanted);
			if (matched) return matched;
		}
		if (byLine.length > 0) return byLine[0];
	}

	return same[0];
};

// ---------------------------------------------------------------------------
// buildCandidate(descriptor, config)
//
// A descriptor is the raw, framework-neutral function record produced by
// playgrounds/typescript.js. The candidate is the fully-normalized form that
// all four matcher groups consume. Comparison only happens on candidates,
// i.e. after normalization and unrolling — never on raw source.
// ---------------------------------------------------------------------------

const buildCandidate = (descriptor, config) => {
	const body = descriptor.bodyTree;

	return {
		...descriptor,
		partial: !!descriptor.partial,
		// The four normalized views the matchers read.
		signature: buildSignature(descriptor),
		tree: tree_.normalizeTree(body),
		controlFlow: buildControlFlow(descriptor),
		ast: buildAst(descriptor),
		// The structural answers — one value each, never a pair of halves:
		//   names        every name the function DECLARES, with line and column
		//                (its own name, its parameters, its body's declarations)
		//   sideEffects  what it does to the world, with the sentence per effect
		//   calls        the call targets it names
		//   nodes        how big it is
		//   structure    whether the shape is worth comparing, and on what evidence
		names: uniqueSites([...(descriptor.declaredSites ?? []), ...tree_.names(body)]),
		sideEffects: tree_.sideEffects(body, descriptor.flags),
		calls: tree_.callTargets(body),
		nodes: tree_.nodes(body),
		structure: tree_.structure(body),
	};
};

// A "part" candidate (a contiguous block inside a function body) is treated as
// a partial duplicate — the matchers restrict the canonical side to the part.
const buildPartCandidate = (part, config) => buildCandidate({ ...part, partial: true }, config);

export { buildCandidate, buildPartCandidate, candidateKey, candidateNameKey, candidateIndex, lookupCandidate };
