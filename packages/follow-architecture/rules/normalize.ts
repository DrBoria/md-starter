"use strict";

// Normalize a rule from the YAML into the runtime shape the gates and
// checkers consume.
//
// A rule is: WHERE it applies (`where`), where it does NOT (`ignore`),
// and what it forbids (`infer`). Both `where` and `ignore` are the same
// mechanism the code entities use (utils/where.js).
//
// `infer` is the SAME key as in an entity, because it is the SAME filter
// language: the difference is only what a match means. In an entity a match says
// "this code IS that entity"; in a rule it says "this file breaks the
// rule". There is one check: a finding when the filter matches. "This must be
// true" is the same filter under `not:` — the language already has it, so a
// second key would be a second way to say one thing.

import { parseWhere, toList } from "@md-code/follow-architecture/entities/location";
import { expandLocationFilters, type Aliases } from "@md-code/follow-architecture/utils/aliases";
import { SCHEMA } from "@md-code/follow-architecture/entities/schema";
import { isObj, type FieldValue } from "@md-code/follow-architecture/utils/field";
import * as configError from "@md-code/follow-architecture/report/configErrors";
import type { Rule, WhereEntry } from "@md-code/follow-architecture/entities/architecture";

// Every key a rule may carry — anything else is a declaration the config
// believes it made, so it fails loudly instead of doing nothing.
const RULE_KEYS = new Set(SCHEMA.rule);

const checkKeys = (raw: { readonly [key: string]: FieldValue }): void => {
	for (const key of Object.keys(raw)) {
		if (RULE_KEYS.has(key)) continue;
		throw configError.unknownRuleKey({ id: raw.id, key });
	}
};

// `dedupeBy` is `where` vocabulary, not a fact name. A bare string that is not
// a declared entity and not a path is a mistake worth failing on: `path.dir`
// used to be a fact name and would now silently match no path at all.
const parseDedupe = (raw: FieldValue, entities: Set<string> | null, aliases: Aliases | null): WhereEntry[] => {
	const entries = parseWhere(raw, entities, aliases);
	for (const entry of entries) {
		if (entry.type !== "glob") continue;
		if (!entry.glob?.includes("/") && !entry.glob?.includes("*")) {
			throw configError.dedupeByNotAPlace({ value: entry.glob });
		}
	}

	return entries;
};

// `entities` (a Set of declared slugs) is only needed so a bare string naming a
// entity is read as an entity reference instead of a glob — the same rule the
// code-entity actions follow.
const normalizeRule = (raw: FieldValue, entities: Set<string> | null = null, aliases: Aliases | null = null): Rule => {
	if (!isObj(raw)) throw configError.ruleNotAnObject();
	if (!raw.id) throw configError.ruleWithoutId();
	checkKeys(raw);

	return {
		id: String(raw.id),
		// The SAME `where` mechanism the code-entity actions use.
		where: parseWhere(raw.where, entities, aliases),
		ignore: parseWhere(raw.ignore, entities, aliases),
		when: raw.when ?? null,
		// A finding when a filter MATCHES. "Must be true" is the same filter
		// under `not:` — one check, one direction, negation in the filter.
		// `infer` is the filter language too, so a `location` filter in it reads
		// `@`-patterns as aliases — the same rewrite `where` gets.
		infer: toList(raw.infer).map((entry) => expandLocationFilters(entry, aliases)),
		report: typeof raw.report === "string" || isObj(raw.report) ? raw.report : null,
		// WHERE the findings are counted: a `where` entry, the same vocabulary
		// the entities use. `{ node: feature }` = one finding per feature folder,
		// a glob = one per matched folder, a filter = one per file's folder.
		// The engine only counts — the entry says which place.
		dedupeBy: parseDedupe(raw.dedupeBy, entities, aliases),
		children: toList(raw.children).map((c) => normalizeRule(c, entities, aliases)),
	};
};

export { normalizeRule };
