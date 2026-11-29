"use strict";

// The entity-level graph: one box per entity (with the places it may be met at
// listed inside), and one arrow per declared entity→entity permission. The folder
// graph is a projection onto paths; this graph is the rule itself.
//
// ONE source of truth: every entity arrow is a PROJECTION of the folder edges the
// folder graph already built. A rule that names a NODE still produces an entity
// arrow — it is attributed to the entities that LIVE in that node — so the Code
// Entities tab never hides a rule the Nodes tab can draw.

import { speakOnce } from "@md-code/follow-architecture/utils/speak";
import type { Arch, Entities } from "@md-code/follow-architecture/entities/architecture";
import type {
	AccessEdge,
	EntityNode,
	GraphViolation,
	Mention,
	ObservedEdge,
} from "@md-code/follow-architecture/entities/overview/graph";

// One entity box: titled by the entity's NAME always; the places are listed inside
// when the tree names them, else a note says so on its own line.
const entityNode = (slug: string, name: string, arch: Arch): EntityNode => {
	const places = [...new Set((arch.nodes.entityHomes[slug] ?? []).map((h) => h.template))];
	return {
		slug,
		name,
		paths: places,
		places,
		note: places.length ? null : "no home — lives beside its caller",
		fileCount: 0,
	};
};

const entityNodes = (entities: Entities, arch: Arch): EntityNode[] =>
	Object.entries(entities).map(([slug, def]) => entityNode(slug, def.name ?? slug, arch));

// The entities that ACT in a folder edge: the entity the rule named explicitly, else
// every entity that lives in the folder the action leaves. A node-typed `where`
// therefore reaches the entity graph through the entities of its folder, instead of
// being dropped.
const actorEntitiesOf = (edge: AccessEdge): string[] =>
	edge.actorEntity ? [edge.actorEntity] : (edge.actorEntities ?? []);

// How many findings break this (kind, target entity) rule.
const brokenCountOf = (violations: readonly GraphViolation[], kind: string, targetEntity: string): number =>
	violations.filter((v) => v.kind === kind && v.entity === targetEntity).length;

// One entity→entity arrow, projected from the folder edge that carries the rule.
// The arrow follows the dependency: the actor USES the target.
const entityEdge = (edge: AccessEdge, fromEntity: string, brokenCount: number): AccessEdge => {
	const broken = brokenCount > 0;
	return {
		kind: edge.kind,
		kinds: edge.kinds,
		scope: edge.scope,
		...(broken ? { broken: true, brokenCount } : {}),
		from: fromEntity,
		to: edge.target,
		fromPath: fromEntity,
		toPath: edge.target,
		actor: fromEntity,
		actorEntity: fromEntity,
		subject: edge.target,
		same: edge.same,
		via: `entity ${fromEntity}`,
		target: edge.target,
	};
};

// A where-less entity still ACTS: its rules name a target entity, so the entity
// graph draws the actor as a box with no paths and an arrow to the target — the
// rule itself, not prose about it. Built from the mentions the folder walk
// recorded for actors with no home, so no folder is invented.
const mentionEdges = (mentions: Record<string, Mention[]>, violations: readonly GraphViolation[]): AccessEdge[] => {
	const out: AccessEdge[] = [];
	const seen = new Set<string>();
	for (const [actor, list] of Object.entries(mentions)) {
		for (const m of list) {
			const key = `${m.kind}:${actor}->${m.targetEntity}`;
			if (!speakOnce(seen, key)) continue;
			const brokenCount = brokenCountOf(violations, m.kind, m.targetEntity);
			out.push({
				kind: m.kind,
				kinds: [m.kind],
				scope: [],
				...(brokenCount > 0 ? { broken: true, brokenCount } : {}),
				from: actor,
				to: m.targetEntity,
				fromPath: actor,
				toPath: m.targetEntity,
				actor,
				actorEntity: actor,
				subject: m.targetEntity,
				same: false,
				via: `entity ${actor}`,
				target: m.targetEntity,
			});
		}
	}
	return out;
};

// One OBSERVED relation as the entity graph's arrow: the pair the scan saw, how
// many places do it, and the first place as the example. No `declared`: the code
// itself is the source of this arrow.
const observedEdge = (o: ObservedEdge): AccessEdge => ({
	kind: o.kind,
	kinds: [o.kind],
	scope: [],
	from: o.from,
	to: o.to,
	fromPath: o.from,
	toPath: o.to,
	actor: o.from,
	actorEntity: o.from,
	subject: o.to,
	same: false,
	via: `entity ${o.from}`,
	target: o.to,
	count: o.count,
	sample: o.sample,
	...(o.broken ? { broken: true, brokenCount: o.broken } : {}),
});

const pairKey = (kind: string, from: string, to: string): string => `${kind}|${from}|${to}`;

// Declared and observed, ONE arrow per (kind, fromEntity, toEntity): a pair the
// code really performs keeps the config's arrow and gains its number and example;
// a pair only the config names stays `declared` — the canvas draws it muted. An
// observed pair the config never mentions is an arrow of its own, or the graph
// would say the architecture has no relations where the code has many.
const withObserved = (declared: readonly AccessEdge[], observed: readonly ObservedEdge[]): AccessEdge[] => {
	const out: AccessEdge[] = declared.map((e) => ({ ...e, declared: true }));
	const byPair = new Map(out.map((e) => [pairKey(e.kind, e.from, e.to), e] as const));
	for (const o of observed) {
		const at = byPair.get(pairKey(o.kind, o.from, o.to));
		if (at) {
			at.count = o.count;
			at.sample = o.sample;
			if (o.broken) {
				at.broken = true;
				at.brokenCount = o.broken;
			}
			continue;
		}
		const edge = observedEdge(o);
		byPair.set(pairKey(o.kind, o.from, o.to), edge);
		out.push(edge);
	}
	return out;
};

// The entity graph is the folder graph seen entity-to-entity: project EACH folder
// edge onto its acting entity(s) and the entity the rule belongs to. Deduped per
// (kind, fromEntity, toEntity), because several folders of one entity are one rule.
const entityEdges = (
	edges: readonly AccessEdge[],
	violations: readonly GraphViolation[],
	mentions: Record<string, Mention[]>,
	observed: readonly ObservedEdge[] = [],
): AccessEdge[] => {
	const out: AccessEdge[] = [];
	const seen = new Set<string>();
	for (const edge of edges) {
		const targetEntity = edge.target;
		const brokenCount = brokenCountOf(violations, edge.kind, targetEntity);
		for (const fromEntity of actorEntitiesOf(edge)) {
			if (!fromEntity) continue;
			const key = `${edge.kind}:${fromEntity}->${targetEntity}`;
			if (!speakOnce(seen, key)) continue;
			out.push(entityEdge(edge, fromEntity, brokenCount));
		}
	}
	out.push(...mentionEdges(mentions, violations));
	return withObserved(out, observed);
};

export { entityNodes, entityEdges, withObserved };
