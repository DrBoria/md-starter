"use strict";

// The per-file pipeline. One entry point the CLI and the ESLint rule both call,
// in named phases: load the source file and collect its facts
// (`pipeline-facts`), classify the candidates' entities, assert those entities'
// homes (`pipeline-entities`), report the pieces no entity describes
// (`pipeline-unclassified`), then run the three check layers — node tree, node
// structure, and rules. Every layer receives the same context and appends
// findings to the same list.

import type { Project } from "ts-morph";
import { createTsProject } from "./entities/ast";
import { classifyEntities } from "./code-entities/classify";
import { projectEntityIndex, entityScope, objectsFor } from "./code-entities/project";
import { checkTree } from "./entities/tree";
import { checkFinally } from "./nodes/finally";
import { checkRules } from "./rules";
import { findingFrom } from "./report/cli-report";
import { collectFacts } from "./pipeline-facts";
import { checkEntityHomes } from "./pipeline-entities";
import { checkUnclassified } from "./pipeline-unclassified";
import type { Arch, Rule, QueryFilter } from "./entities/architecture";
import type { Candidate } from "./entities/facts";
import type { Finding } from "./entities/findings";
import type { SeenStore } from "./utils/seen";

// Does any filter name the project-wide `entity` scope (as a field or a
// `$entity.…` reference)? Only then is the project-wide classify pass worth
// running — a config that never asks for it pays nothing.
 
const filterNamesCodeEntity = (filter: QueryFilter): boolean => {
	if (typeof filter === "string") return filter.includes("$entity");
	if (Array.isArray(filter)) return filter.some(filterNamesCodeEntity);
	if (filter === null || typeof filter !== "object") return false;

	return Object.entries(filter).some(([key, value]) => key === "entity" || filterNamesCodeEntity(value));
};

const ruleNamesCodeEntity = (inv: Rule): boolean =>
	inv.when !== null && filterNamesCodeEntity(inv.when) ? true : inv.infer.some(filterNamesCodeEntity) || inv.children.some(ruleNamesCodeEntity);

const namesCodeEntity = (invs: readonly Rule[]): boolean => invs.some(ruleNamesCodeEntity);

// Does the config ever READ the checker facts (`references`, `implementations`)?
// Answering either is a project-wide type-checker call per exported name — the
// heaviest fact a scan produces — so the pipeline only asks for them when some
// filter can actually use them. A conservative scan of the serialized policy:
// when the key appears anywhere, it computes (never silently drops a fact a rule
// depends on).
const configMentions = (arch: Arch, fact: string): boolean => {
	try {
		return JSON.stringify({ rules: arch.rules, entities: arch.entities }).includes(`"${fact}"`);
	} catch {
		return true;
	}
};

const usageNeeded = new WeakMap<object, boolean>();
const needsUsage = (arch: Arch): boolean => {
	const cached = usageNeeded.get(arch);
	if (cached !== undefined) return cached;
	const need = configMentions(arch, "references") || configMentions(arch, "implementations");
	usageNeeded.set(arch, need);

	return need;
};

// The lazy `entity` scope: entity slug → the project-wide classified pieces.
// Defined as a getter so the whole-project scan runs only when a filter reads
// it, and memoised in the closure so it runs once per file.
const defineCodeEntity = (facts: object, build: () => Record<string, Candidate[]>): void => {
	let cached: Record<string, Candidate[]> | null = null;
	Object.defineProperty(facts, "entity", {
		enumerable: true,
		configurable: true,
		get: () => (cached ??= build()),
	});
};

const checkFile = (...args: [abs: string, arch: Arch, project: Project, repoFiles: string[], dedupe: SeenStore]): Finding[] => {
	const [abs, arch, project, repoFiles, dedupe] = args;
	// 1. LOAD → FACTS: candidates once, facets attached, the file's fact set.
		const { ctx, candidates, fileFacts } = collectFacts(abs, arch, project, repoFiles, dedupe, needsUsage(arch));
	// 2. ENTITYS: classify, then fill the two fields that need the classification.
	const { present, entityCtx, candidates: withEntities } = classifyEntities(candidates, arch.entities ?? {}, arch, fileFacts);
	ctx.entities = present;
	ctx.entityCtx = entityCtx;
	// `c.file` is the snapshot every candidate carries, and entities are known only
	// now: filling them here keeps "the file this piece sits in" complete instead
	// of a copy that silently lacks the one field a rule asks about.
	fileFacts.entities = [...new Set<string>(present)];
	// File facts (candidates attached) — the rules' filter target.
	// `repoFiles` travels with the facts: an edge's module is a repo FILE or a
	// library SPECIFIER, and the file list is the one place that tells them apart.
	ctx.facts = { ...fileFacts, candidates: withEntities, entities: [...new Set(present)], repoFiles };
	// The project-wide entity index serves two things, both lazy: the `entity`
		// scope a filter can navigate, and the objects resolution resolves against.
		if (namesCodeEntity(arch.rules)) defineCodeEntity(ctx.facts, () => entityScope(projectEntityIndex(project, arch, repoFiles)));
		ctx.objectsFor = (slugs) => objectsFor(projectEntityIndex(project, arch, repoFiles), slugs);
	const out: Finding[] = [];
	// 3. ENTITY HOMES: every candidate must fit its entity's declared home.
	checkEntityHomes(withEntities, ctx, arch, out);
	// 4. UNCLASSIFIED: the pieces no entity describes, and the file nothing describes.
	checkUnclassified(withEntities, { present, ctx, arch, project, repoFiles, out });
	// 5. STRUCTURE: the node tree, then the built-in structure rule (kind +
	// declaration), then the rules.
	checkTree(ctx.rel, arch, out, findingFrom, ctx.facts, ctx.repoFiles);
	checkFinally(ctx, arch, out, findingFrom);
	checkRules(arch.rules, ctx, out, findingFrom, dedupe);

	return out;
};

export { checkFile, createTsProject };
