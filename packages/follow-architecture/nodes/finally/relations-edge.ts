"use strict";

// ONE edge, judged by the entity that owns its target: which target entities could
// allow it, what each declares, and whether every one of them refuses. The
// ranking picks the refusal that explains the rule best; only when EVERY
// target refuses is there a finding to group.

import { checkWhere, entitiesAtPath, dirOf, accessorLabel } from "@md-code/follow-architecture/entities/location";
import { targetCapsFor } from "@md-code/follow-architecture/entities/tree/index";
import { RELATION, type Edge, type Facts } from "@md-code/follow-architecture/entities/kinds";
import { isObj } from "@md-code/follow-architecture/entities/queries";
import { ownerEntityOf } from "./name-owner";
import { permissionOf } from "@md-code/follow-architecture/utils/permission";
import { allowedPlaces, type AllowedPlace } from "./entities";
import { recordJudged } from "@md-code/follow-architecture/report/observed";
import type { Arch, ActionDef } from "@md-code/follow-architecture/entities/architecture";
import type { FileContext } from "@md-code/follow-architecture/entities/context";
import type { Caps } from "@md-code/follow-architecture/entities/location/where";
import type { RelationGroup } from "./relations-group";

// One target entity's verdict on the edge.
type Pair = {
	targetSlug: string;
	action: ActionDef & { missing?: boolean };
	caps: Caps;
	violation: boolean;
	outward?: boolean;
};

// The judgment of one edge: the group it belongs to, keyed by kind + target +
// what was done.
type EdgeJudgment = { key: string; group: RelationGroup };

// What judging one edge needs.
type JudgeCtx = {
	ctx: FileContext;
	arch: Arch;
	kind: string;
	actionDecls: Map<string, ActionDef>;
	fileEntities: string[];
};

// The entities the edge's SOURCE speaks with: the piece's own entity when it has
// one; a file-level statement speaks with the file's entities; an unclassified piece
// speaks with none.
const sourceEntitiesOf = (edge: Edge, fileEntities: readonly string[]): string[] => {
	const own = edge.entity ? [edge.entity] : [...fileEntities];

	return edge.piece && !edge.entity ? [] : own;
};

// The entity a write through a state setter is judged against: the container is
// declared IN THE CODE (`useState`), not in the tree, so the tree cannot name it
// — the write fact does. `state` is the schema's own container entity, exactly
// like `testCode`: a name the engine knows, and only when the config declares it.
const STATE_ENTITY = "state";
const writtenEntityOf = (edge: Edge, arch: JudgeCtx["arch"]): string | null => {
	const fact = edge.fact;
	if (!isObj(fact) || fact.state !== true) return null;

	return arch.entities?.[STATE_ENTITY] ? STATE_ENTITY : null;
};

// The entities the TARGET may be judged by, and whether they are the ONE owner the
// edge's name names.
//
// An edge that carries a name is judged by the entity of the DECLARATION that name
// points at ("you imported a molecule"), because the folder's answer includes the
// open neighbours every folder has — `constant`, `pureFunction`, `barrel` — and one
// of them grants anything, so a folder-wide judgment can never refuse. An edge that
// names nothing (`import "x"`, `import * as ns`, a name the re-export chain could
// not follow) keeps the folder's answer, and there EVERY refusing entity is enough:
// the name is not there to say which entity the reader meant.
type Targets = { slugs: string[]; owned: boolean };

const targetsOf = (edge: Edge, jctx: JudgeCtx, selfStatement: boolean): Targets => {
	const written = writtenEntityOf(edge, jctx.arch);
	if (written) return { slugs: [written], owned: true };
	if (!selfStatement) {
		const owned = ownerEntityOf(jctx.arch, jctx.ctx.repoFiles ?? [], edge, jctx.ctx.facts);

		return owned ? { slugs: [owned], owned: true } : { slugs: entitiesAtPath(jctx.arch, edge.path), owned: false };
	}
	if (edge.entity) return { slugs: [edge.entity], owned: true };

	return {
		slugs: jctx.fileEntities.length ? jctx.fileEntities : entitiesAtPath(jctx.arch, edge.path),
		owned: false,
	};
};

// The refusal that explains the edge: the only target when the name named one,
// else the first refusing entity of the folder (`rankPairs` picks the best-spoken
// one). `null` means nobody refused — the relation is allowed.
const refusalOf = (targets: Targets, pairs: Pair[]): Pair | null => {
	if (targets.owned) return pairs.find((p) => p.violation) ?? null;
	// No name: the folder speaks — and it speaks only when EVERY entity of the
	// path refuses. A folder always keeps an open neighbour (`constant`,
	// `pureFunction`), so an edge without a name is silent unless the place itself
	// allows nothing of the kind.
	if (!pairs.length || pairs.some((p) => !p.violation)) return null;

	return [...pairs].sort(rankPairs)[0] ?? null;
};

// The scope one action is judged in: the file's facts, the source's entities,
// and the edge itself (the call may need WHAT was passed).
const scopeOf = (
	ctx: FileContext,
	sourceEntities: string[],
	edge: Edge,
): Facts & { entities: string[]; edge: Edge["fact"] } => {
	const facts = ctx.facts;
	const base: Facts = facts ?? {
		lines: [],
		imports: [],
		exports: [],
		location: { path: ctx.rel, segments: [], exts: [], fileName: "", words: [], files: [], siblings: [] },
		reads: [],
		kind: { own: { is: "SourceFile" }, descendants: [] },
		candidates: [],
		entities: [],
	};

	return { ...base, entities: sourceEntities, edge: edge.fact ?? null };
};

// One target entity's verdict: the action it declares for this fact kind (or a
// missing one), and whether the source may do it. The allow/except walk is the
// shared `permissionOf` core; a source with no entities is granted nothing.
const pairOf = (targetSlug: string, edge: Edge, sourceEntities: string[], jctx: JudgeCtx): Pair => {
	const { ctx, arch } = jctx;
	const caps = targetCapsFor(edge.path ?? "", arch);
	const action = jctx.actionDecls.get(targetSlug);
	if (!action) return { targetSlug, action: { where: [], missing: true }, caps, violation: true };
	const { allowed, denied } = permissionOf(action, {
		rel: ctx.rel,
		arch,
		scope: scopeOf(ctx, sourceEntities, edge),
		caps,
	});
	const violation = sourceEntities.length ? !allowed || denied : true;

	return { targetSlug, action, caps, violation, outward: denied };
};

// An entity that NAMES who may do it explains the rule best; a declared action
// beats a missing one; fewer conditions beat more.
const rankPairs = (a: Pair, b: Pair): number =>
	Number(Boolean(b.action.where?.length)) - Number(Boolean(a.action.where?.length)) ||
	Number(!b.action.missing) - Number(!a.action.missing) ||
	(a.action.where ?? []).length - (b.action.where ?? []).length;

// The route the architecture DOES allow to the same code, if it names one:
// a `call` permission with a declared accessor.
const routeOf = (targetSlug: string, jctx: JudgeCtx, caps: Caps): string | null => {
	const { ctx, arch } = jctx;
	const callDecl = declaredCall(jctx, targetSlug);
	const callOk = callDecl?.where ? !checkWhere(callDecl.where, ctx.rel, arch, ctx.facts, caps) : false;
	const route = callOk ? ((callDecl?.scopeAccess ?? [])[0] ?? null) : null;

	return route ? accessorLabel(route) : null;
};

const declaredCall = (jctx: JudgeCtx, targetSlug: string): ActionDef | null =>
	jctx.ctx.arch.entities[targetSlug]?.actions[RELATION.CALL] ?? null;

// The concrete destinations the refusal can offer: the allowed places that
// are not the target itself, not this file, not this folder.
const destOf = (places: AllowedPlace[], targetSlug: string, rel: string): string | null => {
	const others = places.filter((p) => p.entity !== targetSlug);
	const spots = (others.length ? others : places)
		.filter((pl) => !pl.filter)
		.flatMap((pl) => pl.paths.map((path) => ({ entity: pl.entity, path })))
		.filter((sp) => sp.path !== rel && sp.path !== dirOf(rel) && sp.entity !== targetSlug);

	return spots[0]?.path ?? null;
};

// The group one refused edge starts or joins. The allowed entities are the
// places WITHOUT the target itself (the target cannot allow its own refusal);
// only when no other place exists does the target's own list stand.
const groupOf = (edge: Edge, pair: Pair, jctx: JudgeCtx, all: AllowedPlace[]): RelationGroup => {
	const { ctx, kind } = jctx;
	const route = routeOf(pair.targetSlug, jctx, pair.caps);
	const others = all.filter((p) => p.entity !== pair.targetSlug);
	const places = others.length ? others : all;

	return {
		kind,
		targetNode: pair.targetSlug,
		allowedEntities: [...new Set(places.map((pl) => pl.entity).filter((r): r is string => Boolean(r)))],
		sameEntities: [
			...new Set(
				places
					.filter((pl) => pl.same)
					.map((pl) => pl.entity)
					.filter((r): r is string => Boolean(r)),
			),
		],
		via: (pair.action.scopeAccess ?? []).map(accessorLabel),
		route,
		dest: destOf(all, pair.targetSlug, ctx.rel),
		lines: [],
		what: new Set<string>(),
		path: edge.path,
		pieces: new Map<string, string | null>(),
		piece: edge.piece ?? null,
		pieceEntity: edge.entity ?? null,
		silent: Boolean(pair.action.missing) || !(pair.action.where ?? []).length,
		filtered: Boolean(pair.outward),
		self: edge.path === ctx.rel,
		fact: edge.fact ?? null,
	};
};

// What the scan SAW is recorded before the judgment drops the allowed edges below:
// the graph draws them, and this is the only place both halves are still together.
// Judge one edge: every target entity's verdict, ranked; when ALL refuse, the
// best-explaining one names the group.
// A DECLARATION is not a relation to something else: the piece IS the thing, so
// "may an entity declare its own kind" is answered by the piece's existence, not
// by a wall. What a declaration may be LIMITED to is a location, and that is the
// entity's `declare` list — judged for the file it sits in, not against itself.
// The same for an EXPORT: a piece published from the file that holds it is not a
// boundary crossing either — the barrel it also has to reach is a separate edge.
const publishesItself = (edge: Edge, jctx: JudgeCtx, targets: Targets): boolean =>
	(jctx.kind === RELATION.DECLARE || jctx.kind === RELATION.EXPORT) &&
	Boolean(edge.entity) &&
	targets.slugs.includes(edge.entity ?? "");

const judgeEdge = (edge: Edge, jctx: JudgeCtx): EdgeJudgment | null => {
	const sourceEntities = sourceEntitiesOf(edge, jctx.fileEntities);
	const selfStatement = edge.path === jctx.ctx.rel;
	const targets = targetsOf(edge, jctx, selfStatement);
	if (publishesItself(edge, jctx, targets)) return null;
	const pairs = targets.slugs.map((slug) => pairOf(slug, edge, sourceEntities, jctx));
	recordJudged({ kind: jctx.kind, file: jctx.ctx.rel, line: edge.line ?? 1, sentence: edge.what }, sourceEntities, pairs);
	const worst = refusalOf(targets, pairs);
	if (!worst) return null;
	const places = allowedPlaces(worst.action.where, jctx.arch, worst.caps);
	const group = groupOf(edge, worst, jctx, places);
	const key = `${jctx.kind}|${worst.targetSlug}|${edge.what}`;

	return { key, group };
};

// Merge one edge into its group: the line, the what, the piece.
const joinGroup = (group: RelationGroup, edge: Edge): void => {
	group.lines.push(edge.line ?? 1);
	group.what.add(edge.what);
	if (edge.piece) group.pieces.set(edge.piece, edge.entity ?? null);
};

export { judgeEdge, joinGroup };
export type { EdgeJudgment, Pair };
