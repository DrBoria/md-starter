"use strict";

// The boundary panel: WHO may reach the node the relation touched. The list is
// NOT recomputed here — it is the engine's own verdict (`token.why.entities`), the
// same array the sentence and the repairs print. One evaluation, three readers.

import type { ArchNode } from "@md-code/follow-architecture/entities/architecture.js";
import type { NodeSummary } from "@md-code/follow-architecture/entities/overview/summaries.js";
import type { Boundary } from "@md-code/follow-architecture/entities/overview/finding.js";

const boundaryDetail = (args: {
	ownerNode: ArchNode | null;
	targetNode: NodeSummary | null;
	entities: readonly string[];
}): Boundary | null => {
	const { ownerNode, targetNode, entities } = args;
	if (!targetNode) return null;
	const where = targetNode.paths.join(" | ");
	const list = entities.filter(Boolean);
	const ownerPath = ownerNode ? ownerNode.path : "";
	const ownerText = ownerNode ? `\`${ownerNode.slug}\` (${ownerPath})` : "no declared node";
	return {
		targetNode: targetNode.slug,
		targetPaths: targetNode.paths,
		ownerNode: ownerNode?.slug ?? null,
		ownerPaths: ownerNode ? [ownerNode.path] : [],
		summary: `\`${targetNode.slug}\` (${where}) may be reached only from: ${list.length ? list.join(", ") : "—"}. This file belongs to ${ownerText}, which is not on that list.`,
		allowed: list,
	};
};

export { boundaryDetail };
