"use strict";

// SEMANTIC member links — WHAT corresponds, never WHERE the characters are.
//
// The model decides which member on the left is the same as which on the right
// (by name, and by type/signature for the key). It hands these to code-diff as
// `MemberLink`s; code-diff locates the names in the rows and computes the marks
// and twins. No character range is computed here — that is the view's job.
//
// The model DOES know the declaration LINE of each member (the parser reported
// it), so it passes that as a hint: the view anchors the highlight on the
// declaration, not on an earlier mention of the same word in a doc comment. And
// each signal highlights a DIFFERENT part of the member, so the Methods tab and
// the Signature tab are not the same picture:
//
//   properties   the property name on its declaration line
//   methods      the method NAME
//   signature    the method's PARAMETER LIST / return type (not the name)
//   values       the value leaves
//   inheritance  the extends / implements bases, and the alias target

import { wordOf } from "./word";
import { valuesLinks } from "./values";
import { factLinks, findKeyColon } from "./fact-links";
import type { FactSpec, SourceSpan } from "./fact-links";
import { pctLabel } from "@md-code/entities-uniqueness/evidence.js";
import { stringSimilarity, typeSimilarity } from "@md-code/utils/similarity/type-similarity";

// THE COLOR MODEL: a correspondence is a DUPLICATE — red, at the DEGREE the two
// written facts actually overlap. 100% prints the bare word; a partial fact
// prints its percent. The caption is generic TEXT — the law lives in
// `pieceWord`, not in a table of fact kinds.

// The facts a PROPERTY row pairs on. The name is one fact (identical by
// construction once a row is shared), the type another (`same` = the decision's
// semantic type agreement). Two facts = two ribbons on two ranges; a shared name
// with a differing type paints 100% on the name and 50% on the TYPE text.
const propertyFacts = (member): FactSpec[] => {
	// A NAME is a fact like any other: its degree is the similarity of the two
	// written names (an identical name naturally scores 1, a rename scores its
	// overlap) — never a hardcoded 1 for the kind.
	const nameDegree = member.shared
		? stringSimilarity(member.left?.name ?? member.name, member.right?.name ?? member.name)
		: 1;
	const facts: FactSpec[] = [
		{
			fact: "property-name",
			anchor: "name",
			label: wordOf("properties", 1),
			degree: nameDegree,
			shared: member.shared,
		},
	];
	// The type is only a compared fact when BOTH sides declare the member; a
	// one-sided property is already a unique stub on its name. Its degree is the
	// graduated similarity of the two written types, not a fixed 0.5.
	if (member.shared)
		facts.push({
			fact: "property-type",
			anchor: "type",
			label: wordOf("property types", 1),
			degree: typeSimilarity(member.left?.type ?? "", member.right?.type ?? ""),
			shared: true,
		});

	return facts;
};

// One link per PROPERTY FACT, each anchored on the exact range the decision
// compared: the name identifier and the written type after its colon.
const propertyLinks = (model, spans: { left?: SourceSpan | null; right?: SourceSpan | null } = {}) => {
	if (!model || !model.rows) return [];
	const links = [];
	for (const member of model.rows) {
		const leftName = member.left?.name ?? member.name;
		const rightName = member.right?.name ?? member.name;
		if (!leftName || !rightName) continue;
		links.push(
			...factLinks({ name: member.name, left: member.left, right: member.right }, propertyFacts(member), spans),
		);
	}

	return links;
};

// Methods: highlight the method NAME on its declaration line. A near-miss
// rename (`fetchTicket` ↔ `fetchTirket`) is a partial duplicate at its edit
// similarity — red with that percent; each side anchors its own spelling.
// A method on one side only is a green stub (unique).
const methodLinks = (model) => {
	if (!model || !model.rows) return [];
	const links = [];
	for (const member of model.rows) {
		const leftName = member.left?.name ?? member.name;
		const rightName = member.right?.name ?? member.name;
		if (!leftName || !rightName) continue;
		const shared = member.shared === true;
		links.push({
			connectionId: `same:method:${member.name}`,
			label: shared ? pctLabel(wordOf("methods", 1), member.sim ?? 1) : wordOf("methods", 1),
			tone: shared ? "same" : "differs",
			leftColumn: "0",
			rightColumn: "1",
			left: { name: leftName, key: leftName, ...(member.left?.line ? { line: member.left.line } : {}) },
			right: { name: rightName, key: rightName, ...(member.right?.line ? { line: member.right.line } : {}) },
		});
	}

	return links;
};

// Signature: highlight the PARAMETER LIST (the first parameter, or the return
// type when there are no parameters) — a DIFFERENT range than the method name, so
// the Signature tab is not a copy of the Methods tab. The entity name is linked
// too (a name is part of a signature).
//
// The anchor must be a word that actually appears in the source line. A parameter
// name is such a word; a canonical return type may carry an `import("…")` prefix
// and array/generic markers, so it is reduced to its base identifier.
const returnTypeName = (returnType) => {
	if (!returnType || returnType === "void") return null;
	// Strip import("…"). prefixes, then array/generic/union decorations, and take
	// the last identifier-like token (the type's own name).
	const cleaned = String(returnType).replace(/import\("[^"]*"\)\.?/g, "");
	const match = cleaned.match(/[A-Za-z_$][\w$]*/g);
	if (!match || match.length === 0) return null;

	return match[match.length - 1];
};

const spanStart = (span): number => Number(span?.startLine ?? 1);

// The written TYPE range of one parameter: after the parameter's `:` on the
// declaration line (or the next few lines of a wrapped signature). Located with
// the shared colon locator, never by re-parsing the source here.
const paramTypeRange = (paramName, typeText, line, span) => {
	if (line == null || !span?.lines) return null;
	const rel = Number(line) - spanStart(span);
	if (!Number.isFinite(rel) || rel < 0 || rel >= span.lines.length) return null;
	const at = findKeyColon(String(paramName ?? ""), span.lines, { line: rel, col: 0 });
	if (!at) return null;
	const text = span.lines[at.line] ?? "";
	let from = at.col;
	while (/\s/.test(text[from] ?? "")) from += 1;
	const canonical = String(typeText ?? "").trim();
	if (canonical) {
		const hit = text.indexOf(canonical, from);
		if (hit >= 0) return { line: spanStart(span) + at.line, from: hit, to: hit + canonical.length };
	}
	let to = from;
	while (to < text.length && !/[,)]/.test(text[to] ?? "")) to += 1;

	return to > from ? { line: spanStart(span) + at.line, from, to } : null;
};

// One parameter POSITION's end: the type range when written, otherwise the
// parameter name (an inferred type still has a written anchor).
const paramEnd = (side, fact) => {
	if (!side) return null;
	const paramName = String(side.params?.[fact.index] ?? "");
	const typeText = String(side.paramTypes?.[fact.index] ?? "");
	const range = paramTypeRange(paramName, typeText, side.line, side.span);
	const name = range ? typeText || paramName : paramName;
	if (!name) return null;

	return {
		name,
		key: `${side.key ?? "signature"}#param:${fact.index + 1}`,
		...(range ? { line: range.line, from: range.from, to: range.to } : side.line != null ? { line: side.line } : {}),
	};
};

// The RETURN TYPE end: the written text after the closing `)` when present,
// otherwise the type's base identifier as a word anchor.
const returnEnd = (side) => {
	if (!side) return null;
	const typeText = String(side.returnType ?? "");
	const line = side.line;
	if (line != null && typeText && typeText !== "void") {
		const rel = Number(line) - spanStart(side.span);
		if (side.span?.lines && rel >= 0 && rel < side.span.lines.length) {
			const text = side.span.lines[rel] ?? "";
			const close = text.lastIndexOf(")");
			const at = text.indexOf(typeText, close >= 0 ? close : 0);
			if (at >= 0)
				return {
					name: typeText,
					key: `${side.key ?? "signature"}#return`,
					line: spanStart(side.span) + rel,
					from: at,
					to: at + typeText.length,
				};
		}
	}
	const name = returnTypeName(typeText);
	if (!name) return null;

	return { name, key: `${side.key ?? "signature"}#return`, ...(line != null ? { line } : {}) };
};

// SIGNATURE = one ribbon PER PARAMETER POSITION (the matcher's own agreement
// for that position, anchored on that parameter's type range both sides) plus
// one ribbon for the return type. Each scored fact is its own ribbon, so a
// 100% first parameter never carries the second parameter's percent.
const signatureLinks = (model, spans: { left?: SourceSpan | null; right?: SourceSpan | null } = {}) => {
	if (!model || !model.rows) return [];
	const links = [];
	for (const row of model.rows) {
		const left = row.left ? { ...row.left, span: spans.left } : null;
		const right = row.right ? { ...row.right, span: spans.right } : null;
		const paramWord = wordOf("parameter types", 1);
		for (const fact of row.paramFacts ?? []) {
			if (!fact.leftPresent && !fact.rightPresent) continue;
			const leftEnd = fact.leftPresent ? paramEnd(left, fact) : null;
			const rightEnd = fact.rightPresent ? paramEnd(right, fact) : null;
			if (!leftEnd && !rightEnd) continue;
			const both = leftEnd !== null && rightEnd !== null;
			const degree = fact.same ? 1 : typeSimilarity(fact.left ?? "", fact.right ?? "");
			links.push({
				connectionId: `same:signature:${row.name}:param:${fact.index + 1}`,
				label: both ? pctLabel(paramWord, degree) : paramWord,
				tone: both ? "same" : "differs",
				leftColumn: "0",
				rightColumn: "1",
				left: leftEnd,
				right: rightEnd,
			});
		}
		const leftReturn = returnEnd(left);
		const rightReturn = returnEnd(right);
		if (leftReturn || rightReturn) {
			const both = leftReturn !== null && rightReturn !== null;
			const degree = row.returnSame ? 1 : typeSimilarity(left?.returnType ?? "", right?.returnType ?? "");
			links.push({
				connectionId: `same:signature:${row.name}:return`,
				label: both ? pctLabel(wordOf("return types", 1), degree) : wordOf("return types", 1),
				tone: both ? "same" : "differs",
				leftColumn: "0",
				rightColumn: "1",
				left: leftReturn,
				right: rightReturn,
			});
		}
	}
	// The entity names themselves (the declaration heads) — part of the signature.
	if (model.name && model.name.hasEvidence) {
		links.push({
			connectionId: "same:signature:name",
			label: pctLabel(wordOf("entity names", 1), model.name.score),
			tone: "same",
			leftColumn: "0",
			rightColumn: "1",
			left: { name: model.name.left.name },
			right: { name: model.name.right.name },
		});
	}

	return links;
};

const inheritanceLinks = (model, leftEntity, rightEntity) => {
	if (!model || !model.hasEvidence) return [];
	const links = [];
	// The alias fact: the alias name on one side, the target name on the other.
	// `aliasFact` orients the pair either way (the alias may be the LEFT or the
	// RIGHT entity), so place each name on the column of the entity that owns it —
	// otherwise the link points at words that are not in that column and no ribbon
	// is drawn.
	if (model.alias) {
		const aliasIsLeft = leftEntity && model.alias.alias === leftEntity.name;
		const leftName = aliasIsLeft ? model.alias.alias : model.alias.target;
		const rightName = aliasIsLeft ? model.alias.target : model.alias.alias;
		links.push({
			connectionId: "same:inheritance:alias",
			label: "alias",
			tone: "same",
			leftColumn: "0",
			rightColumn: "1",
			left: { name: leftName },
			right: { name: rightName },
		});
	}
	if (model.shared.length > 0) {
		const label = wordOf("shared bases", model.shared.length);
		for (const base of model.shared) {
			links.push({
				connectionId: `same:inheritance:${base}`,
				label,
				tone: "same",
				leftColumn: "0",
				rightColumn: "1",
				left: { name: base },
				right: { name: base },
			});
		}
	}

	return links;
};

// All links per signal, keyed by the SIGNAL the tab selects. Values links need
// the raw source spans to resolve each leaf's declaration line; properties and
// the per-position signature ribbons need them to anchor each fact on its exact
// written range.
const linksBySignal = (
	analysis,
	leftEntity,
	rightEntity,
	spans: { left?: SourceSpan | null; right?: SourceSpan | null } = {},
) => ({
	properties: propertyLinks(analysis.properties, spans),
	methods: methodLinks(analysis.methods),
	signature: signatureLinks(analysis.signature, spans),
	values: valuesLinks(analysis.values, spans.left, spans.right),
	inheritance: inheritanceLinks(analysis.inheritance, leftEntity, rightEntity),
});

export { linksBySignal, propertyLinks, methodLinks, signatureLinks, valuesLinks, inheritanceLinks };
