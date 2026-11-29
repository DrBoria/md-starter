"use strict";

// The FACTS phase of the per-file pipeline: load the source file, collect the
// candidates once, attach the facet readings (framework, CSS, call depth), and
// build the file's fact set. Classification and the file facts both consume the
// same candidates, so nothing is collected twice.

import * as path from "node:path";
import type { Project, SourceFile } from "ts-morph";
import { toRel } from "./utils/imports";
import { walkFile } from "./code-entities/walk";
// Does the config ever READ the checker facts (`references`, `implementations`)?
// Answering either is a project-wide type-checker call per exported name — the
// heaviest fact a scan produces — so the extraction only asks for them when some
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

import type { Arch } from "./entities/architecture";
import type { FileContext } from "./entities/context";
import type { Candidate, FileFacts } from "./entities/facts";

// The file's place and the run's shared state, before any fact is collected.
const buildFileContext = (abs: string, arch: Arch, load: { sf: SourceFile; repoFiles: string[] }): FileContext => {
	const repoRoot = arch.repoRoot ?? ".";
	const rel = toRel(repoRoot, abs);

	return {
		abs,
		rel,
		dir: path.posix.dirname(rel),
		basename: path.posix.basename(rel),
		sf: load.sf,
		repoRoot,
		aliases: arch.aliases ?? {},
		// The built architecture — scope entries (`{ node: slug }`) resolve
		// against the tree, and filters may reference it too.
		arch,
		entities: [],
		entityCtx: null,
		facts: null,
		repoFiles: load.repoFiles,
	};
};

// The file's facts are needed BEFORE classification — an entity may be recognised
// by what the file depends on (`file.imports`), not only by the candidate's own
// shape. That whole walk (load → candidates → facets → file facts → classify) is
// ONE function (`code-entities/walk`), shared with the editor's index and the
// report's cards; this phase only adds what the pipeline itself needs: the file's
// context, and the decision whether the checker facts are worth computing.
const collectFacts = (
	...args: [
		abs: string,
		arch: Arch,
		project: Project,
		repoFiles: string[],
		usage?: boolean,
		record?: boolean,
		inText?: string,
	]
): { ctx: FileContext; candidates: Candidate[]; fileFacts: FileFacts; text: string } => {
	const [abs, arch, project, repoFiles, usage = true, record = false, inText] = args;
	const walked = walkFile({
		rel: toRel(arch.repoRoot ?? ".", abs),
		arch,
		repoRoot: arch.repoRoot ?? ".",
		repoFiles,
		aliases: arch.aliases,
		project,
		text: inText,
		usage,
		record,
	});
	// `repoRoot` lets the type-resolved facts (`assignments[].type`,
	// `parameters[].typeFile`) be repo-relative, which is what
	// `location: { node: … }` matches against.
	const ctx = buildFileContext(abs, arch, { sf: walked.sf, repoFiles });

	return { ctx, candidates: walked.candidates, fileFacts: walked.fileFacts, text: walked.text };
};

export { needsUsage, collectFacts };
