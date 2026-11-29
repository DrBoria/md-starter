"use strict";

// WHAT IS IN THE FILE — every way code enters and leaves the module, the files
// around it, and every meaningful node below it. The imports/exports readers
// live in `file-imports` / `file-exports`; this module puts the file's facts
// together. Loading lives in `project`, declaration-following in `resolve`.

import { type Project, type SourceFile } from "ts-morph";
import { linesOf, descriptor, descendantsOf } from "./tree";
import { readsFact } from "./properties";
import { importNameModules } from "./resolve";
import { importsOf } from "./file-imports";
import { exportsOf } from "./file-exports";
import { placeOf } from "@md-code/follow-architecture/entities/location";
import type { AliasMap } from "./project";
import type { FileFacts, Candidate } from "@md-code/follow-architecture/entities/facts";

// Raw facts about a whole file. `repoFiles` is the repo-relative file list used
// to compute the folder facts.
interface CollectOptions {
	rel: string;
	repoFiles?: string[];
	aliases?: AliasMap;
	repoRoot: string;
	candidates?: Candidate[];
	// How many re-export hops a barrel chain may take before the walk gives up and
	// leaves the name on the module (`barrelDepth`, the tool's option).
	barrelDepth?: number;
	// The run's project: the only thing that can read a MODULE the file imports
	// (a barrel's exports, for the walk to the declaring file).
	project?: Project;
}

const buildFileFacts = (sf: SourceFile, options: CollectOptions): FileFacts => {
	const { rel, repoFiles, aliases, repoRoot, candidates } = options;
	// The import map is rebuilt here because reads are a FILE fact, not a
	// per-candidate one: a read is a property of the file's surface.
	const importMap = importNameModules(sf, repoRoot, aliases, repoFiles);
	const exports = exportsOf(sf, importMap, options);
	const imports = importsOf(sf, options);
	const reads = readsFact(sf, importMap);

	return {
		// The whole file, as one array of lines: `lines[0]` is the first,
		// `lines.length` the count.
		lines: linesOf(sf),
		imports,
		exports,
		// WHERE this file is — one fact, built by `entities/location.placeOf`: the
		// names it is made of, its parts, its folder, its parent, its neighbours and
		// its position among them. Nothing about the place is computed here.
		location: placeOf(rel, repoFiles),
		reads,
		// What is in the file: its own node, and every node below it.
		kind: { own: descriptor(sf), descendants: descendantsOf(sf) },
		candidates: candidates ?? [],
		entities: [...new Set((candidates ?? []).map((c) => c.entity).filter((r): r is string => Boolean(r)))],
	};
};

// The facts of a file are the same every time it is read in a run: the source is
// parsed once, `repoFiles`/`aliases`/`repoRoot` describe the SAME repo. A run
// reads a file's facts in several places (the linted file's pipeline and the
// project-wide index, for instance), so they are computed once per SourceFile
// and handed out as a shallow copy — a consumer may attach `entities` to the
// file's fact object without touching the cached one. Guarded by the file's
// current text: an overwritten SourceFile has different facts. The barrel budget is
// part of the key too — the same file walked with a different `barrelDepth`
// answers a different declaring file.
const FILE_FACTS = new WeakMap<SourceFile, { text: string; depth: number | undefined; facts: FileFacts }>();
const collectFileFacts = (sf: SourceFile, options: CollectOptions): FileFacts => {
	// A caller that hands real `candidates` derives `entities` from them, so that
	// result is its own and is not cached.
	if (options.candidates?.length) return buildFileFacts(sf, options);
	const text = sf.getFullText();
	const cached = FILE_FACTS.get(sf);
	if (cached && cached.text === text && cached.depth === options.barrelDepth) return { ...cached.facts };
	const facts = buildFileFacts(sf, options);
	FILE_FACTS.set(sf, { text, depth: options.barrelDepth, facts });

	return { ...facts };
};

// Drop this file's cached facts, for the same reason as the comment cache: they
// are derived from a syntax tree the run has finished with.
const releaseFileFacts = (sf: SourceFile): void => {
	FILE_FACTS.delete(sf);
};

export { collectFileFacts, releaseFileFacts };
export type { CollectOptions };
