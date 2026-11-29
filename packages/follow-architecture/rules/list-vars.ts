"use strict";

// The LIST half of the report-variable walk: a rule names a fact field, the
// engine narrows the list the same way the filter did, and every string the
// matched items carry becomes a placeholder. The walk follows the same path
// the filter took — through objects, through quantifiers, through `where`/`by`
// — so a message naming `{ <field> }` and the check itself cannot disagree.

import { matches, hitOf, COMPOSITION_OPS, isObj } from "@md-code/follow-architecture/entities/queries";
import { fieldOf, isList, type FieldValue } from "@md-code/follow-architecture/utils/field";
import { branchOf, listHit, type ReportVars } from "./vars";
import type { QueryScope } from "@md-code/follow-architecture/entities/architecture";

// The `where` narrowing of a list entry, when it has one: `{ where: { filter,
// by } }` narrows before `by` judges.
const narrowingOf = (sub: { readonly [key: string]: FieldValue }): { filter: FieldValue; by: FieldValue } | null => {
	const where = sub.where;
	if (!isObj(where) || !isObj(where.filter)) return null;

	return { filter: where.filter, by: where.by };
};

// The items the rule talks about, and the demand the walk into them reads.
const hitsOf = (
	list: readonly FieldValue[],
	sub: { readonly [key: string]: FieldValue },
	ask: { filter: FieldValue; field: string; scope: QueryScope },
): { hit: FieldValue[]; walkFilter: FieldValue } => {
	const narrowing = narrowingOf(sub);
	if (narrowing) {
		return { hit: hitOf(list, { where: { filter: narrowing.filter } }, ask.scope), walkFilter: branchOf(narrowing.by) };
	}

	return { hit: listHit(list, ask.filter, ask.field, ask.scope), walkFilter: branchOf(sub) };
};

// One string field of the matched items, as one variable: the distinct values,
// joined. Which word stands for an item is the item's own business.
const spokenOf = (hit: readonly FieldValue[], read: (item: FieldValue) => FieldValue): string => {
	const values = hit.map(read).filter((v): v is string => typeof v === "string" && Boolean(v));

	return [...new Set(values)].join(", ");
};

// The word an item is spoken by: its name, else the text it holds, else the
// raw token it was written as (a class), else the property or selector it is.
const itemWord = (item: FieldValue): FieldValue => {
	if (!isObj(item)) return undefined;

	return item.name ?? item.text ?? item.raw ?? item.prop ?? item.selector ?? item.tag;
};

// The numeric `{ start, end }` a value names, or null when it is not one. One
// guard, so the span readers below stay flat.
const numericSpan = (value: FieldValue): { start: number; end: number } | null => {
	if (!isObj(value)) return null;
	const { start, end } = value;

	return typeof start === "number" && typeof end === "number" ? { start, end } : null;
};

const kindOf = (item: FieldValue): string => (isObj(item) && typeof item.kind === "string" ? item.kind : "");

// A SPAN a matched fact names, so the report can highlight exactly the offending
// text. A fact may carry `span` on itself, or on the first problem it lists
// (`problems[].span`) — e.g. a resolved value whose problem marks the `calc(…)`.
const spanOfItem = (item: FieldValue): { start: number; end: number; kind: string } | null => {
	if (!isObj(item)) return null;
	const direct = numericSpan(item.span);
	if (direct) return { ...direct, kind: kindOf(item) };
	for (const problem of isList(item.problems) ? item.problems : []) {
		const span = numericSpan(isObj(problem) ? problem.span : undefined);
		if (span) return { ...span, kind: kindOf(problem) || kindOf(item) };
	}

	return null;
};

// The highlight vars for the first hit fact that names both a span and the text
// it applies to. Generic: any fact shaped `{ value|text, span }` earns it.
const spanVars = (vars: ReportVars, hit: readonly FieldValue[]): void => {
	for (const item of hit) {
		const span = spanOfItem(item);
		if (!span || !isObj(item)) continue;
		const text = item.value ?? item.text ?? item.raw;
		if (typeof text !== "string" || !text) continue;
		vars.highlightText = text;
		vars.spanStart = span.start;
		vars.spanEnd = span.end;
		if (span.kind) vars.highlightKind = span.kind;

		return;
	}
};

// Every string field the matched items carry becomes a placeholder; `{what}`
// names the thing the rule caught; the tested field prints as the words it
// caught. Then one level down, into the items themselves.
// `{line}`: the line of the first matched fact that carries one, so a sentence can
// point at the exact attribute/string it is about. A number is not a placeholder
// elsewhere, so this is the one numeric var and it never overwrites the finding's
// own line.
const lineOfHit = (hit: readonly FieldValue[]): number | null => {
	const located = hit.find((item) => isObj(item) && typeof item.line === "number");
	if (isObj(located) && typeof located.line === "number") return located.line;

	return null;
};

// The words the sentence is ABOUT: the matched item's name, and the field the walk
// descended through (`css` items print as their tag or selector).
const wordVars = (vars: ReportVars, hit: readonly FieldValue[], field: string): void => {
	if (vars.what == null) {
		const named = spokenOf(hit, (x) => (isObj(x) ? x.name : undefined));
		if (named) vars.what = named;
	}
	if (vars[field] != null) return;
	const spokenItems = spokenOf(hit, itemWord);
	if (spokenItems) vars[field] = spokenItems;
};

const hitVars = (
	vars: ReportVars,
	hit: readonly FieldValue[],
	walk: { field: string; walkFilter: FieldValue; scope: QueryScope },
): void => {
	const keys = [
		...new Set(
			hit.flatMap((item) =>
				isObj(item)
					? Object.entries(item)
							.filter(([, v]) => typeof v === "string" && v)
							.map(([k]) => k)
					: [],
			),
		),
	];
	for (const key of keys) {
		const found = spokenOf(hit, (x) => (isObj(x) ? x[key] : undefined));
		if (found) vars[key] = found;
	}
	// `{line}`: the line of the first matched fact that carries one, so a sentence
	// can point at the exact attribute/string it is about. A number is not a
	// placeholder elsewhere, so this is the one numeric var and it never overwrites
	// the finding's own line.
	if (vars.line == null) {
		const line = lineOfHit(hit);
		if (line != null) vars.line = line;
	}
	wordVars(vars, hit, walk.field);
	spanVars(vars, hit);
	if (isObj(walk.walkFilter)) for (const item of hit) listFactVars(vars, item, walk.walkFilter, walk.scope);
};

// A COMPOSITION op is not a fact field: the walk looks THROUGH it, descending
// into the sub-filters against the SAME target. A LIST of filters names the
// branches that matched; a single filter names the demand it wraps (`not:`).
const compositionBranches = (sub: FieldValue, target: FieldValue, scope: QueryScope): FieldValue[] => {
	if (isList(sub)) return sub.filter((f) => matches(target, f, scope));

	return isObj(sub) ? [sub] : [];
};

const listFactVars = (vars: ReportVars, target: FieldValue, filter: FieldValue, scope: QueryScope): ReportVars => {
	if (!isObj(filter)) return vars;
	for (const [field, sub] of Object.entries(filter)) {
		if (COMPOSITION_OPS.has(field)) {
			for (const f of compositionBranches(sub, target, scope)) listFactVars(vars, target, f, scope);
			continue;
		}
		if (!isObj(sub)) continue;
		const value = fieldOf(target, field);
		// A field that is not a list is still a ROAD: a rule reaches a list through
		// the objects on the way (`css` → `templates` → `declarations` → `reads`).
		if (isObj(value)) {
			listFactVars(vars, value, branchOf(sub), scope);
			continue;
		}
		if (!isList(value)) continue;
		const { hit, walkFilter } = hitsOf(value, sub, { filter, field, scope });
		if (hit.length) hitVars(vars, hit, { field, walkFilter, scope });
	}

	return vars;
};

export { listFactVars };
