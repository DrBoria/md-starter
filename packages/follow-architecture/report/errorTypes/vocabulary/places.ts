"use strict";

// Engine names → report names: entity → box, place → node.

// ONE source for every place question. `homeFor`, `nodeAtPath`, `homeTemplates`
// and `pathOf` used to be spelled again here, in a second wording, next to the
// real ones in `entities/location.js` — the report and the engine then disagreed
// about where an entity lives. This file only NAMES things now.
import {
	homesOf,
	entitiesAtPath as entitiesDeclaredAt,
	homeForEntity,
	boxOfPlace,
} from "@md-code/follow-architecture/entities/location.js";
import type { Arch } from "@md-code/follow-architecture/entities/architecture.js";
import type { NodeSummary } from "@md-code/follow-architecture/entities/overview/summaries.js";
import type { Places } from "@md-code/follow-architecture/entities/overview/decision.js";

const make = ({ nodes, arch }: { nodes: NodeSummary[]; arch: Arch }): Places => {
	const folderOf = (slug: string | null | undefined): string | null => {
		if (!slug) return null;
		if (nodes.some((n) => n.slug === slug)) return slug;
		return homesOf(arch, slug)[0]?.node ?? null;
	};

	// A node slug as the path a human recognises.
	const pathOf = (slug: string): string => nodes.find((n) => n.slug === slug)?.paths?.[0] ?? slug;

	// EVERY entity that declares a place — the set a destination decision chooses
	// from: everything the tree says could be here.
	const entities = (): string[] => Object.keys(arch.nodes.entityHomes);

	// Entities whose declared home covers this path, most specific first: what this
	// file already IS, according to the tree.
	const entitiesAtPath = (rel: string): string[] => entitiesDeclaredAt(arch, rel);

	// The path templates an entity declares (`…/constants.ts`, `…/actions/**`).
	const homeTemplates = (entity: string): string[] => homesOf(arch, entity).map((h) => h.template);

	// Where this entity's code belongs FOR THIS FILE, and the box that hosts it —
	// the engine's own answer, never a folder invented here.
	const homeFor = (entity: string, rel: string) => homeForEntity(arch, entity, rel);

	// The box that HOLDS a path — `apps/backend/document/store.ts` → the node that
	// owns `apps/backend/document`.
	const nodeAtPath = (path: string | null | undefined): string | null => boxOfPlace(arch, path);

	return { folderOf, pathOf, entities, entitiesAtPath, homeTemplates, homeFor, nodeAtPath };
};

export { make };
