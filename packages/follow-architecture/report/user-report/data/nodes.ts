"use strict";

// Node summaries for the overview: every declared folder/file node with its
// resolved paths, allowed children, and the real files that land in it.
//
// A node is STRUCTURE only: a folder, and the children it allows. Its `entity:`
// children are what give an entity a home, so they are shown here.

import * as path from "node:path";
import { deepestMatch } from "@md-code/follow-architecture/entities/tree/index.js";
import { missingRequiredChild } from "@md-code/follow-architecture/nodes/finally/index.js";
import { lineCount, snippet } from "./scan";
import { keyedDefs } from "@md-code/follow-architecture/utils/keyed.js";
import { isObj, toList } from "@md-code/follow-architecture/utils/field.js";
import { stringField } from "@md-code/follow-architecture/utils/read-field.js";
import type { Arch, ArchNode, RawChild, RawNode } from "@md-code/follow-architecture/entities/architecture.js";
import type { NodeSummary } from "@md-code/follow-architecture/entities/overview/summaries.js";

// The nodes section as a list — the shared list-or-map walk, the same one the
// tree builder reads. A map value that is not a record is dropped (null).
const rawList = (raw: Arch["raw"]["nodes"]): RawNode[] => keyedDefs(raw).filter((n): n is RawNode => n != null);

const childName = (c: RawChild): string => {
	if (typeof c === "string") return c;
	const base = c.node ? `→ ${c.node}` : (c.name ?? JSON.stringify(c));
	const entities = toList(c.entity).filter((r): r is string => typeof r === "string");
	return entities.length ? `${base} → ${entities.join(", ")}` : base;
};

// Files that land in a folder which failed its node's `required` children are
// NOT in the tree: that folder is not a node of the architecture, so counting
// its files under the node would claim they live somewhere legal.
const fileLanding = (files: readonly string[], arch: Arch): Map<string, string[]> => {
	const byNode = new Map<string, string[]>();
	for (const rel of files) {
		const hit = deepestMatch(rel, arch);
		if (!hit) continue;
		if (missingRequiredChild(hit.node, arch, rel, [...files])) continue;
		const slug = hit.node.slug;
		const list = byNode.get(slug);
		if (list) list.push(rel);
		else byNode.set(slug, [rel]);
	}
	return byNode;
};

const reportText = (raw: RawNode): string | null => {
	const report = raw.report;
	if (typeof report === "string") return report;
	return isObj(report) ? stringField(report, "description") || stringField(report, "message") || null : null;
};

const nodeSummary = (n: ArchNode, raw: RawNode, owned: string[], repoRoot: string): NodeSummary => ({
	slug: n.slug,
	name: n.name,
	paths: n.variants.map((v) => v.path),
	isFile: Boolean(n.isFile),
	parents: n.parents.filter((p): p is string => Boolean(p)),
	children: (raw.children ?? []).map(childName),
	report: reportText(raw),
	files: owned.slice(0, 40),
	fileCount: owned.length,
	lineCount: owned.reduce((sum, rel) => sum + lineCount(path.join(repoRoot, rel)), 0),
	exampleFile: owned[0] ?? null,
	sample: owned[0] ? { file: owned[0], ...snippet(path.join(repoRoot, owned[0]), 1, { max: 12 }) } : null,
	entities: [],
});

// Which code entities this node gives a home to: its own `entity:` children.
const entitiesOfNode = (slug: string, arch: Arch): string[] =>
	Object.keys(arch.nodes.entityHomes).filter((entity) => arch.nodes.entityHomes[entity].some((h) => h.node === slug));

const buildNodes = (args: { arch: Arch; files: readonly string[]; repoRoot: string }): { nodes: NodeSummary[] } => {
	const { arch, files, repoRoot } = args;
	const rawBySlug = new Map(rawList(arch.raw.nodes).map((n) => [n.slug, n]));
	const landings = fileLanding(files, arch);

	const nodes = arch.nodes.all.map((n) => {
		const raw = rawBySlug.get(n.slug) ?? { name: n.name };
		const owned = (landings.get(n.slug) ?? []).sort();
		const summary = nodeSummary(n, raw, owned, repoRoot);
		summary.entities = entitiesOfNode(n.slug, arch);
		return summary;
	});

	return { nodes };
};

export { buildNodes, rawList };
