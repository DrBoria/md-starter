"use strict";

// Follows a NAME through a barrel to the file that DECLARES it.
//
// `import { codeEditor } from "@md-code/styles"` resolves to `packages/styles/index.ts`
// — the barrel, which only passes the name on. The law is about the code that
// declares a theme, so the relation has to be judged where the name is BORN:
// `export { default as codeEditor } from "./editor"` → `themes/index` →
// `themes/editor.ts`. One step per re-export, `DEFAULT_BARREL_DEPTH` steps at most, and a
// name already visited is a cycle: both stop the walk and leave the relation at
// the module file, exactly as before this walk existed.
//
// The walk reads a module's export facts, not its syntax tree, so a barrel that
// the pipeline has already released is re-read on demand and kept only as facts.

import fs from "node:fs";
import path from "node:path";
import { Node, type Project, type SourceFile, type Statement } from "ts-morph";
import { exportsOf } from "./file-exports";
import { importNameModules } from "./resolve";
import { loadSourceFile, type AliasMap } from "./project";
import type { ExportFact } from "@md-code/follow-architecture/entities/facts";

// The default depth of a barrel chain: a name that travels through more re-exports
// than this is not followed. Eight re-exports is deeper than any barrel in the repo;
// a tenth is a mistake, not a chain. The rule option `barrelDepth` and the CLI's
// `--barrel-depth` move it; the architecture never states it.
const DEFAULT_BARREL_DEPTH = 8;

// What resolving a name needs: the file's own collect options (its place in the
// repo plus the run's project, which answers "what does this other file export").
type ChainCtx = {
	rel: string;
	repoRoot: string;
	repoFiles?: string[];
	aliases?: AliasMap;
	// The rule option `barrelDepth` / the CLI's `--barrel-depth`; the default otherwise.
	barrelDepth?: number;
	project?: Project;
};

// What a module says about one name.
type Where =
	| { kind: "here" }
	| { kind: "module"; file: string }
	| { kind: "re-export"; file: string; name: string }
	| { kind: "star"; file: string }
	| { kind: "none" };

// One module's exports, read once per run: `text` guards a file the editor
// overwrote (a linted buffer), which is the only way it changes mid-run.
type ModuleFacts = { text: string; exports: ExportFact[]; local: Set<string> };

const CACHE = new WeakMap<object, Map<string, ModuleFacts>>();

const cacheOf = (project: Project): Map<string, ModuleFacts> => {
	const cached = CACHE.get(project) ?? new Map<string, ModuleFacts>();
	CACHE.set(project, cached);

	return cached;
};

// The names this module DECLARES and exports itself: `export const a`, `export
// function f`, `export interface I` … — a declaration is not an export FACT
// (`exportsOf` reads export statements), yet it is where a chain ends.
type Declared = { isDefault: boolean; names: string[] };

// What a declaration statement publishes, when it is exported at all: `export
// const a` names every binding, `export function f` one, and `export default f`
// publishes `default` — the name a chain looks for.
const declaredOf = (st: Statement): Declared | null => {
	if (Node.isVariableStatement(st)) {
		return st.isExported()
			? { isDefault: st.isDefaultExport(), names: st.getDeclarations().map((d) => d.getName()) }
			: null;
	}
	if (
		Node.isFunctionDeclaration(st) ||
		Node.isClassDeclaration(st) ||
		Node.isInterfaceDeclaration(st) ||
		Node.isTypeAliasDeclaration(st) ||
		Node.isEnumDeclaration(st)
	) {
		if (!st.isExported()) return null;
		const name = st.getName();

		return { isDefault: st.isDefaultExport(), names: name ? [name] : [] };
	}

	return null;
};

const localExported = (sf: SourceFile): Set<string> => {
	const exported = new Set<string>();
	for (const st of sf.getStatements()) {
		const declared = declaredOf(st);
		if (!declared) continue;
		if (declared.isDefault) exported.add("default");
		else for (const name of declared.names) exported.add(name);
	}

	return exported;
};

// The parsed file, loaded only when the walk actually needs it.
const sourceAt = (ctx: ChainCtx, rel: string): SourceFile | null => {
	const project = ctx.project;
	if (!project) return null;
	const abs = path.resolve(ctx.repoRoot, rel);
	const known = project.getSourceFile(abs);
	if (known) return known;
	try {
		return loadSourceFile(project, abs, fs.readFileSync(abs, "utf8"));
	} catch {
		return null;
	}
};

const factsOf = (ctx: ChainCtx, rel: string): ModuleFacts | null => {
	const project = ctx.project;
	if (!project) return null;
	const sf = sourceAt(ctx, rel);
	if (!sf) return null;
	const cache = cacheOf(project);
	const text = sf.getFullText();
	const cached = cache.get(rel);
	if (cached && cached.text === text) return cached;
	const importMap = importNameModules(sf, ctx.repoRoot, ctx.aliases, ctx.repoFiles);
	const facts = { text, exports: exportsOf(sf, importMap, { ...ctx, rel }), local: localExported(sf) };
	cache.set(rel, facts);

	return facts;
};

// What this module says about `name`, in the order TypeScript reads it: an
// explicit export first (named, then `default`), then the module's own
// declarations, then the star re-exports — a name is "found in the star" only
// when nothing above it names it.
const whereOf = (facts: ModuleFacts, name: string): Where => {
	const namespace = facts.exports.find((exp) => exp.form === "namespace" && (exp.named ?? []).includes(name));
	if (namespace) return { kind: "module", file: namespace.from ?? "" };
	const named = facts.exports.find((exp) => exp.form === "named" && (exp.named ?? []).includes(name));
	if (named) {
		if (!named.from) return { kind: "here" };
		const at = (named.named ?? []).indexOf(name);
		// The name AFTER `as` is the caller's; the one BEFORE it is what the
		// declaring module knows (`export { default as codeEditor }`).
		return { kind: "re-export", file: named.from, name: named.original?.[at] ?? name };
	}
	if (name === "default") {
		const def = facts.exports.find((exp) => exp.form === "default" || exp.form === "equals");
		if (def) return def.from ? { kind: "re-export", file: def.from, name: "default" } : { kind: "here" };
	}
	if (facts.local.has(name)) return { kind: "here" };
	const star = facts.exports.find((exp) => exp.form === "star" && exp.from);
	if (star?.from) return { kind: "star", file: star.from };

	return { kind: "none" };
};

const inside = (ctx: ChainCtx, file: string | null | undefined): file is string =>
	Boolean(file) && !path.isAbsolute(file ?? "") && (ctx.repoFiles ?? []).includes(file ?? "");

// One name, one walk. `null` means "the chain does not answer" — the caller
// keeps the module file, which is what every relation did before.
// What one step of the walk carries: where it is, what it looks for, what it has
// already seen and how many barrels it has crossed.
type Step = { rel: string; name: string; seen: Set<string>; steps: number };

const walk = (ctx: ChainCtx, step: Step): string | null => {
	const { rel, name, seen, steps } = step;
	if (steps > (ctx.barrelDepth ?? DEFAULT_BARREL_DEPTH)) return null;
	const key = `${rel}#${name}`;
	if (seen.has(key)) return null;
	seen.add(key);
	const facts = factsOf(ctx, rel);
	if (!facts) return null;
	const where = whereOf(facts, name);
	if (where.kind === "here") return rel;
	if (where.kind === "module") return inside(ctx, where.file) ? where.file : null;
	if (where.kind === "re-export" || where.kind === "star") {
		if (!inside(ctx, where.file)) return null;

		return walk(ctx, { rel: where.file, name: where.kind === "star" ? name : where.name, seen, steps: steps + 1 });
	}

	return null;
};

// The declaring file of each name, in the names' own order (`null` = unknown).
const declaringFiles = (ctx: ChainCtx, module: string, names: readonly string[]): (string | null)[] =>
	names.map((name) => {
		try {
			return walk(ctx, { rel: module, name, seen: new Set<string>(), steps: 0 });
		} catch {
			return null;
		}
	});

// The declaring file of an exported name a module re-exports (`export { a } from
// "./barrel"`): the same walk, started at the module the statement names.
const declaringExportFiles = (ctx: ChainCtx, from: string, names: readonly string[]): (string | null)[] =>
	declaringFiles(ctx, from, names);

export { declaringFiles, declaringExportFiles, DEFAULT_BARREL_DEPTH };
export type { ChainCtx };
