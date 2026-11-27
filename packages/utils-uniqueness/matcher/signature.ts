"use strict";

import { namesOf, commonNames, nameSimilarity } from "@md-code/utils-uniqueness/normalize/words.js";
import { compareObjects } from "@md-code/utils-uniqueness/normalize/object.js";
import { roleOf } from "@md-code/utils-uniqueness/normalize/signature.js";
import { GROUP_WEIGHT, RELIABILITY, coverageScore } from "@md-code/utils-uniqueness/evidence.js";

// ---------------------------------------------------------------------------
// Group 1 — Signature / Parameters. WEIGHTED COVERAGE.
//
//   score = Σ weight(matched facts) / Σ weight(facts of the LARGER side)
//
// The scored facts are:
//   · the parameter TYPES, position by position (deep compareObjects);
//   · the declared RETURN TYPE (deep);
//   · the RETURN VALUES the body hands back (deep, best-match pairing);
//   · the names the body DECLARES (by name — a multiset);
//   · the WORDS of the function name.
//
// A matched fact weighs `RELIABILITY[kind]` and fills the numerator; a fact only
// one side has, or one whose type/value DEEP-DIFFERS, only lengthens the larger
// side's denominator. Parameter NAMES are labels, not facts — a renamed copy is
// still a copy — so they never enter the name category.
// ---------------------------------------------------------------------------

// ── ASYNC IS A MECHANISM, NOT AN OPERATION ─────────────────────────────────
//
// An `async` function and a `.then` chain are the SAME work through the same
// Promise boundary. When exactly one side is `async`, the declared `Promise<T>` on
// one side and `T` on the other is the value handed back through that boundary —
// not a different operation. So a return type and a return role are compared on
// their UNWRAPPED types, and their wrapper never refutes.
const unwrapPromise = (text) => {
	let inner = String(text ?? "").trim();
	for (;;) {
		const match = /^Promise\s*<([\s\S]*)>$/i.exec(inner);
		if (!match) return inner;
		inner = match[1].trim();
	}
};
// The STRUCTURED counterpart: `<T>` is the single type argument of a `Promise`.
const unwrapPromiseNode = (node) => {
	if (node && node.kind === "generic" && String(node.name).toLowerCase() === "promise" && (node.args ?? []).length > 0)
		return unwrapPromiseNode(node.args[0]);

	return node;
};
const roleOfReturn = (node, typeText) =>
	roleOf(node ? unwrapPromiseNode(node) : { kind: "named", name: unwrapPromise(typeText) });

// ── ONE COMPARATOR FOR EVERY TYPE ─────────────────────────────────────────
//
// A return value, a parameter type and a declared return type are all compared by
// the SAME deep comparator over the structured trees the checker produced. When a
// side has no tree (a hand-built fixture), the DISPLAY text is compared for exact
// equality — never parsed. 1 = deep-equal, 0.5 = weak (`any`/`unknown` on one side),
// 0 = different.
const typesCompare = (leftNode, leftText, rightNode, rightText) => {
	if (leftNode && rightNode) return compareObjects(leftNode, rightNode);

	return String(leftText ?? "")
		.replace(/\s+/g, " ")
		.trim() ===
		String(rightText ?? "")
			.replace(/\s+/g, " ")
			.trim()
		? 1
		: 0;
};

// The DISPLAY share of the returned values — kept for the report model, which
// paints it; the score no longer reads it.
const returnsSimOf = (a, b) => {
	const left = a ?? [];
	const right = b ?? [];
	if (left.length === 0 && right.length === 0) return 1;
	if (left.length === 0 || right.length === 0) return 0;

	const typed = [...left, ...right].every((value) => typeof value.type === "string" && value.type !== "");
	if (typed) {
		const total = Math.max(left.length, right.length);
		let sum = 0;
		for (let at = 0; at < total; at += 1) {
			const here = left[at];
			const there = right[at];
			if (!here || !there) continue;
			sum += typesCompare(unwrapPromiseNode(here.typeNode), here.type, unwrapPromiseNode(there.typeNode), there.type);
		}

		return sum / total;
	}

	const leftShapes = left.map((value) => value.shape).sort();
	const rightShapes = right.map((value) => value.shape).sort();
	if (leftShapes.length === rightShapes.length && leftShapes.every((shape, at) => shape === rightShapes[at])) return 1;

	const leftRoles = new Set(left.map((value) => value.role));
	const rightRoles = new Set(right.map((value) => value.role));
	const common = [...leftRoles].filter((role) => rightRoles.has(role)).length;
	const union = new Set([...leftRoles, ...rightRoles]).size;

	return union === 0 ? 1 : 0.55 * (common / union);
};

// ── THE FACTS, COMPUTED ONCE ───────────────────────────────────────────────
//
// The SCORE and the PICTURE must agree about WHICH fact matched: if the matcher
// counts a deep-equal inferred type in the numerator, the report has to draw it
// as a match, not as a text-equality mismatch. So the deep comparisons live here
// once — `matchSignature` counts these facts and `report/matchers/signature`
// draws exactly the same list.
//
// `cmp` is the comparator's answer (1 equal, 0.5 weak, 0 different); `same` is
// the score's reading of it (only a deep-equal 1 counts as matched).
const signatureFacts = (candidate, canon) => {
	const cs = candidate?.signature;
	const ns = canon?.signature;
	const partial = !!candidate?.partial;
	const asyncMismatch = !!cs?.flags?.async !== !!ns?.flags?.async;

	// ── PARAMETER TYPES (POSITIONAL, DEEP) ──────────────────────────────────
	const paramText = (param) =>
		String(param?.type ?? "")
			.replace(/\s+/g, " ")
			.trim()
			.toLowerCase();
	const leftParams = cs?.params ?? [];
	const rightParams = ns?.params ?? [];
	const params = [];
	for (let at = 0; at < Math.max(leftParams.length, rightParams.length); at += 1) {
		const lp = leftParams[at] ?? null;
		const rp = rightParams[at] ?? null;
		const cmp = lp && rp ? typesCompare(lp.typeNode, paramText(lp), rp.typeNode, paramText(rp)) : 0;
		params.push({ index: at, left: lp, right: rp, cmp, same: cmp === 1 });
	}

	// ── DECLARED RETURN TYPE (DEEP) ─────────────────────────────────────────
	const typeText = (side) =>
		String(side?.returns?.type ?? "")
			.replace(/\s+/g, " ")
			.trim()
			.toLowerCase();
	const typePresent = (type) => type !== "" && type !== "?";
	const leftType = typeText(cs);
	const rightType = typeText(ns);
	const leftDeclNode = cs?.returns?.typeNode ?? null;
	const rightDeclNode = ns?.returns?.typeNode ?? null;
	const cmp =
		typePresent(leftType) && typePresent(rightType)
			? asyncMismatch
				? typesCompare(
						unwrapPromiseNode(leftDeclNode),
						unwrapPromise(leftType),
						unwrapPromiseNode(rightDeclNode),
						unwrapPromise(rightType),
					)
				: typesCompare(leftDeclNode, leftType, rightDeclNode, rightType)
			: 0;
	const returnType = {
		left: leftType,
		right: rightType,
		leftPresent: typePresent(leftType),
		rightPresent: typePresent(rightType),
		present: typePresent(leftType) || typePresent(rightType),
		cmp,
		same: cmp === 1,
	};

	// ── RETURN VALUES (DEEP, BEST-MATCH PAIRING) ────────────────────────────
	const leftValues = cs?.returns?.values ?? [];
	const rightValues = ns?.returns?.values ?? [];
	const compareValues = (a, b) =>
		typesCompare(
			unwrapPromiseNode(a?.typeNode),
			unwrapPromise(a?.type),
			unwrapPromiseNode(b?.typeNode),
			unwrapPromise(b?.type),
		);
	const valuePairs = [];
	const rightUsed = new Set();
	let matchedReturns = 0;
	for (let at = 0; at < leftValues.length; at += 1) {
		const here = leftValues[at];
		let best = 0;
		let bestAt = -1;
		for (let other = 0; other < rightValues.length; other += 1) {
			if (rightUsed.has(other)) continue;
			const value = compareValues(here, rightValues[other]);
			if (value > best) {
				best = value;
				bestAt = other;
			}
		}
		if (bestAt >= 0) rightUsed.add(bestAt);
		if (bestAt >= 0 && best === 1) matchedReturns += 1;
		valuePairs.push({
			leftIndex: at,
			rightIndex: bestAt,
			cmp: bestAt >= 0 ? best : 0,
			same: bestAt >= 0 && best === 1,
		});
	}
	const totalReturns = partial ? leftValues.length : Math.max(leftValues.length, rightValues.length);

	return {
		partial,
		asyncMismatch,
		params,
		returnType,
		leftValues,
		rightValues,
		valuePairs,
		matchedReturns,
		totalReturns,
	};
};

const matchSignature = (candidate, canon, opts: any = {}) => {
	const reliability: any = opts.reliability ?? {};
	const cs = candidate.signature;
	const ns = canon.signature;
	const facts = signatureFacts(candidate, canon);
	// PARTIAL INTERFACE EXEMPTION. A part (a block inside a body) has no interface
	// of its own: no parameters, no declared return type. The canonical function's
	// interface facts therefore lie OUTSIDE the part's construct — their absence is
	// not evidence against it. For a partial, every denominator counts only the
	// CANDIDATE side's own facts.
	const partial = !!candidate.partial;
	// Exactly one side crosses an async boundary: the Promise wrapper never refutes.
	const asyncMismatch = !!cs?.flags?.async !== !!ns?.flags?.async;
	const worth = (kind) => reliability[kind] ?? RELIABILITY[kind] ?? GROUP_WEIGHT.signature;

	let matchedWeight = 0;
	let totalWeight = 0;
	const add = (matched, total, kind) => {
		matchedWeight += matched * worth(kind);
		totalWeight += total * worth(kind);
	};

	// ── DECLARED NAMES (BY NAME) ────────────────────────────────────────────
	// Every name the BODY declares, per kind, as a multiset. Parameter names and
	// the function's own name are LABELS, not interface facts, so they are excluded.
	const LABEL_KINDS = new Set(["param", "function"]);
	const bagByKind = (source) => {
		const bags = new Map();
		for (const site of source?.names ?? []) {
			if (LABEL_KINDS.has(site.kind)) continue;
			const bag = bags.get(site.kind) ?? new Map();
			bag.set(site.name, (bag.get(site.name) ?? 0) + 1);
			bags.set(site.kind, bag);
		}

		return bags;
	};
	const leftBags = bagByKind(candidate);
	const rightBags = bagByKind(canon);
	let matchedNames = 0;
	let totalNames = 0;
	for (const kind of new Set([...leftBags.keys(), ...rightBags.keys()])) {
		const left = leftBags.get(kind) ?? new Map();
		const right = rightBags.get(kind) ?? new Map();
		const leftCount = [...left.values()].reduce((sum, n) => sum + n, 0);
		const rightCount = [...right.values()].reduce((sum, n) => sum + n, 0);
		let matched = 0;
		for (const [name, count] of left) matched += Math.min(count, right.get(name) ?? 0);
		matchedNames += matched;
		totalNames += partial ? leftCount : Math.max(leftCount, rightCount);
	}
	add(matchedNames, totalNames, "name");

	// ── PARAMETER TYPES (POSITIONAL, DEEP) ──────────────────────────────────
	// The per-position comparison lives in `signatureFacts`, so the report draws
	// the SAME matched/unmatched facts the score counts.
	const matchedParams = facts.params.filter((fact) => fact.same).length;
	const totalParams = facts.params.length;
	add(matchedParams, totalParams, "type");

	// ── DECLARED RETURN TYPE (DEEP) ─────────────────────────────────────────
	const leftType = facts.returnType.left;
	const rightType = facts.returnType.right;
	const sameReturnType = facts.returnType.same;
	const returnTypePresent = facts.returnType.present;
	const returnTypeMatched = sameReturnType ? 1 : 0;
	add(returnTypeMatched, returnTypePresent ? 1 : 0, "returnType");

	// ── RETURN VALUES (DEEP, BEST-MATCH PAIRING) ────────────────────────────
	const leftValues = facts.leftValues;
	const rightValues = facts.rightValues;
	const matchedReturns = facts.matchedReturns;
	const totalReturns = facts.totalReturns;
	add(matchedReturns, totalReturns, "return");

	// ── FUNCTION-NAME WORDS ─────────────────────────────────────────────────
	const nameWords = nameSimilarity(candidate.name ?? "", canon.name ?? "");
	const matchedWords = nameWords.common.length;
	const totalWords = partial ? nameWords.left.length : Math.max(nameWords.left.length, nameWords.right.length);
	add(matchedWords, totalWords, "name-word");

	// ── THE RETURN ROLE (a VETO flag, not a scored fact) ───────────────────
	let returnRoleMatch;
	if (partial) {
		const ownRoles = leftValues.map((value) => value.role);
		const canonRole = roleOfReturn(ns?.returns?.typeNode, ns?.returns?.type);
		returnRoleMatch = ownRoles.length === 0 || ownRoles.every((role) => role === canonRole);
	} else {
		const leftRole = asyncMismatch ? roleOfReturn(cs?.returns?.typeNode, cs?.returns?.type) : cs?.returns?.role;
		const rightRole = asyncMismatch ? roleOfReturn(ns?.returns?.typeNode, ns?.returns?.type) : ns?.returns?.role;
		returnRoleMatch = leftRole === rightRole;
	}

	const sameShape = cs?.shapeHash !== "" && cs?.shapeHash === ns?.shapeHash;
	const shared = commonNames(namesOf(candidate), namesOf(canon));

	return {
		score: coverageScore(matchedWeight, totalWeight),
		evidence: {
			commonNames: shared.slice(0, 40),
			sameReturnType,
			returnRoleMatch,
			sameShape,
			returnTypes: [leftType, rightType],
			nameWords: nameWords.common,
			matchedNames,
			totalNames,
			// The fact counts behind the score, per category — the report draws exactly
			// these facts as lanes and stubs.
			paramMatched: matchedParams,
			paramTotal: totalParams,
			returnTypeMatched,
			returnTypeTotal: returnTypePresent ? 1 : 0,
			returnValueMatched: matchedReturns,
			returnValueTotal: totalReturns,
			wordMatched: matchedWords,
			wordTotal: totalWords,
			matchedWeight: Math.round(matchedWeight * 1000) / 1000,
			totalWeight: Math.round(totalWeight * 1000) / 1000,
		},
	};
};

export { matchSignature, returnsSimOf, signatureFacts };
