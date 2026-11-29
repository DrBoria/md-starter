"use strict";

// WHO OWNS A NAME — the entity of the DECLARATION an edge names.
//
// A permission is a question about the thing that is USED: an atom that imports
// `Card` imports a MOLECULE, not "every entity that happens to have a home in
// that folder". Asking the folder answers `[molecule, barrel, pureFunction,
// constant, sharedTypes, handler, state, testCode]`, and one open neighbour
// there (`constant`, whose action is `{node: root}`) grants the import to every
// file in the repo — the wall stops existing. So the edge is judged by the
// entity of the DECLARATION the name points at, and the folder answers only when
// the name cannot be followed at all (`import "x"`, `import * as ns`, a name that
// lives in a package this run does not scan).
//
// A LOCAL name is not the name the target module knows: `import { a as b }` asks
// the module for `a`, `import X from "m"` asks for `default`, and a barrel may
// publish a name under another spelling (`export { default as codeEditor }`). The
// chain walk answers with the file AND the name that file declares, so the two
// halves always agree.
//
// The declaration file is asked once per (file, name) and cached for the run —
// the walk is the same one the pipeline and the editor index use, so a name
// answers here exactly as it answers there.

import fs from "node:fs";
import path from "node:path";
import { walkFile } from "@md-code/follow-architecture/code-entities/walk";
import { scannedFiles, wholeRepoProject } from "@md-code/follow-architecture/scan-run";
import { toRel } from "@md-code/follow-architecture/utils/imports";
import { declaringName, type ChainCtx } from "@md-code/follow-architecture/entities/ast/export-chain";
import { loadSourceFile } from "@md-code/follow-architecture/entities/ast/project";
import { isObj } from "@md-code/follow-architecture/entities/queries";
import type { FieldValue } from "@md-code/follow-architecture/utils/field";
import type { Arch } from "@md-code/follow-architecture/entities/architecture";
import type { Candidate, FileFacts } from "@md-code/follow-architecture/entities/facts";

// One file's classified pieces and its own facts — what a name question needs.
type FileAnswer = { candidates: Candidate[]; fileFacts: FileFacts };

// The cache is keyed by the run's file list: its identity is the run's identity,
// so the answers (which hold syntax) die with the run that asked.
const ANSWERS = new WeakMap<readonly string[], Map<string, FileAnswer | null>>();

const answersOf = (repoFiles: readonly string[]): Map<string, FileAnswer | null> => {
	const known = ANSWERS.get(repoFiles);
	if (known) return known;
	const fresh = new Map<string, FileAnswer | null>();
	ANSWERS.set(repoFiles, fresh);

	return fresh;
};

const answerOf = (arch: Arch, repoFiles: readonly string[], file: string): FileAnswer | null => {
	const answers = answersOf(repoFiles);
	const known = answers.get(file);
	if (known !== undefined) return known;
	const repoRoot = arch.repoRoot ?? ".";
	// The project keys its files by ABSOLUTE path: `repoRoot` may be `.` (the
	// config's own spelling) or a real directory, and both have to answer.
	const abs = path.resolve(repoRoot, file);
	const sf = sourceAt(abs);
	if (!sf) {
		answers.set(file, null);

		return null;
	}
	// `usage: false` — this question is about the names a file declares, never
	// about who references them; `record: true` keeps no resolution closure: these
	// candidates outlive the file's syntax and nothing resolves a rule against them.
	const walked = walkFile({
		rel: toRel(repoRoot, sf.getFilePath()),
		arch,
		repoRoot,
		repoFiles: [...repoFiles],
		aliases: arch.aliases ?? {},
		sf,
		usage: false,
		record: true,
	});
	const answer: FileAnswer = { candidates: walked.classified.candidates, fileFacts: walked.fileFacts };
	answers.set(file, answer);

	return answer;
};

// The file at `abs`, from the run's project or read on demand: the pipeline
// releases a file's syntax as it goes, and a name question may arrive after it.
const sourceAt = (abs: string) => {
	const project = wholeRepoProject();
	const known = project.getSourceFile(abs);
	if (known) return known;
	try {
		return loadSourceFile(project, abs, fs.readFileSync(abs, "utf8"));
	} catch {
		return null;
	}
};

// A field of an edge's fact, when it is a non-empty string.
const textOf = (fact: Record<string, FieldValue> | null, key: string): string | null => {
	const value = fact?.[key];
	if (typeof value !== "string" || !value) return null;

	return value;
};

// The fact of an edge, as a record (an edge without a fact names nothing here).
const factOf = (edge: EdgeLike): Record<string, FieldValue> | null => (isObj(edge.fact) ? edge.fact : null);

// Every relation names its subject by a different field of its fact.
const NAME_FIELDS: Record<string, string> = { call: "action", read: "what", mutate: "target", assign: "target" };

// The earliest entity claim wins: the config's entity order IS the priority.
const bestClaim = (arch: Arch, claims: Candidate[]): Candidate | null => {
	const order = Object.keys(arch.entities ?? {});
	let best: Candidate | null = null;
	for (const claim of claims) {
		if (!best || order.indexOf(claim.entity ?? "") < order.indexOf(best.entity ?? "")) best = claim;
	}

	return best;
};

// A name and the module that was ASKED for it: `module` is the file the import
// resolved to, `name` is the name in that module's own vocabulary.
type Origin = { module: string; name: string };

// The module an imported local name came from, and the name that module knows it
// by. A name the file does not import is its own: the module it was used in.
const importedOrigin = (facts: FileFacts | undefined, local: string): Origin | null => {
	for (const imp of facts?.imports ?? []) {
		if (!imp.resolved) continue;
		const at = (imp.named ?? []).indexOf(local);
		if (at >= 0) return { module: imp.resolved, name: imp.imported?.[at] ?? local };
		if (imp.defaultName === local) return { module: imp.resolved, name: "default" };
	}

	return null;
};

// The first name an edge of a NAMED relation carries (`import { a, b }`).
const firstNamed = (fact: Record<string, FieldValue> | null): string | null => {
	const names = fact?.names;

	return Array.isArray(names) ? (names.find((n): n is string => typeof n === "string") ?? null) : null;
};

// The relations that name their subject in a list, not in a chain.
const NAMED: ReadonlySet<string> = new Set(["import", "typeImport", "export"]);

// The local name the edge carries (never the chain's spelling — this is the name
// as the SOURCE file wrote it).
const localNameOf = (edge: EdgeLike, fact: Record<string, FieldValue> | null, kind: string): string | null => {
	if (NAMED.has(kind)) return firstNamed(fact) ?? edge.piece ?? null;
	const raw = textOf(fact, NAME_FIELDS[kind] ?? "");
	// A read names a CHAIN (`theme.variables.font`): the owner is the first step.
	if (!raw) return null;

	return raw.split(/[.\[(]/)[0] ?? null;
};

// Where the edge's name is ASKED for: the import's module when the local name was
// imported (the spelling there is the target's), the edge's own path otherwise.
const originOf = (edge: EdgeLike, facts: FileFacts | undefined): Origin | null => {
	const fact = factOf(edge);
	const kind = textOf(fact, "kind");
	if (!kind || !edge.path) return null;
	const local = localNameOf(edge, fact, kind);
	if (!local) return null;
	// `NON_SEMANTIC_TAGS.has(x)` names a METHOD, not a declaration: what the target
	// module knows is the value the method belongs to. Only an IMPORTED origin has
	// an owner there — a method on a local value names nothing in the target.
	if (kind === "call" && fact?.bare === false) {
		const holder = textOf(fact, "origin");
		const owned = holder ? importedOrigin(facts, holder) : null;
		if (owned) return owned;
	}

	return importedOrigin(facts, local) ?? { module: edge.path, name: local };
};

// The local name a file publishes as its default (`export default Nub`).
const defaultNameOf = (answer: FileAnswer): string | null => {
	const exp = answer.fileFacts.exports.find((e) => e.form === "default" || e.form === "equals");

	return exp?.name ?? null;
};

// The entity a file claims under `name`. `export default x` ends the chain at the
// name `default`, so the name the export statement PUBLISHES is asked instead.
const claimedOf = (arch: Arch, answer: FileAnswer, name: string): string | null => {
	const wanted = name === "default" ? defaultNameOf(answer) : name;
	if (!wanted) return null;
	const claims = answer.candidates.filter((c) => c.name === wanted && Boolean(c.entity));

	return bestClaim(arch, claims)?.entity ?? null;
};

// The entity of the DECLARATION at the end of the chain, or `null` when the chain
// does not answer (the caller then lets the folder speak).
//
// One textual declaration can reach the classifier as two candidates (the variable
// and the arrow it holds), and each may claim a different entity: the file's
// location claims everything, the shape claims one piece. `bestClaim` takes the
// more specific answer, not the folder's.
const ownerAt = (arch: Arch, repoFiles: readonly string[], origin: Origin): string | null => {
	const ctx: ChainCtx = {
		rel: origin.module,
		repoRoot: arch.repoRoot ?? ".",
		repoFiles: [...repoFiles],
		aliases: arch.aliases ?? {},
		project: wholeRepoProject(),
	};
	const end = declaringName(ctx, origin.module, origin.name);
	if (!end) return null;
	const answer = answerOf(arch, repoFiles, end.file);
	if (!answer) return null;

	return claimedOf(arch, answer, end.name);
};

// What judging an edge asks about: the file it reached, the name it used.
type EdgeLike = { path: string | null; piece?: string | null; fact?: FieldValue };

// Is this file part of THIS run's scan? `--files` limits the scan, and a target
// outside it is not the run's to judge (the edge is already external).
const inScan = (arch: Arch, file: string): boolean => {
	const scanned = scannedFiles();
	if (!scanned.length) return false;

	return scanned.includes(`${arch.repoRoot ?? "."}/${file}`);
};

// A declared owner that says nothing about THIS relation is not an answer to
// this relation: a class in an `api` folder classifies as a `widget`, and the
// folder it lives in is what the architecture says about importing it. (An owner
// that DOES declare the action and refuses this source still refuses.)
const speaksAbout = (arch: Arch, owner: string, kind: string | null): boolean => {
	if (!arch.entities?.[owner]) return false;

	return !kind || Boolean(arch.entities[owner]?.actions?.[kind]);
};

// `style.LAYOUT_PROPS` names a member: when the head (`style`) is not a
// declaration the module knows, the member it took is the name that was used.
const laterStepOf = (
	edge: EdgeLike,
	origin: Origin,
	arch: Arch,
	repoFiles: readonly string[],
): string | null => {
	const fact = factOf(edge);
	const raw = textOf(fact, NAME_FIELDS[textOf(fact, "kind") ?? ""] ?? "") ?? "";
	const steps = raw.split(".");
	if (steps.length < 2) return null;
	const last = steps.at(-1) ?? null;
	if (!last || last === origin.name) return null;

	return ownerAt(arch, repoFiles, { module: origin.module, name: last.split(/[[(]/)[0] ?? last });
};

// The entity the edge's name belongs to, or `null` when the name cannot be
// followed — the caller then judges the edge by the entities of its path.
//
// An owner the config does not declare (a `widget`) is not an answer either: the
// config never speaks about it, so asking it would wall the edge by accident. An
// owner the config DOES declare is the answer even when it declares nothing for
// this relation — that is a refusal, not silence.
const ownerEntityOf = (
	arch: Arch,
	repoFiles: readonly string[],
	edge: EdgeLike,
	facts?: FileFacts,
): string | null => {
	const origin = originOf(edge, facts);
	if (!origin) return null;
	if (!inScan(arch, origin.module)) return null;
	const owner = ownerAt(arch, repoFiles, origin) ?? laterStepOf(edge, origin, arch, repoFiles);
	if (!owner || !arch.entities?.[owner]) return null;
	return speaksAbout(arch, owner, textOf(factOf(edge), "kind")) ? owner : null;
};

export { ownerEntityOf, ownerAt, originOf };
