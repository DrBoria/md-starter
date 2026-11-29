"use strict";

// The code-entity connector: the ONE place that makes entity names usable in
// any filter. An entity is a human-readable extension of a ts-morph kind, so
// the two are interchangeable in filters. This module is imported by
// rules, nodes, and the pipeline — no other module implements
// entity-name resolution.
//
// How it works:
//   `enrichWithEntities(candidates, entities)` adds three fields to each
//   candidate fact (in place, mutating the array):
//     • `entity` — the candidate's classified entity name (first matching
//       entity in YAML order), or null.
//     • `parentEntity` — the entity of the piece this one sits in (the `piece` of
//       its `location`), or null.
//     • Each entry in `calls` gets `targetEntity` — the entity of the function
//       the call targets (matched by callee name), or null.
//
// After enrichment, filters can use plain field access:
//   - `entity: { equals: "action" }`  →  candidate IS an action
//   - `parentEntity: { equals: "orchestrator" }`  →  nested in an orchestrator
//   - `calls: { some: { targetEntity: { equals: "pureFunction" } } }`
//   - `kind: { own: { is: { in: ["storeModel"] } } }`  →  a node's own kind
//
// This is the same mechanism used by classifyEntities — the connector does not
// re-implement infer matching; the first-match walk is the shared
// `utils/classify` core, over the same `matches` from the queries engine.

import { entitiesAtPath } from "@md-code/follow-architecture/entities/location";
import { definitionsOf, firstMatch } from "@md-code/follow-architecture/utils/classify";
import { untilStable } from "@md-code/follow-architecture/utils/fixpoint";
import type { Arch, Entities } from "@md-code/follow-architecture/entities/architecture";
import type { Candidate, CallFact } from "@md-code/follow-architecture/entities/facts";

// The candidate a call names locally: the action first (`self.toggleLine()`
// resolves to `toggleLine`), then the origin.
const localTarget = (
	call: Partial<CallFact> | null | undefined,
	nameToEntity: ReadonlyMap<string, Candidate>,
): Candidate | null =>
	(call?.action ? nameToEntity.get(call.action) : undefined) ??
	(call?.origin ? nameToEntity.get(call.origin) : undefined) ??
	null;

// The entity declared at a call target's location in ANOTHER file — ONE
// implementation of that question, in `entities/location/homes`. Ambiguous
// location → null, never a guess.
const entityAtTarget = (call: Partial<CallFact> | null | undefined, arch?: Arch | null): string | null => {
	const at = call?.target?.path && arch ? entitiesAtPath(arch, call.target.path) : [];

	return at.length === 1 ? at[0] : null;
};

// The entity of the candidate a call targets. A call's `action` is the called
// member name (`doX` in `store.doX()`) or the full text for a bare-identifier
// call (`fn`); `origin` is the leftmost chain segment (`store`, `new F`).
// This is the ONLY place call-target entity resolution happens; every consumer
// (filters via `calls.some.targetEntity`) reads the `targetEntity` this attaches.
const entityOfTarget = (
	call: Partial<CallFact> | null | undefined,
	nameToEntity: ReadonlyMap<string, Candidate>,
	arch?: Arch | null,
): string | null => {
	const hit = localTarget(call, nameToEntity);
	if (hit) return hit.entity ?? null;

	return entityAtTarget(call, arch);
};

// The candidates by name — the table call-target resolution reads.
const byName = (candidates: readonly Candidate[]): Map<string, Candidate> => {
	const map = new Map<string, Candidate>();
	for (const c of candidates) if (c.name) map.set(c.name, c);

	return map;
};

// What the caller adds to the match scope: `pieceOnly` turns the file-fact
// fallback (`imports`/`exports`) off, so a PIECE is asked about itself only.
// Classification sets it — an entity names a piece or the module, and the
// module's imports are not the piece's (see `code-entities/classify`).
type ScopeExtra = { pieceOnly?: boolean };

// One classification pass: every candidate gets the first entity whose infer
// matches (YAML order wins). Reports whether any entity moved.
const assignEntities = (
	candidates: Candidate[],
	entities: Entities,
	arch?: Arch | null,
	extra?: ScopeExtra,
): boolean => {
	const defs = definitionsOf(entities);
	const scope = arch || extra ? { ...(arch ? { arch } : {}), ...(extra ?? {}) } : undefined;
	let changed = false;
	for (const c of candidates) {
		const entity = firstMatch(c, defs, scope ?? c);
		if (entity !== (c.entity ?? null)) changed = true;
		c.entity = entity;
	}

	return changed;
};

// One resolution pass: every call learns the entity of its target, then the
// entities are re-assigned (an entity may be inferred from the callees' entities).
const resolvePass = (
	candidates: Candidate[],
	entities: Entities,
	names: ReadonlyMap<string, Candidate>,
	arch?: Arch | null,
	extra?: ScopeExtra,
): boolean => {
	for (const c of candidates) {
		if (!Array.isArray(c.calls)) continue;
		for (const call of c.calls) call.targetEntity = entityOfTarget(call, names, arch);
	}

	return assignEntities(candidates, entities, arch, extra);
};

// Classify each candidate's entity (first matching entity in YAML order wins)
// and attach `targetEntity` to each call fact. Mutates the candidates array in
// place and returns it.
//
// `arch` (optional) is the built architecture; when present it is passed as
// the match scope so location-aware infer operators (e.g. `path`, which takes
// the same entry interface as `location.allowedFrom`) can resolve node
// declarations.
//
// `extra` (optional) is written into the same scope — `{ pieceOnly: true }`
// asks each candidate about ITSELF and never about the file it lives in.
//
// Entity assignment and call-target resolution feed each other: an entity may be
// inferred from the entities of the callees (`calls.some.targetEntity`), while a
// callee's entity is what `targetEntity` resolves to. The passes repeat until
// nothing changes (the shared fixpoint walk), at most four times — entities move
// in one direction only: an earlier entry in the YAML order can newly match,
// never un-match.
const enrichWithEntities = (
	candidates: Candidate[],
	entities: Entities | null | undefined,
	arch?: Arch | null,
	extra?: ScopeExtra,
): Candidate[] => {
	if (!Object.keys(entities ?? {}).length) return candidates;
	const defs = entities ?? {};
	const names = byName(candidates);

	assignEntities(candidates, defs, arch, extra);
	for (const c of candidates) {
		c.parentEntity = c.location?.piece ? (names.get(c.location.piece)?.entity ?? null) : null;
	}
	untilStable(() => resolvePass(candidates, defs, names, arch, extra), 4);

	return candidates;
};

export { enrichWithEntities, entityOfTarget };
