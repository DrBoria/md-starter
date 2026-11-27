"use strict";

// finally-follow-architecture: the built-in structure rule. Four questions,
// one module each, no wording (that lives in report/errorTypes).

import { fillTemplate } from "@md-code/follow-architecture/entities/location.js";
import { deepestMatch } from "@md-code/follow-architecture/entities/tree/index.js";
import { missingRequiredChild } from "@md-code/follow-architecture/nodes/children.js";
import { EDGE_FACTS } from "@md-code/follow-architecture/entities/kinds.js";

import { fitsEntity } from "./entities";
import { checkRequiredChildren } from "./required";
import { checkChildQueries } from "./queries";
import { checkRelations } from "./relations";
import { emitFindings } from "./emit";
import type { Arch, ArchNode } from "@md-code/follow-architecture/entities/architecture.js";
import type { FileContext } from "@md-code/follow-architecture/entities/context.js";
import type { Finding, FindingFrom } from "@md-code/follow-architecture/entities/findings.js";
import type { Violation } from "./violation";

// The node's own structure questions, asked of the file that matched it: the
// required children, the child queries, the relations — then one finding per
// decision.
const checkNode = (ctx: FileContext, node: ArchNode, out: Finding[], findingFrom: FindingFrom): void => {
	const violations: Violation[] = [];
	checkRequiredChildren(ctx, node, out, findingFrom);
	checkChildQueries(ctx, node, violations);
	checkRelations(ctx, ctx.arch, violations);
	emitFindings(violations, ctx, node, out, findingFrom);
};

const checkFinally = (ctx: FileContext, arch: Arch, out: Finding[], findingFrom: FindingFrom): void => {
	const match = deepestMatch(ctx.rel, arch);
	if (!match) return;
	checkNode(ctx, match.node, out, findingFrom);
};

const __exported_missingRequiredChild = (
	node: ArchNode,
	arch: Arch,
	rel: string,
	files: string[] | null | undefined,
): boolean => missingRequiredChild(node, arch, rel, { repoFiles: files, concreteFolder: fillTemplate });
export { checkFinally, fitsEntity, __exported_missingRequiredChild as missingRequiredChild, EDGE_FACTS };
