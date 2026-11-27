"use strict";

// ONE finding, built from what a checker states. A producer states the repair
// structurally (`to` boxes, `path`, `ask`) and `findingFrom` carries it as
// `data.repair` — the SAME object the CLI prints and the picture draws. A
// producer that only wrote a sentence still ends up with a repair (`rules` with
// no destination), so downstream never has to guess what a sentence meant.
//
// The report spec is the engine's own (`ReportObject`); the substitution is the
// shared template walk; the repair shape is the ONE contract in entities/repair.

import { repair } from "./asks";
import { substitute, type TemplateVars } from "@md-code/follow-architecture/utils/template.js";
import { isObj, type FieldValue } from "@md-code/follow-architecture/utils/field.js";
import { stringField, numberField } from "@md-code/follow-architecture/utils/read-field.js";
import { resolveReference } from "@md-code/follow-architecture/utils/resolve.js";
import type { FindingItem, FindingFrom, FindingHighlight } from "@md-code/follow-architecture/entities/findings.js";
import type { ReportObject } from "@md-code/follow-architecture/entities/architecture.js";

// The fix text a spec states: a bare string, or the structured `{ message }`.
const fixTextOf = (spec: ReportObject): string | null => {
	const fix = spec.fix;
	if (typeof fix === "string") return fix;
	return isObj(fix) ? stringField(fix, "message") || null : null;
};

const renderSpec = (
	spec: ReportObject | string,
	vars: TemplateVars,
): { message: string | null; fix: string | null } => {
	if (typeof spec === "string") return { message: substitute(spec, vars), fix: null };
	const message = spec.description ?? spec.message ?? null;
	const fixText = fixTextOf(spec);
	return {
		message: message != null ? substitute(message, vars) : null,
		fix: fixText != null ? substitute(fixText, vars) : null,
	};
};

// The spec a finding item carries: an explicit `report`, or the legacy flat
// `message`/`fix` spelling on the item itself.
const specOf = (item: FindingItem): ReportObject | string | null => {
	if (item.report != null) return item.report;
	const message = item.message ?? "";
	const fix = item.fix ?? "";
	// The legacy flat spelling carries the WHOLE item as the spec — its `ask`,
	// `to`, `from`, `path` are the repair the producer stated, not only words.
	if (message || fix) return { ...item, message: message || null, fix: fix || null };
	return null;
};

// The place a spec names: `place` (already resolved) or `path`, never parsed
// out of the sentence. A string spec names no place.
const placeOf = (spec: ReportObject | string | null): string | null =>
	resolveReference(
		spec,
		(s) => (typeof s === "string" ? null : s),
		(s) => s.place ?? s.path ?? null,
	);

// The finding's identity and subject: what it is about, and which entity.
const subjectOf = (
	item: FindingItem,
	key: string,
	vars: TemplateVars,
): { what: string | null; entity: string | null } => ({
	what: stringField(vars, "what") || null,
	entity: /^entity:([^:]+)/.exec(key)?.[1] ?? item.entity ?? null,
});

// The message and fix sentences a finding carries: the rendered spec's, or the
// run's own vars, or the fallback.
const scopeOf = (vars: TemplateVars, place: string | null): TemplateVars =>
	place ? { ...vars, destination: place } : vars;

const sentencesOf = (
	item: FindingItem,
	vars: TemplateVars,
): { message: string; fix: string | null; place: string | null; spec: ReportObject | null } => {
	const spec = specOf(item);
	const place = placeOf(spec);
	const rep = spec != null ? renderSpec(spec, scopeOf(vars, place)) : null;
	return {
		message: rep?.message ?? (stringField(vars, "message") || "architecture violation"),
		fix: rep?.fix ?? (stringField(vars, "fix") || null),
		place,
		spec: spec != null && typeof spec !== "string" ? spec : null,
	};
};

// The evidence bag with the stated repair attached — the SAME object the CLI
// prints and the picture draws.
const dataOf = (item: FindingItem, spec: ReportObject | null, fix: string | null, place: string | null): FieldValue => {
	const stated =
		spec != null
			? repair({ code: spec.code ?? spec.ask, fix }, { to: spec.to ?? [], from: spec.from ?? null, path: place })
			: null;
	const evidence = isObj(item.data) ? item.data : null;
	return stated ? { ...(evidence ?? {}), repair: { ...stated, text: fix } } : evidence;
};

// The span a matched fact named (set by the report-vars walk), so the browser can
// highlight the exact offending text in the sentence. Absent when none was named.
const highlightOf = (vars: TemplateVars): FindingHighlight | null => {
	const text = stringField(vars, "highlightText");
	const start = numberField(vars, "spanStart", -1);
	const end = numberField(vars, "spanEnd", -1);
	if (!text || start < 0 || end < start) return null;

	return { text, start, end, kind: stringField(vars, "highlightKind") || "problem" };
};

const findingFrom: FindingFrom = (...args) => {
	const [item, rule, node, key, vars] = args;
	const { message, fix, place, spec } = sentencesOf(item, vars);
	const highlight = highlightOf(vars);
	return {
		file: stringField(vars, "path") || node,
		node,
		rule,
		key: item.key ?? key,
		dedupeKey: key,
		data: dataOf(item, spec, fix, place),
		...subjectOf(item, key, vars),
		message,
		fix,
		pos: { line: item.line ?? 1, column: 1 },
		...(highlight ? { highlight } : {}),
	};
};

export { findingFrom, renderSpec, substitute };
