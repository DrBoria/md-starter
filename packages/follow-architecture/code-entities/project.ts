"use strict";

// THE PROJECT-WIDE CLASSIFY PASS. A query scope may name any code entity
// (`entity.<slug>`) and read the pieces that carry it ACROSS the repo — a
// entity's object literals, for instance, live in files other than the one the
// rule is judging. Classification is per piece and per file, so the pass
// runs the SAME per-file walk (`collectCandidates` + facets + `classifyEntities`)
// over every source file and indexes the results by entity.
//
// Nothing here knows an entity name: the index is `slug → candidates`, and the
// literals are the object-literal initializers of an entity's candidates. Cached per
// project (rebuilt when the project grows), so the whole scan happens once per
// run, not once per file.

import * as fs from "node:fs";
import { Node, type ObjectLiteralExpression, type Project, type SourceFile } from "ts-morph";
import { toRel } from "@md-code/follow-architecture/utils/imports.js";
import {
	collectCandidates,
	collectFileFacts,
	createTsProject,
	importNameModules,
	loadSourceFile,
} from "@md-code/follow-architecture/entities/ast/index.js";
import { pushGroup } from "@md-code/follow-architecture/utils/group.js";
import { enrich as attachFrameworkFacts } from "@md-code/follow-architecture/frameworks/index.js";
import { attachToCandidates } from "@md-code/follow-architecture/css/index.js";
import type { ObjectLiteral } from "@md-code/follow-architecture/css/value/scope.js";
import { classifyEntities } from "./classify";
import {
	adoptedEntityIndex,
	openWholeRepoProject,
	scannedFiles,
	sourcedRegistry,
	wholeRepoProject,
} from "@md-code/follow-architecture/scan-run.js";
import { releaseFile } from "@md-code/follow-architecture/release-file.js";
import type { Arch } from "@md-code/follow-architecture/entities/architecture.js";
import type { Candidate, RecordObject } from "@md-code/follow-architecture/entities/facts.js";

// An object literal as the index keeps it: WHERE it is, not the node itself. The
// index outlives the shard project whose syntax produced it, so it holds places
// and the literals are materialised from the whole-repo project when a rule asks.
type EntityObject = { name: string; path: string; start: number };

// What the pass produces: the classified candidates per entity, and — for each
// entity — the object literals its candidates are initialised with. An object
// literal is one of those; an entity may have none (a component entity, a helper
// entity).
type ProjectEntityIndex = {
	bySlug: Map<string, Candidate[]>;
	objectsBySlug: Map<string, EntityObject[]>;
	// The entities each file's code IS — the same answer the per-file walk gives
	// (`present`), kept as data so a folder question ("what does this folder look
	// like?") is answered without parsing the folder a second time.
	entitiesByFile: Map<string, Set<string>>;
};

const emptyIndex = (): ProjectEntityIndex => ({
	bySlug: new Map(),
	objectsBySlug: new Map(),
	entitiesByFile: new Map(),
});

// Strip the wrappers that do not change a value: `(x)`, `x as T`, `x satisfies T`,
// `x!`. A literal written as `{…} satisfies SomeInterface` carries its members on
// the wrapped literal, so this is where the object node is found.
const unwrapToLiteral = (node: Node): ObjectLiteralExpression | null => {
	let current = node;
	for (;;) {
		if (
			Node.isParenthesizedExpression(current) ||
			Node.isAsExpression(current) ||
			Node.isSatisfiesExpression(current) ||
			Node.isNonNullExpression(current) ||
			Node.isTypeAssertion(current)
		) {
			current = current.getExpression();
			continue;
		}

		return Node.isObjectLiteralExpression(current) ? current : null;
	}
};

// The classified candidate a declaration's initializer belongs to: the same name
// and start line. A variable holding an object literal has one candidate whose
// `kind.initializer` is that literal, so name+line is unambiguous here.
const candidateAt = (classified: readonly Candidate[], name: string, line: number): Candidate | null =>
	classified.find((c) => c.name === name && c.lines?.[0] === line) ?? null;

// One object literal a file offers: the entity its declaration classifies as, and
// the literal's place. The node itself is not part of it — a rule that resolves CSS
// against the literal asks `materialise` for the node at that place.
type ObjectEntry = RecordObject & { path: string };

// Push an entity's object literal when the declaration's initializer is one.
// Exported default (`export default {…}`) is a declaration with the name
// `default`, so both spellings read the same way.
const addObject = (entry: {
	out: ObjectEntry[];
	classified: readonly Candidate[];
	name: string;
	line: number;
	node: ObjectLiteralExpression;
}): void => {
	const entity = candidateAt(entry.classified, entry.name, entry.line)?.entity;
	if (!entity) return;
	const node = entry.node;
	entry.out.push({ entity, name: entry.name, path: node.getSourceFile().getFilePath(), start: node.getStart() });
};

// The object-literal initializers of one file's classified candidates — the ONE
// walk both the project index and a file's record read.
const objectEntries = (sf: SourceFile, classified: readonly Candidate[]): ObjectEntry[] => {
	const out: ObjectEntry[] = [];
	for (const declaration of sf.getVariableDeclarations()) {
		const initializer = declaration.getInitializer();
		const nameNode = declaration.getNameNode();
		if (!initializer || !Node.isIdentifier(nameNode)) continue;
		const literal = unwrapToLiteral(initializer);
		if (literal)
			addObject({ out, classified, name: nameNode.getText(), line: declaration.getStartLineNumber(), node: literal });
	}
	for (const assignment of sf.getExportAssignments()) {
		const literal = unwrapToLiteral(assignment.getExpression());
		if (literal) addObject({ out, classified, name: "default", line: assignment.getStartLineNumber(), node: literal });
	}

	return out;
};

// The object-literal initializers of one file's classified candidates.
const collectObjects = (
	sf: SourceFile,
	classified: readonly Candidate[],
	objectsBySlug: Map<string, EntityObject[]>,
): void => {
	for (const object of objectEntries(sf, classified)) {
		pushGroup(objectsBySlug, object.entity, { name: object.name, path: object.path, start: object.start });
	}
};

// One file's literals as its RECORD keeps them: entity, name, position. A record
// must be data only, so the path (the same for every entry) is not repeated.
const fileObjects = (sf: SourceFile | null, classified: readonly Candidate[]): RecordObject[] =>
	sf === null ? [] : objectEntries(sf, classified).map(({ entity, name, start }) => ({ entity, name, start }));

// One file's classified candidates, with the facets an entity may be recognised
// by. The facets are attached exactly as the per-file pipeline attaches them,
// so an entity classifies the same way here and there.
// A per-file classify walk; it is not the depth walk's `read`.

const classifyFile = (
	sf: SourceFile,
	run: { arch: Arch; repoFiles: string[] },
): { rel: string; candidates: Candidate[]; present: string[] } => {
	const repoRoot = run.arch.repoRoot ?? ".";
	const rel = toRel(repoRoot, sf.getFilePath());
	const text = sf.getFullText();
	const importMap = importNameModules(sf, repoRoot, run.arch.aliases ?? {}, run.repoFiles);
	const candidates = collectCandidates(sf, importMap, rel, repoRoot, { usage: false });
	attachFrameworkFacts(candidates, { rel, sf, text, repoRoot, importMap });
	// These candidates outlive the file's syntax (the index is read long after the
	// template was), and nothing resolves a rule against them: record mode keeps
	// the template's position and registers no capability.
	attachToCandidates(candidates, { sf, record: true });
	const fileFacts = collectFileFacts(sf, {
		rel,
		repoFiles: run.repoFiles,
		aliases: run.arch.aliases ?? {},
		repoRoot,
		candidates: [],
	});

	const classified = classifyEntities(candidates, run.arch.entities, run.arch, fileFacts);

	return { rel, candidates: classified.candidates, present: classified.present };
};

// The project index, built once per run. The cache is keyed by the scanned file list
// itself, so its entry dies with the run that produced it — an index that
// outlived its run would hold the run's syntax alive (the candidates carry the
// literals they were read from).
const PROJECT_INDEX = new WeakMap<readonly string[], ProjectEntityIndex>();

const projectEntityIndex = (arch: Arch, repoFiles: string[]): ProjectEntityIndex => {
	const files = scannedFiles();
	const known = PROJECT_INDEX.get(files);
	if (known) return known;
	// A run that read its facts back from the index has the same index already:
	// the per-file answers were classified when the records were written, so the
	// pass over every file's syntax must not happen a second time.
	const adopted = adoptedEntityIndex() ?? sourcedRegistry();
	if (adopted) {
		PROJECT_INDEX.set(files, adopted);

		return adopted;
	}

	const index = emptyIndex();
	const project = wholeRepoProject();
	for (const abs of files) {
		const sf = project.getSourceFile(abs);
		if (!sf) continue;
		const { rel, candidates: classified, present } = classifyFile(sf, { arch, repoFiles });
		for (const candidate of classified) {
			if (!candidate.entity) continue;
			pushGroup(index.bySlug, candidate.entity, candidate);
		}
		index.entitiesByFile.set(rel, new Set(present));
		collectObjects(sf, classified, index.objectsBySlug);
		// This file is measured: the index keeps only plain facts, so the syntax it
		// needed is given back instead of being held until the run ends.
		releaseFile(sf);
	}
	PROJECT_INDEX.set(files, index);

	return index;
};

// The `entity` scope object: entity slug → the project-wide pieces carrying it.
// A plain record so the filter engine can navigate it (`entity.<slug>`).
const entityScope = (index: ProjectEntityIndex): Record<string, Candidate[]> => Object.fromEntries(index.bySlug);

// The node behind an indexed place, materialised once: a lookup walks the file's
// tree, so asking per rule (the same literal is offered to every rule and every
// file) would pay that walk again and again.
const OBJECT_NODES = new WeakMap<EntityObject, ObjectLiteral>();

// Where those nodes come from. A run that already opened the whole repo (the scan,
// the CLI) keeps reading it — the answer is the one the run has always given. A
// rule on ONE file has that project open for nothing else, and building it (1812
// files) is the seconds the first check after an edit used to take; the literals it
// may be asked for live in a handful of files, so those are loaded one by one into
// a project of their own, read from disk exactly as the whole-repo project read
// them. Nothing else is ever added to it: no file being judged, no buffer.
const OBJECT_PROJECTS = new Map<string, Project>();

const objectProject = (arch: Arch): Project => {
	const repoRoot = arch.repoRoot ?? ".";
	const known = OBJECT_PROJECTS.get(repoRoot);
	if (known !== undefined) return known;
	const project = createTsProject({ repoRoot, aliases: arch.aliases });
	OBJECT_PROJECTS.set(repoRoot, project);

	return project;
};

const objectFile = (project: Project, abs: string): SourceFile | null => {
	const known = project.getSourceFile(abs);
	if (known !== undefined) return known;
	try {
		return loadSourceFile(project, abs, fs.readFileSync(abs, "utf8"));
	} catch {
		// A literal whose file cannot be read is not offered, exactly as it is not
		// offered by a project that could not read it either.
		return null;
	}
};

const materialise = (object: EntityObject, arch: Arch): ObjectLiteral | null => {
	const known = OBJECT_NODES.get(object);
	if (known) return known;
	const project = openWholeRepoProject() ?? objectProject(arch);
	const node = objectFile(project, object.path)?.getDescendantAtPos(object.start);
	if (!node || !Node.isObjectLiteralExpression(node)) return null;
	const literal: ObjectLiteral = { name: object.name, node };
	OBJECT_NODES.set(object, literal);

	return literal;
};

// The object literals a set of entity slugs offers, de-duplicated by literal.
// The index keeps places, so each node is materialised from a project that still
// holds the file the place points into — the whole-repo one when the run has it,
// a project of the asked files otherwise.
const objectsFor = (index: ProjectEntityIndex, slugs: readonly string[], arch: Arch): ObjectLiteral[] => {
	const seen = new Set<EntityObject>();
	const out: ObjectLiteral[] = [];
	for (const slug of slugs) {
		for (const object of index.objectsBySlug.get(slug) ?? []) {
			if (seen.has(object)) continue;
			seen.add(object);
			const literal = materialise(object, arch);
			if (literal) out.push(literal);
		}
	}

	return out;
};

// The per-file entity sets of a run whose index is ALREADY built, or null before
// that: a question about a folder asks here first and parses the folder itself
// only when the index does not exist yet (a config that never needs the index
// must not be made to pay for it).
const projectEntitiesByFile = (): Map<string, Set<string>> | null =>
	PROJECT_INDEX.get(scannedFiles())?.entitiesByFile ?? null;

export { projectEntityIndex, projectEntitiesByFile, entityScope, objectsFor, fileObjects };
export type { ProjectEntityIndex, EntityObject };
