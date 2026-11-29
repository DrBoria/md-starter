"use strict";

// The REAL EXAMPLES on an entity card: the overview re-walks the sources and
// classifies candidates with the same engines the rule uses, so every card
// shows actual matches from this repository with a code snippet and the marks
// of what made the piece that entity.

import * as path from "node:path";
import type { Project } from "ts-morph";
import { walkFile } from "@md-code/follow-architecture/code-entities/walk";
import { groupBy } from "@md-code/follow-architecture/utils/group";
import { snippet } from "./scan";
import { matchedRanges } from "./entity-marks";
import type { Arch } from "@md-code/follow-architecture/entities/architecture";
import type { Candidate, FileFacts } from "@md-code/follow-architecture/entities/facts";
import type { EntityExample } from "@md-code/follow-architecture/entities/overview/summaries";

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
): { candidates: Candidate[]; present: string[]; fileFacts: FileFacts | null } => {
	const { arch, repoRoot, repoFiles, project } = ask;
	try {
		// The SAME walk the engine runs (`code-entities/walk`): the cards show the
		// classification the run made, not a second opinion assembled here.
		const walked = walkFile({
			rel,
			arch,
			repoRoot,
			repoFiles,
			aliases: arch.aliases ?? {},
			project,
			usage: false,
		});

		return { candidates: walked.classified.candidates, present: walked.classified.present, fileFacts: walked.fileFacts };
	} catch {
		return { candidates: [], present: [], fileFacts: null };
	}
};

// A MODULE entity (a barrel) is the file itself: no piece names it, so the card
// shows the file as its own row. The marks are the file's — the same facts
// `classifyEntities` classified it by, read through the candidate view the marks
// walk (`lines`, `kind`, `location`).
const moduleExampleOf = (rel: string, entity: string, fileFacts: FileFacts, ask: { arch: Arch; repoRoot: string }): EntityExample => ({
	file: rel,
	line: 1,
	name: rel.slice(rel.lastIndexOf("/") + 1),
	rank: 0,
	code: snippet(path.join(ask.repoRoot, rel), 1),
	matched: matchedRanges(fileFacts as unknown as Candidate, ask.arch.entities?.[entity]?.infer),
});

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
	// One row per (entity, file, line, name): the same declaration is collected
	// twice (the `const Box = …` and the arrow it holds) and a card counts what
	// the code SHOWS, not how many node shapes the walk produced.
	const seen = new Set<string>();
	const push = (entity: string, example: EntityExample): void => {
		const key = `${entity}|${example.file}|${example.line}|${example.name}`;
		if (seen.has(key)) return;
		seen.add(key);
		rows.push({ entity, example });
	};
	for (const rel of ask.files) {
		const file = classifiedFile(rel, ask);
		const carried = new Set<string>();
		for (const c of file.candidates) {
			if (!c.entity) continue;
			carried.add(c.entity);
			push(c.entity, exampleOf(c, rel, ask));
		}
		// The entities the FILE answered for itself (a barrel) with no piece to carry them.
		if (!file.fileFacts) continue;
		for (const entity of file.present) {
			if (!carried.has(entity)) push(entity, moduleExampleOf(rel, entity, file.fileFacts, ask));
		}
	}
	const buckets = groupBy(rows, (r) => r.entity);
	return new Map(buckets.map(([entity, items]) => [entity, capped(items.map((r) => r.example))]));
};

export { collectExamples };
export type { ExampleBucket };
