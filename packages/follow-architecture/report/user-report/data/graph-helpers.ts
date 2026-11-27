"use strict";

// The ACCESS GRAPH helpers: the vocabulary of action kinds, the homes an entity
// may live in, and the "same instance" question for a repeating node. Split
// from the builder so each file stays small and the decisions are named.

import { segmentsOf } from "@md-code/follow-architecture/entities/location.js";
import { admitsWhenNoneReject } from "@md-code/follow-architecture/utils/gate.js";
import { FACT_KINDS } from "@md-code/follow-architecture/entities/kinds.js";
import type { Arch, Entities } from "@md-code/follow-architecture/entities/architecture.js";
import type { NodeSummary } from "@md-code/follow-architecture/entities/overview/summaries.js";

// Two node templates address the same instance when their DIRECTORY segments
// agree position by position: literals must be equal, a placeholder on both
// sides lines up, and a placeholder against a literal cannot be the same folder.
// "The same instance" only constrains a node that CAN repeat: the root store is
// declared once, so every action may import it (the engine's own rule).
const isVar = (s: string): boolean => /^\{[^}]+\}$/.test(s);
const dirsOf = (node: NodeSummary): string[] => segmentsOf(node.paths[0]).slice(0, -1);

const dirsAgree = (da: string[], db: string[]): boolean => {
	if (da.length !== db.length) return false;
	return da.every((seg, i) => (isVar(seg) && isVar(db[i]) ? true : seg === db[i]));
};

const sameInstance = (a: NodeSummary, b: NodeSummary): boolean => {
	const single = !isVar(segmentsOf(b.paths[0]).at(-1) ?? "");
	const repeats = dirsOf(b).some(isVar);
	return admitsWhenNoneReject({ a, b }, [() => !single, () => repeats && !dirsAgree(dirsOf(a), dirsOf(b))]);
};

// The action names the config uses, in declaration order: the relation
// vocabulary first, then any name the config invented. A kind no entity mentions
// is still listed — "0 edges" is a fact about the architecture, not a gap.
const actionKinds = (entities: Entities): string[] => {
	const kinds = [...FACT_KINDS];
	const seen = new Set(kinds);
	for (const def of Object.values(entities)) {
		for (const kind of Object.keys(def.actions ?? {})) {
			if (seen.has(kind)) continue;
			seen.add(kind);
			kinds.push(kind);
		}
	}
	return kinds;
};

// Folders an entity may live in: the node children that declare `entity:`. An entity
// with no such child cannot appear on this graph.
const homesOf = (slug: string, arch: Arch, bySlug: Map<string, NodeSummary>): NodeSummary[] => {
	const out: NodeSummary[] = [];
	for (const h of arch.nodes.entityHomes[slug] ?? []) {
		const node = h.node ? bySlug.get(h.node) : undefined;
		if (node && !out.includes(node)) out.push(node);
	}
	return out;
};

// Which entities live in a folder — so an arrow can be attributed to the entity that
// OWNS the source side, not only to the entity it points at.
const entitiesAtNode = (
	entities: Entities,
	arch: Arch,
	nodes: readonly NodeSummary[],
	bySlug: Map<string, NodeSummary>,
): Map<string, string[]> => {
	const map = new Map<string, string[]>(nodes.map((n) => [n.slug, []]));
	for (const slug of Object.keys(entities)) {
		for (const node of homesOf(slug, arch, bySlug)) map.get(node.slug)?.push(slug);
	}
	return map;
};

export { sameInstance, actionKinds, homesOf, entitiesAtNode };
