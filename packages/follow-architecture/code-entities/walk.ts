"use strict";

// ONE walk over ONE file: load its syntax, collect the candidates, attach every
// facet a law or an entity may be recognised by, read the file's own facts, and
// classify. Three consumers need exactly this — the CLI pipeline, the editor/ESLint
// project index, and the report's entity cards — and each of them used to assemble
// the steps by hand: a different order, a different subset of the knobs, and so a
// different answer to the same question. (The cards, for one, never handed the
// framework facet an import map, so a molecule that renders its own atoms had no
// `links` and classified as an atom; the index attached no call depth.) The steps
// are the engine's, so they live here: a consumer states its file and its mode,
// never the sequence.

import * as fs from "node:fs";
import * as path from "node:path";
import type { Project, SourceFile } from "ts-morph";
import { loadSourceFile, collectCandidates, collectFileFacts, importNameModules } from "../entities/ast";
import { attachToCandidates as attachCssFacts } from "../css";
import { classifyValue } from "../css/value/values";
import { enrich as attachFrameworkFacts } from "../frameworks";
import { attachCallDepth } from "../entities/ast/depth";
import { classifyEntities } from "./classify";
import type { Arch } from "../entities/architecture";
import type { Candidate, FileFacts, MemberFact, AnyMember } from "../entities/facts";

// What a consumer says: which file, and in which mode.
type WalkFile = {
	// The file, repo-relative (an absolute path is taken as it is).
	rel: string;
	arch: Arch;
	repoRoot: string;
	repoFiles: string[];
	aliases?: Readonly<Record<string, string>>;
	// The run's project. Without it the walk cannot resolve another module's
	// exports (a barrel chain stops at the module) and no depth chain is built.
	project?: Project;
	// The syntax, when the caller already holds it (the project index reads a
	// SourceFile it keeps alive).
	sf?: SourceFile;
	// The reader's buffer, when the disk has not caught up: it is what gets read,
	// so every fact describes what the reader sees.
	text?: string;
	// The type checker's `references`/`implementations` — the heaviest fact a scan
	// produces, asked for only when a filter can use it.
	usage?: boolean;
	// Reading FOR a record: the style templates keep their positions and no
	// resolution closure is registered (see `attachToCandidates`).
	record?: boolean;
	// The composition-depth chain (`entities/ast/depth`). It needs a project.
	depth?: boolean;
};

// What one file answers: the pieces, the file's own facts, and the pieces
// classified by the entities the architecture declares.
type WalkedFile = {
	rel: string;
	text: string;
	sf: SourceFile;
	importMap: ReadonlyMap<string, string>;
	candidates: Candidate[];
	fileFacts: FileFacts;
	classified: { candidates: Candidate[]; present: string[] };
};

// Every string member at ANY depth gets the same grammar reading: the facts are
// positions in a template (`spec.colors.section`), so the walk follows them there.
type CssMember = (MemberFact | AnyMember) & { line?: number; css?: ReturnType<typeof classifyValue> };
const classifyMembers = (members: readonly CssMember[] | undefined): void => {
	for (const member of members ?? []) {
		if (typeof member.value === "string") member.css = classifyValue(member.value, member.line ?? null);
		classifyMembers(member.members);
	}
};

const absOf = (file: WalkFile): string =>
	path.isAbsolute(file.rel) ? file.rel : path.join(file.repoRoot, file.rel);

// Load → candidates → facets → file facts → classification. The file's facts are
// read BEFORE classification — an entity may be recognised by what the file
// depends on (`file.imports`), not only by the candidate's own shape — and every
// candidate holds the same facts object, so `infer` sees everything the file
// offers, not a hand-picked subset.
const walkFile = (file: WalkFile): WalkedFile => {
	const abs = absOf(file);
	const text = file.text ?? fs.readFileSync(abs, "utf8");
	const sf = file.sf ?? loadSourceFile(file.project, abs, text);
	const repoRoot = file.arch.repoRoot ?? file.repoRoot;
	const importMap = importNameModules(sf, file.repoRoot, file.aliases, file.repoFiles);
	const candidates = collectCandidates(sf, importMap, file.rel, file.repoRoot, { usage: file.usage ?? false });
	if ((file.depth ?? true) && file.project) {
		attachCallDepth(candidates, {
			rel: file.rel,
			project: file.project,
			repoRoot,
			aliases: file.aliases,
			repoFiles: file.repoFiles,
			cache: (file.arch.depthCache ??= { memo: new Map(), files: new Map() }),
		});
	}
	attachFrameworkFacts(candidates, { rel: file.rel, sf, text, repoRoot, importMap });
	attachCssFacts(candidates, { sf, record: file.record ?? false });
	for (const candidate of candidates) classifyMembers(candidate.kind?.initializer?.members);
	const fileFacts = collectFileFacts(sf, {
		rel: file.rel,
		repoFiles: file.repoFiles,
		aliases: file.aliases,
		repoRoot: file.repoRoot,
		candidates: [],
		project: file.project,
		barrelDepth: file.arch.barrelDepth,
	});
	// The file's own facts travel with the pieces: a piece's laws read the imports
	// of the file it lives in, and a place question is the file's place.
	for (const candidate of candidates) candidate.file = fileFacts;
	const classified = classifyEntities(candidates, file.arch.entities ?? {}, file.arch, fileFacts);

	return { rel: file.rel, text, sf, importMap, candidates, fileFacts, classified };
};

export type { WalkFile, WalkedFile };
export { walkFile };
