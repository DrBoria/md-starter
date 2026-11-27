"use strict";

// The accessor-import check: an entity handed out ONLY through declared accessors
// (`scopeAccess`) may not be imported by name. The rule is the architecture's
// own — the engine only reads which accessors an entity declares and which names
// an import takes out.

import { hitOf } from "@md-code/follow-architecture/entities/queries.js";
import { homesOf } from "@md-code/follow-architecture/entities/location.js";
import { RELATION } from "@md-code/follow-architecture/entities/kinds.js";
import { SCOPE } from "@md-code/follow-architecture/code-entities/entities.js";
import type { Arch, ActionDef, QueryFilter } from "@md-code/follow-architecture/entities/architecture.js";
import type { FileContext } from "@md-code/follow-architecture/entities/context.js";
import type { ImportFact } from "@md-code/follow-architecture/entities/facts.js";
import type { Violation } from "./violation";

// The function-scope accessors an entity declares — the only names it is handed
// out as.
const accessorsOf = (action: ActionDef | undefined): string[] =>
	(action?.scopeAccess ?? []).filter((x) => x.scope === SCOPE.FUNCTION).map((x) => x.segments[0]);

// The entity's own concrete homes (no placeholders): where an import of it may
// resolve to.
const ownFilesOf = (arch: Arch, entitySlug: string): string[] =>
	homesOf(arch, entitySlug)
		.map((h) => h.template)
		.filter((t) => !/[*{]/.test(t));

// One entity's accessor rule, asked of the file's imports.

const checkEntityAccess = (
	ctx: FileContext,
	entitySlug: string,
	accessors: string[],
	violations: Violation[],
): void => {
	const arch = ctx.arch;
	const ownFile = ownFilesOf(arch, entitySlug);
	const importFilter: QueryFilter = {
		resolved: { in: ownFile },
		typeOnly: { equals: false },
		named: { any: { not: { in: accessors } } },
	};
	const repoImports: ImportFact[] = ctx.facts?.imports ?? [];
	const scope = { arch, fileRel: ctx.rel };
	for (const imp of hitOf(repoImports, { any: importFilter }, scope)) {
		const bad = hitOf(imp.named ?? [], { any: { not: { in: accessors } } }, scope);
		if (!bad.length) continue;
		violations.push({
			line: imp.line ?? 1,
			text: `\`${bad.join("`, `")}\` is taken out of \`${imp.resolved}\`, but \`${entitySlug}\` is handed out only as ${accessors.map((a) => `\`${a}(…)\``).join(", ")}`,
			fix: `Import one of the declared accessors (${accessors.join(", ")}) instead of \`${bad[0]}\`.`,
		});
	}
};

const checkAccessorImports = (
	ctx: FileContext,
	arch: Arch,
	declared: Map<string, Map<string, ActionDef>>,
	violations: Violation[],
): void => {
	for (const entitySlug of Object.keys(arch.entities ?? {})) {
		const accessors = accessorsOf(declared.get(RELATION.CALL)?.get(entitySlug));
		if (!accessors.length) continue;
		checkEntityAccess(ctx, entitySlug, accessors, violations);
	}
};

export { checkAccessorImports };
