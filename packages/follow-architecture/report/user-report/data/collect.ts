"use strict";

// Assemble the single JSON payload the overview UI renders. Everything the
// browser needs is computed here, so the React bundle stays dumb and the HTML
// file is fully self-contained (openable from disk, no server, no network).

import * as path from "node:path";
import { buildNodes } from "./nodes";
import { buildEntities } from "./entities";
import { buildRules } from "./rules";
import { enrichFindings } from "./findings";
import { buildFileTree } from "./file-tree";
import { observedFor } from "@md-code/follow-architecture/report/observed";
import { buildAccessGraph } from "./graph";
import { countBy } from "@md-code/follow-architecture/utils/count";
import type { OverviewInput } from "@md-code/follow-architecture/entities/overview/input";
import type { OverviewData } from "@md-code/follow-architecture/entities/overview/data";

const collectOverviewData = (input: OverviewInput): OverviewData => {
	const { arch, findings, orphans, files, repoFiles, repoRoot, architecturePath, project, generatedAt } = input;
	const { nodes } = buildNodes({ arch, files, repoRoot });
	const enriched = enrichFindings({ findings, arch, nodes });
	const entities = buildEntities({ arch, files, repoRoot, repoFiles, project, nodes });
	const rules = buildRules(arch, findings);
	// Folder→folder arrows, derived from the entity actions. This is what the
	// Graph screen draws and what the tree highlights.
	// …and what the scan itself saw, aggregated by the engine: the observed pairs
	// are the arrows' numbers, the declared ones stay muted beside them.
	const access = buildAccessGraph({ arch, nodes, findings: enriched, observed: observedFor(repoRoot) });

	return {
		meta: {
			repoRoot,
			repoName: path.basename(repoRoot),
			architecturePath: architecturePath ? path.relative(repoRoot, architecturePath) : "the architecture config",
			generatedAt: generatedAt ?? new Date().toISOString(),
			filesScanned: files.length,
			orphans: orphans ?? [],
		},
		stats: {
			nodes: nodes.length,
			folders: nodes.filter((n) => !n.isFile).length,
			fileNodes: nodes.filter((n) => n.isFile).length,
			entities: entities.length,
			rules: rules.length,
			findings: enriched.length,
			filesWithFindings: new Set(enriched.map((f) => f.file)).size,
			edges: access.edges.length,
			orphans: (orphans ?? []).length,
		},
		nodes,
		access,
		entities,
		rules,
		findings: enriched,
		fileTree: buildFileTree({ files, arch, findings: enriched }),
		groups: {
			byCategory: countBy(enriched, (f) => f.category),
			byRule: countBy(enriched, (f) => f.ruleId ?? "structure"),
			byNode: countBy(enriched, (f) => f.ownerNode ?? "—"),
		},
	};
};

export { collectOverviewData };
