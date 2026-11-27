"use strict";

// THE ENTITYS A CHILD DECLARES — one reading, shared by every consumer that asks
// "what kinds of code does this child hold": a child carries its own entities, or
// names another node that does. The folder lookalikes measure an entity's
// shape by them (`nodes/similar`); the unclassified check names what a place
// declares (`pipeline-unclassified`). The question is the same, so the answer lives
// here once.

import type { Arch, ArchChild } from "@md-code/follow-architecture/entities/architecture.js";

const entitiesOfChild = (arch: Arch, child: ArchChild | null | undefined): string[] => {
	if (!child) return [];
	if (child.entities?.length) return child.entities;
	const target = child.nodeSlug ? arch.nodes.bySlug[child.nodeSlug] : null;

	return target?.entities ?? [];
};

export { entitiesOfChild };
