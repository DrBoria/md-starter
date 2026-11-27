"use strict";

// A file that matches a declared child's query but sits outside it.

import { matches } from "@md-code/follow-architecture/entities/queries.js";
import { nodePrefixRe } from "@md-code/follow-architecture/nodes/children.js";
import { fillTemplate } from "@md-code/follow-architecture/entities/location.js";
import type { ArchNode } from "@md-code/follow-architecture/entities/architecture.js";
import type { FileContext } from "@md-code/follow-architecture/entities/context.js";
import type { Violation } from "./violation";

const checkChildQueries = (ctx: FileContext, node: ArchNode, violations: Violation[]): void => {
	for (const child of node.children) {
		if (!child.query) continue;
		if (!matches(ctx.facts, child.query)) continue;
		const childPath = node.path === "." ? child.name : `${node.path}/${child.name}`;
		const { re } = nodePrefixRe(childPath ?? "");
		if (re.test(ctx.rel)) continue; // already in the right place
		const where = fillTemplate(childPath, ctx.rel);
		violations.push({
			line: 1,
			text: `this file matches the query of node \`${child.slug ?? child.name}\` and belong in \`${where}\``,
		});
	}
};

export { checkChildQueries };
