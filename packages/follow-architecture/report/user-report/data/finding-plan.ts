"use strict";

// The before/after PLAN for one finding: where the code is, where it belongs,
// and who may import the target. The plan is read from the engine's own answers
// (the owner node, the destination, the declared import action) — never invented.

import { declaredActions } from "@md-code/follow-architecture/entities/kinds.js";
import type { Arch, ArchNode, WhereEntry } from "@md-code/follow-architecture/entities/architecture.js";
import type { NodeSummary } from "@md-code/follow-architecture/entities/overview/summaries.js";
import type { Plan, PlanPlace } from "@md-code/follow-architecture/entities/overview/finding.js";

// An action's `from` list, as the boxes the UI can show. An entity names no box; a
// node or glob names one.
const splitImporters = (
	entries: readonly WhereEntry[],
): { nodeSlugs: string[]; globs: string[]; entities: string[] } => {
	const entities: string[] = [];
	const nodes: string[] = [];
	for (const e of entries) {
		if (e.type === "entity" && e.entity) entities.push(e.entity);
		else if (e.type === "node" && e.node) nodes.push(e.node);
		else if (e.type === "glob" && e.glob) nodes.push(e.glob);
	}
	return { nodeSlugs: [...new Set(nodes)], globs: [], entities: [...new Set(entities)] };
};

const placeOf = (node: { slug: string; paths?: string[]; path?: string } | null | undefined): PlanPlace | null => {
	if (!node) return null;
	const paths = node.paths ?? (node.path ? [node.path] : []);
	return { node: node.slug, paths };
};

const buildPlan = (args: {
	entity: string | null;
	ownerNode: ArchNode | null;
	destination: ArchNode | null;
	targetNode: NodeSummary | null;
	arch: Arch;
}): Plan => {
	const { entity, ownerNode, destination, targetNode, arch } = args;
	const ownerPaths = ownerNode ? [ownerNode.path] : [];
	// Who may import the target's ENTITY — the action lives on the entity now.
	const action = entity ? (declaredActions(arch).get("import")?.get(entity) ?? null) : null;
	const importers = splitImporters(action?.where ?? []);
	return {
		entity,
		before: { node: ownerNode?.slug ?? null, paths: ownerPaths },
		after: placeOf(destination),
		target: placeOf(targetNode),
		allowedImporters: importers.nodeSlugs,
		allowedGlobs: importers.globs,
	};
};

export { buildPlan, splitImporters };
