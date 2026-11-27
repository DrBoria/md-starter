"use strict";

// The REAL EXAMPLES on an entity card: the overview re-walks the sources and
// classifies candidates with the same engines the rule uses, so every card
// shows actual matches from this repository with a code snippet and the marks
// of what made the piece that entity.

import * as path from "node:path";
import type { Project } from "ts-morph";
import {
	loadSourceFile,
	collectCandidates,
	collectFileFacts,
	importNameModules,
} from "@md-code/follow-architecture/entities/ast/index.js";
import { classifyEntities } from "@md-code/follow-architecture/code-entities/classify.js";
import { attachToCandidates as attachCssFacts } from "@md-code/follow-architecture/css/index.js";
import { enrich as attachFrameworkFacts } from "@md-code/follow-architecture/frameworks/index.js";
import { groupBy } from "@md-code/follow-architecture/utils/group.js";
import { snippet, readText } from "./scan";
import { matchedRanges } from "./entity-marks";
import type { Arch } from "@md-code/follow-architecture/entities/architecture.js";
import type { Candidate } from "@md-code/follow-architecture/entities/facts.js";
import type { EntityExample } from "@md-code/follow-architecture/entities/overview/summaries.js";

const MAX_EXAMPLES_PER_ENTITY = 8;

// A NAMED piece beats an anonymous one as the face of an entity: anonymous
// matches are kept (they are real matches) but sorted after the named ones.
const exampleRank = (c: Candidate): number => (c.name ? 0 : 1);

// The candidates of one file, with the facets and file facts attached in the
// engine's own order, then classified. A file the engines cannot read is
// skipped — the card shows what IS there, never a guess.
const classifiedFile = (
	rel: string,
	ask: { arch: Arch; repoRoot: string; repoFiles: string[]; project: Project },
): Candidate[] => {
	const { arch, repoRoot, repoFiles, project } = ask;
	const abs = path.join(repoRoot, rel);
	try {
		const sf = loadSourceFile(project, abs, readText(abs));
		const importMap = importNameModules(sf, repoRoot, arch.aliases ?? {}, repoFiles);
		const candidates = collectCandidates(sf, importMap, rel, repoRoot, { usage: false });
		attachFrameworkFacts(candidates, { rel, sf, text: readText(abs), repoRoot });
		attachCssFacts(candidates, { sf });
		const fileFacts = collectFileFacts(sf, { rel, repoFiles, aliases: arch.aliases ?? {}, repoRoot, candidates: [] });
		for (const c of candidates) c.file = fileFacts;
		return classifyEntities(candidates, arch.entities ?? {}, arch).candidates;
	} catch {
		return [];
	}
};

// One example row: the piece, its window, and the marks of its own infer.
const exampleOf = (c: Candidate, rel: string, ask: { arch: Arch; repoRoot: string }): EntityExample => {
	const line = c.lines?.[0] ?? 1;
	return {
		file: rel,
		line,
		name: c.name ?? "(anonymous)",
		rank: exampleRank(c),
		code: snippet(path.join(ask.repoRoot, rel), line),
		matched: matchedRanges(c, ask.arch.entities?.[c.entity ?? ""]?.infer),
	};
};

// Named first, document order within each group; then cap. The overflow count
// stays honest: every match beyond the cap is counted, not dropped. The count
// travels BESIDE the list (the payload is JSON — a property on an array would
// serialize to nothing).
type ExampleBucket = { list: EntityExample[]; overflow: number };
const capped = (list: EntityExample[]): ExampleBucket => {
	list.sort((a, b) => a.rank - b.rank);
	if (list.length <= MAX_EXAMPLES_PER_ENTITY) return { list, overflow: 0 };
	return { list: list.slice(0, MAX_EXAMPLES_PER_ENTITY), overflow: list.length - MAX_EXAMPLES_PER_ENTITY };
};

const collectExamples = (ask: {
	arch: Arch;
	files: string[];
	repoRoot: string;
	repoFiles: string[];
	project: Project;
}): Map<string, ExampleBucket> => {
	const rows: { entity: string; example: EntityExample }[] = [];
	for (const rel of ask.files) {
		for (const c of classifiedFile(rel, ask)) {
			if (!c.entity) continue;
			rows.push({ entity: c.entity, example: exampleOf(c, rel, ask) });
		}
	}
	const buckets = groupBy(rows, (r) => r.entity);
	return new Map(buckets.map(([entity, items]) => [entity, capped(items.map((r) => r.example))]));
};

export { collectExamples };
export type { ExampleBucket };
