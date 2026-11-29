"use strict";

// Normalize the YAML `entities` section — the architecture's model of WHAT
// code is. An entity is the whole description of one kind of code:
//
//   infer    — how to recognise it (filters over ts-morph facts)
//   where    — WHERE code of this entity may be declared (its home)
//   report   — what to say when it is declared elsewhere
//   actions  — what may be done with it, and BY WHOM:
//                actions.import.where   — who may import it
//                actions.call.where     — who may call it
//                actions.mutate.where   — who may write INTO it
//                actions.assign.where   — who may write into what it was handed
//                actions.read.where     — who may read it
//              `where` is THE shared mechanism (utils/where.js): the same
//              entry interface rules use for `where` / `except`.
//
// `scopeAccess` (on an action) lists the chain roots through which that code
// is reached WITHOUT an import: `{ scope, segments }` — `scope` says what the
// root IS (`function` / `object` / `method`), `segments` says how it is
// spelled (`getRoot`, `self.root`, `parent.get`).

import { parseWhere, toList } from "@md-code/follow-architecture/entities/location";
import { expandLocationFilters, type Aliases } from "@md-code/follow-architecture/utils/aliases";
import { FACT_KINDS } from "@md-code/follow-architecture/entities/kinds";
import { SCHEMA } from "@md-code/follow-architecture/entities/schema";
import { isObj, fieldOf, type FieldValue } from "@md-code/follow-architecture/utils/field";
import { keyedDefs } from "@md-code/follow-architecture/utils/keyed";
import { typedField } from "@md-code/follow-architecture/utils/typed-field";
import { mapRecord } from "@md-code/follow-architecture/utils/map-record";
import * as configError from "@md-code/follow-architecture/report/configErrors";
import type {
	ActionDef,
	Entities,
	QueryFilter,
	RawEntities,
	RawEntity,
	EntityDef,
	ScopeAccessor,
} from "@md-code/follow-architecture/entities/architecture";

// Keys of an entity that describe the entity itself, not an action on it.
const ENTITY_KEYS = new Set(SCHEMA.entity);

// `infer` entries: a bare string is a REFERENCE to another entity ("this is code
// that already got that entity"), which is how entities compose.
const parseInfer = (entry: FieldValue): QueryFilter =>
	typeof entry === "string" ? { entity: { equals: entry } } : entry;

// What a chain root IS. `scope`, not `kind`: this entry describes a place code
// is reached from, and `kind` already means "the ts-morph kind of a node"
// everywhere else in the engine.
const SCOPE = Object.freeze({ FUNCTION: "function", OBJECT: "object", METHOD: "method" });
const SCOPES: string[] = Object.values(SCOPE);

// One `scopeAccess` entry — what the root is, and how it is spelled:
//   { scope: function, segments: [getRoot] }        `getRoot(self).x`
//   { scope: object,   segments: [self, root] }     `self.root.x`
//   { scope: method,   segments: [parent, get] }    `parent.get("n").x`
// The scope is read through the shared typed-field walk; a bare string is the
// function scope's own spelling.
const isScopeName = (v: FieldValue): v is string => typeof v === "string" && SCOPES.includes(v);

const accessorScopeOf = (e: FieldValue): string => {
	const scope = typedField(e, "scope", isScopeName);
	if (scope === undefined) throw configError.scopeNotOneOf({ got: fieldOf(e, "scope"), allowed: SCOPES });

	return scope;
};

// A door may also be named by a TYPE instead of a spelling — a styled block's
// callback is recognised by its PARAMETER'S TYPE, not by the name `theme`:
//   { scope: function, type: styled-components.DefaultTheme }
// and a door may be narrowed to the pieces of named entities — the hook is a door
// inside a component, not inside a helper:
//   { scope: function, entity: [atom, molecule, section], segments: [useTheme] }
const TYPED = /^[\w./@-]+\.[\w$]+$/;

const accessorTypeOf = (e: FieldValue): string | undefined => {
	const type = fieldOf(e, "type");
	if (type === undefined) return undefined;
	if (typeof type !== "string" || !TYPED.test(type)) throw configError.accessorTypeUnqualified({ got: String(type) });

	return type;
};

const normalizeScopeAccessor = (e: FieldValue): ScopeAccessor => {
	if (typeof e === "string") return { scope: SCOPE.FUNCTION, segments: [e] };
	const scope = accessorScopeOf(e);
	const type = accessorTypeOf(e);
	const segments = toList(fieldOf(e, "segments")).map(String);
	if (segments.some((x) => !x)) throw configError.emptyAccessorSegments({ scope });
	if (!segments.length && type === undefined) throw configError.emptyAccessorSegments({ scope });
	const entity = toList(fieldOf(e, "entity")).map(String);

	return {
		scope,
		segments,
		...(type === undefined ? {} : { type }),
		...(entity.length ? { entity } : {}),
	};
};

// The `of:` reader — this action is checked against the named fact class. Lets
// a design use its own vocabulary (emit / subscribe / dispatch / provide)
// without the engine knowing that vocabulary.
const readActionFact = (value: FieldValue): string => {
	if (typeof value !== "string" || !FACT_KINDS.includes(value)) {
		throw configError.unknownActionFact({ value, known: FACT_KINDS });
	}

	return value;
};

const readScopeAccess = (value: FieldValue): ScopeAccessor[] | null => {
	const list = toList(value);

	return list.length ? list.map(normalizeScopeAccessor) : null;
};

// Every key an action may carry, with the ONE reader for it. `where` and
// `except` are the same list shape — who may, and when that allowance stops —
// so both point at the same parser instead of a copy of it. This map IS the
// validation: a key that is not here is a rule the YAML believes it made, and
// is rejected by name.
type ActionReader = (
	value: FieldValue,
	entities: Set<string> | null,
	aliases: Aliases | null,
) => FieldValue | ActionDef["where"] | ScopeAccessor[] | null;
const ACTION_KEYS: Record<string, ActionReader> = {
	where: (value, entities, aliases) => parseWhere(value, entities, aliases),
	except: (value, entities, aliases) => parseWhere(value, entities, aliases),
	of: (value) => readActionFact(value),
	scopeAccess: (value) => readScopeAccess(value),
};

const normalizeAction = (
	name: string,
	spec: { readonly [key: string]: FieldValue },
	entities: Set<string> | null,
	aliases: Aliases | null = null,
): ActionDef => {
	for (const key of Object.keys(spec)) {
		if (!(key in ACTION_KEYS)) {
			throw configError.unknownActionKey({ name, key });
		}
	}
	const out: Record<string, FieldValue | ActionDef["where"] | ScopeAccessor[]> = {};
	for (const [key, read] of Object.entries(ACTION_KEYS)) {
		if (spec[key] == null) continue;
		const value = read(spec[key], entities, aliases);
		if (value != null) out[key] = value;
	}

	return out;
};

// Entities may name other entities in `infer` (a bare string): a typo must not
// silently classify nothing.
const checkReferences = (entities: RawEntity[]): RawEntity[] => {
	const bySlug = new Map(entities.map((r) => [r.slug, r]));
	for (const entity of entities) {
		for (const entry of toList(entity.infer)) {
			if (typeof entry !== "string") continue;
			if (!bySlug.has(entry)) throw configError.entityInfersUnknown({ entity: entity.slug, entry });
			if (entry === entity.slug) throw configError.entityInfersItself({ entity: entity.slug });
		}
	}

	return entities;
};

// Entities may be declared as a LIST of `{ slug, … }` entries or as a MAP keyed
// by slug — the shared `keyedDefs` walk, the same one the nodes section reads.
// In the list form order matters (first match wins).
const checkDefs = (defs: (RawEntity | null)[]): RawEntity[] => {
	const checked: RawEntity[] = [];
	for (const def of defs) {
		if (!isObj(def)) throw configError.entityNotAnObject();
		if (!def.slug) throw configError.entityWithoutSlug();
		checked.push(def);
	}

	return checked;
};

// One action spec: an object with a `where` — a permission that names nobody
// allows nobody.
const actionSpecOf = (def: RawEntity, kind: string, spec: FieldValue): { readonly [key: string]: FieldValue } => {
	if (!isObj(spec)) throw configError.actionNotAnObject({ entity: def.slug, action: kind });
	if (spec.where == null) throw configError.actionWithoutWhere({ entity: def.slug, action: kind });

	return spec;
};

const actionsOf = (def: RawEntity, entitySlugs: Set<string>, aliases: Aliases | null = null): Record<string, ActionDef> => {
	const declared = isObj(def.actions) ? def.actions : {};

	// `declare` is the entity's own `where` — one statement, not two. The
	// entry-by-entry walk is the shared `mapRecord` core.
	return mapRecord(declared, (kind, spec) =>
		normalizeAction(`${def.slug}.actions.${kind}`, actionSpecOf(def, kind, spec), entitySlugs, aliases),
	);
};

const checkEntityKeys = (def: RawEntity): void => {
	if (def.where != null) throw configError.entityWhereNotAllowed({ entity: def.slug });
	for (const key of Object.keys(def)) {
		if (!ENTITY_KEYS.has(key)) throw configError.unknownEntityKey({ entity: def.slug, key });
	}
};

const entityOf = (def: RawEntity, entitySlugs: Set<string>, aliases: Aliases | null = null): EntityDef => ({
	slug: String(def.slug),
	name: typeof def.name === "string" ? def.name : String(def.slug),
	// `infer` is the filter language, so a `location` filter in it reads
	// `@`-patterns as aliases — the same rewrite a rule's `infer` gets.
	infer: toList(def.infer).map((entry) => parseInfer(expandLocationFilters(entry, aliases))),
	report: typeof def.report === "string" || isObj(def.report) ? def.report : null,
	actions: actionsOf(def, entitySlugs, aliases),
});

const normalizeEntities = (raw: RawEntities | null | undefined, aliases: Aliases | null = null): Entities => {
	const defs = checkDefs(keyedDefs(raw));
	checkReferences(defs);
	const entitySlugs = new Set(defs.map((d) => String(d.slug)));
	for (const def of defs) checkEntityKeys(def);

	return Object.fromEntries(defs.map((def) => [String(def.slug), entityOf(def, entitySlugs, aliases)]));
};

export { normalizeEntities, SCOPE };
