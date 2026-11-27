"use strict";

// WHICH PROJECT A RUN OPENS, AND HOW LONG IT LIVES.
//
// A scan asks two kinds of question, and they differ in what they need in
// memory:
//
//  - about ONE file: which pieces it declares, which entity each piece carries,
//    what its syntax does. One file's syntax would be enough.
//  - about the WHOLE repo: who uses a name (`references`, `implementations`),
//    which custom properties every stylesheet declares, where the lookalikes of
//    a folder are. A project holding one file answers "nobody" for a helper the
//    rest of the repo calls, so these questions force a project over EVERY
//    scanned file.
//
// Sharding was tried and measured: a batch project for the per-file work does not
// help. The whole-repo project has to exist anyway (the questions above are
// always asked), so the second project only parses every file twice — same
// memory, more time. What is left here is therefore ONE project over every
// scanned file, created on the first question that needs it, so a run that asks
// nothing (an all-unchanged warm run) pays nothing for it.
//
// The ESLint rule already owns such a project, and linting interleaves repos in
// one process: a run is a NAMED entry (one per repo root), and the rule hands its
// project in instead of letting this module open a second copy.

import { openProject } from "./config-project";
import type { Project } from "ts-morph";
import type { Arch } from "./entities/architecture";
import type { ProjectEntityIndex } from "./code-entities/project";

type ScanRun = {
	repoRoot: string;
	arch: Pick<Arch, "aliases">;
	// Every file the scan looks at, in scan order.
	absFiles: readonly string[];
	// The project over those files, once something asked for it.
	whole: Project | null;
};

const runs = new Map<string, ScanRun>();
let current: ScanRun | null = null;
// The project-wide entity index, when the run got it from the file index instead
// of reading every file: the pass that builds it is the run's most expensive one,
// and a run whose records are all fresh would otherwise repeat it for nothing.
let adopted: ProjectEntityIndex | null = null;

// Make `repoRoot`'s run current, creating it on first sight. `whole` is a project
// the caller already built over the same file list — reusing it is the point, as
// a second copy would double the largest structure in the run.
const openRun = (next: {
	repoRoot: string;
	arch: Pick<Arch, "aliases">;
	absFiles: readonly string[];
	whole?: Project | null;
}): void => {
	openedProjects = 0;
	const known = runs.get(next.repoRoot);
	if (known && known.absFiles === next.absFiles) {
		current = known;
		if (next.whole) known.whole = next.whole;

		return;
	}
	adopted = null;
	const created: ScanRun = {
		repoRoot: next.repoRoot,
		arch: next.arch,
		absFiles: next.absFiles,
		whole: next.whole ?? null,
	};
	runs.set(next.repoRoot, created);
	current = created;
};

// A CLI run's end: the run's project goes away with it. (The ESLint rule never
// ends its run — its state lives as long as the lint session.)
const endRun = (): void => {
	if (current) runs.delete(current.repoRoot);
	current = null;
};

const runIsOpen = (): boolean => current != null;

// Hand the run an index it did not have to build (`code-entities/project` reads it
// before its own pass), or clear it with null.
const adoptEntityIndex = (index: ProjectEntityIndex | null): void => {
	adopted = index;
};

// Where a run that never enumerated the tree can get the project-wide index from:
// the index file's own summaries and pieces. The rule path asks about one file at
// a time and never walks the repo, so without this its first check would read every
// file's syntax to answer a question the index already answered. The source is
// consulted ONCE per run (the run caches what it returns by its file list).
let registrySource: (() => ProjectEntityIndex | null) | null = null;

const useRegistrySource = (source: (() => ProjectEntityIndex | null) | null): void => {
	registrySource = source;
};

const sourcedRegistry = (): ProjectEntityIndex | null => (registrySource === null ? null : registrySource());

const adoptedEntityIndex = (): ProjectEntityIndex | null => adopted;

// The files the run scans, in scan order. The array's identity is the run's
// identity: a cache keyed by it belongs to one run only.
const scannedFiles = (): readonly string[] => current?.absFiles ?? [];

// The project over every scanned file — created on first use, which is where the
// run's largest structure comes from.
//
// Asked before any run was opened, nothing is scanned: an empty project sees no
// files, so a whole-repo question reads "no evidence" instead of taking a lint
// session down. That answer is WRONG for a real scan, so the state is made loud
// where it can be seen — a process warning on stderr (a technical note about the
// run, not a sentence about the config a reader has to act on) — while the run
// itself keeps going. Both entry points (the CLI and the rule) open a run before
// the first question, so this is a wiring bug, not a state a scan reaches.
const NO_FILES: readonly string[] = [];
const EMPTY = { repoRoot: "", arch: { aliases: {} }, files: NO_FILES };
let warnedNoRun = false;

const warnNoRun = (): void => {
	if (warnedNoRun) return;
	warnedNoRun = true;
	process.emitWarning("follow-architecture: a whole-repo question was asked with no scan run open (empty project)");
};

// How many whole-repo projects this run has BUILT (not merely asked for): the
// number a run must keep at one — the extraction's answer pass builds it, the
// checks reuse it, and a second one would be a second parse of the repo.
let openedProjects = 0;

const wholeRepoProject = (): Project => {
	if (current == null) {
		warnNoRun();

		return openProject(EMPTY.repoRoot, EMPTY.files, EMPTY.arch);
	}
	if (current.whole == null) {
		current.whole = openProject(current.repoRoot, current.absFiles, current.arch);
		openedProjects += 1;
	}

	return current.whole;
};

const projectsOpened = (): number => openedProjects;

// That project when something already opened it.
const openWholeRepoProject = (): Project | null => current?.whole ?? null;

export {
	openRun,
	endRun,
	runIsOpen,
	scannedFiles,
	wholeRepoProject,
	projectsOpened,
	openWholeRepoProject,
	adoptEntityIndex,
	adoptedEntityIndex,
	useRegistrySource,
	sourcedRegistry,
};
