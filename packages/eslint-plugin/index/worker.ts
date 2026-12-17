"use strict";

// THE ONE PASS OVER THE WHOLE PROJECT — the Worker every rule registers its
// normalizer with. It turns a file's imports into edges with `fs/imports`,
// holds the result in the generic graph as an Identity Map
// (`utils/index/cache`), stores that graph through the generic Repository in
// SQLite (`utils/index/persist`), groups the files with `islandsOf`, and hands
// every stale file to the rule's normalizer in batches. What the normalizer
// answers — the rule's NORMALIZED DATA — is written to the rule's own table in
// ONE transaction per batch and then RELEASED (§5.4): the peak is one batch's
// forms, never every batch's, and nothing holds a run's texts.
//
// This is the ONLY place of the package that decides WHERE that SQLite file
// lives, and the only place that asks ESLint which files a run covers.
//
// A file changed on disk makes its whole island stale: the pass re-reads those
// files only and leaves the rest of the stored graph untouched. The index holds
// what depends on the file alone — its stat, its imports, its normalized data —
// and no mark of the settings: changed settings never rebuild it and never read
// a file, they only run the rule's workflow again over the stored data.

import { existsSync, rmSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import * as path from "node:path";
import type { DatabaseSync } from "node:sqlite";

import { Project } from "ts-morph";
import type { SourceFile, TypeChecker } from "ts-morph";

import { aliasPathOf } from "@md-code/eslint-plugin/config/aliases";
import type { BaseRuleConfig, EntityMeta, ProductRulePlugin } from "@md-code/eslint-plugin/rule/types";
import { createProgress, failureText, logError, measure } from "@md-code/eslint-plugin/report/cli";
import type { Progress } from "@md-code/eslint-plugin/report/cli";
import { canonicalRoot, ensureDir, readSource, relativePathOf } from "@md-code/utils/fs";
import type { ImportAlias } from "@md-code/utils/fs/aliases";
import { compilerOptionsOf, resolveImports, scanImports } from "@md-code/utils/fs/imports";
import type { ImportKind, ImportName, ImportOutcome, ImportStatement, ResolvedImport } from "@md-code/utils/fs/imports";
import { formHash } from "@md-code/utils/hash";
import { createGraph, islandsOf } from "@md-code/utils/graph";
import type { Graph, GraphNode, Islands } from "@md-code/utils/graph";
import { databaseExists, ensureStore, openSqlite, readStore, stmt, tx, writeStore } from "@md-code/utils/index";
import { graphCache } from "@md-code/utils/index/cache";
import type { GraphCache } from "@md-code/utils/index/cache";
import type { StoredEdge, StoredGraph, StoredNode } from "@md-code/utils/index";
import type * as TypeScript from "typescript";

/** The one place of the package that names the index file: the caller's root plus this. */
const INDEX_DATABASE = "node_modules/.cache/md-code/index.sqlite";

/** Where this package keeps the index of one lint root. */
export const databaseOf = (root: string): string => path.resolve(root, INDEX_DATABASE);

/** A stored file this build cannot read is a CACHE, not data: drop it (and its journal) and start cold. */
const forgetStore = (database: string): void => {
	for (const name of [database, `${database}-wal`, `${database}-shm`]) rmSync(name, { force: true });
};

// ── WHICH FILES A RUN COVERS ────────────────────────────────────────────────
//
// THE LIST IS ESLINT'S ANSWER, NOT OURS — asked here synchronously, in this
// process, with ESLint's own pieces and Node's own `globSync` (the glob is a
// sweep only; which file is IN goes nowhere near this package):
//
//   1. ESLint's own `find-up` dependency searches upward from the root for the
//      project's flat config — the same search ESLint's own config loader runs;
//   2. the config is loaded through Node's `require` (CJS) or `import()` (ESM,
//      awaited through the same microtask chain as ESLint's own), and merged
//      with ESLint's own `defaultConfig` into ESLint's own `@eslint/config-array`;
//   3. Node's `globSync` sweeps the root for files; for EVERY one of them
//      ESLint's `ConfigArray.getConfigStatus` answers whether the project
//      matched it, and the merged `rules` map says whether THIS rule is
//      switched on.
//
// No child process is started, nothing is linted, and this package keeps no
// list of folders or file names: a candidate the config ignores is dropped by
// the config, not by a list here.

/** `require` for the runtime, from `node:module`: the config loader reads the project's own module through it. */
const requireModule = createRequire(__filename);

/**
 * The directory of the `eslint` package, resolved from this module's own
 * location: every piece ESLint owns (its config schema, its default ignores,
 * its `@eslint/config-array`, its `find-up`) is found through it. The
 * resolution walks up from `dist/index/` — the same tree the rule lives in — so
 * the answer is the ESLint the project itself installed, whatever directory the
 * CLI runs in (a sheet copies into a temp directory and still finds it).
 */
const eslintDirOf = (): string => path.dirname(requireModule.resolve("eslint/package.json"));

/** One module ESLint's dependency tree carries, as `require` answers it. */
const fromEslint = (name: string): unknown => requireModule(path.join(eslintDirOf(), "..", name));

/** One flat config as the array holds it: a record of the project's own config objects. */
type FlatConfig = Record<string, unknown>;

/** The config objects a loaded config file is: an array, a function's answer, or one object. */
const configsOf = (loaded: unknown): readonly FlatConfig[] => {
	if (Array.isArray(loaded)) return loaded.filter((item): item is FlatConfig => typeof item === "object" && item !== null && !Array.isArray(item));
	if (typeof loaded === "function") {
		const answered = loaded({});
		if (Array.isArray(answered)) return answered.filter((item): item is FlatConfig => typeof item === "object" && item !== null && !Array.isArray(item));

		return [];
	}
	if (typeof loaded === "object" && loaded !== null) return [loaded as FlatConfig];

	return [];
};

/** Is a rule switched on in a config's `rules` map? */
const ruleIsOn = (config: FlatConfig | undefined, ruleId: string): boolean => {
	const rules = config?.rules;
	if (rules === undefined || rules === null || typeof rules !== "object" || Array.isArray(rules)) return false;
	const entry = (rules as Record<string, unknown>)[ruleId];
	const severity = Array.isArray(entry) ? entry[0] : entry;

	return severity !== undefined && severity !== null && severity !== 0 && severity !== "off" && severity !== "0";
};

/** The ESLint piece this package asks: answers per file, synchronously, in this process. */
type ConfigArrayLike = {
	normalizeSync(context: Record<string, unknown>): unknown;
	getConfigStatus(file: string): string;
	getConfig(file: string): FlatConfig | undefined;
};

/** ESLint's own pieces a merged array is built with: its validation schema and its default ignores. */
const eslintPiecesOf = (): { flatConfigSchema: Record<string, unknown>; defaultConfig: readonly FlatConfig[]; ConfigArray: new (configs: unknown, options: Record<string, unknown>) => unknown } => {
	const dir = eslintDirOf();
	const { flatConfigSchema } = requireModule(path.join(dir, "lib/config/flat-config-schema.js")) as { flatConfigSchema: Record<string, unknown> };
	const { defaultConfig } = requireModule(path.join(dir, "lib/config/default-config.js")) as { defaultConfig: readonly FlatConfig[] };
	const { ConfigArray } = fromEslint("@eslint/config-array") as { ConfigArray: new (configs: unknown, options: Record<string, unknown>) => unknown };

	return { flatConfigSchema, defaultConfig, ConfigArray };
};

/**
 * The upward search for the project's flat config, run by ESLint's own `find-up`
 * dependency (`find-up.sync`, the shape ESLint's own loader calls) over ESLint's
 * own search — no list of config names is kept in this package. Falls back to
 * walking up from `root` when `find-up` returns nothing (temp folders, sheets).
 */
const configFileOf = (root: string): string | null => {
	const { sync } = fromEslint("find-up") as { sync(names: readonly string[], options: { cwd: string }): string | null };
	const search = fromEslint("@eslint/config-array") as { FLAT_CONFIG_FILENAMES?: readonly string[] } & Record<string, unknown>;
	const names = (search.FLAT_CONFIG_FILENAMES ?? ({} as Record<string, unknown>)) as readonly string[];
	if (names.length > 0) {
		const found = sync(names, { cwd: root });
		if (found !== null) return found;
	}

	// Fallback: walk up from `root` looking for any flat config file ESLint knows.
	const candidates = names.length > 0 ? names : ["eslint.config.js", "eslint.config.mjs", "eslint.config.cjs"];
	let dir = root;
	for (;;) {
		for (const name of candidates) {
			const candidate = path.join(dir, name);
			if (existsSync(candidate)) return candidate;
		}
		const parent = path.dirname(dir);
		if (parent === dir) break; // hit filesystem root
		dir = parent;
	}

	return null;
};

/** The answer ESLint gives for one (root, ruleId), asked once and shared by every later call. */
const asked = new Map<string, readonly string[]>();

/** Every file of one folder, as Node's own glob sweeps them: a mechanism only, no list of kinds. */
const globSync = (pattern: string, cwd: string): string[] => {
	const { globSync: glob } = requireModule("node:fs") as { globSync(pattern: string, options: { cwd: string }): Iterable<string> };

	return [...glob(pattern, { cwd })];
};

/** The ESLint array for one root: its flat config, merged with ESLint's own defaults, normalized once. */
const arrayFor = (root: string): ConfigArrayLike => {
	const configFile = configFileOf(root);
	if (configFile === null) throw new Error(`eslint answered no file list: no flat config found for ${root}`);
	const loaded = requireModule(configFile);
	const { flatConfigSchema, defaultConfig, ConfigArray } = eslintPiecesOf();
	const array = new ConfigArray([...defaultConfig, ...configsOf(loaded)], { basePath: root, schema: flatConfigSchema }) as ConfigArrayLike;
	array.normalizeSync({});

	return array;
};

/** Does ESLint govern `candidate` under `array`, with `ruleId` switched on for it? A `null` rule asks governance alone — a canon folder is parsed, never reported. */
const governs = (array: ConfigArrayLike, candidate: string, ruleId: string | null): boolean =>
	array.getConfigStatus(candidate) === "matched" && (ruleId === null || ruleIsOn(array.getConfig(candidate), ruleId));

/** The files ESLint governs inside `folder`, as ESLint answers it: a file ESLint does not govern is not on the list. */
const filesOf = (root: string, folder: string, ruleId: string | null): readonly string[] => {
	const array = arrayFor(root);
	const base = path.resolve(folder);
	const kept: string[] = [];
	for (const entry of globSync("**/*", base)) {
		if (!entry.length) continue;
		const candidate = path.resolve(base, entry);
		const stat = statSync(candidate, { throwIfNoEntry: false });
		if (stat === undefined || !stat.isFile()) continue;
		if (governs(array, candidate, ruleId)) kept.push(candidate);
	}

	return kept.sort((left, right) => left.localeCompare(right));
};

/** One file under the root as ESLint's answer holds it: matched, this rule switched on. */
const askedEslint = (root: string, ruleId: string): readonly string[] => filesOf(root, root, ruleId);

/**
 * The files ESLint lints for `ruleId` under `root`, as ESLint spells them: the
 * project's `files` / `ignores` decide the list, and a file the rule is
 * switched off for is not on it. One ESLint answer per (root, ruleId) per
 * process: every rule and every later run shares the same answer. The question
 * is asked through Node, in this process, with ESLint's own pieces — no child
 * process, no re-lint of the project.
 */
export const lintedFiles = (request: { readonly root: string; readonly ruleId: string }): readonly string[] => {
	const root = canonicalRoot(request.root);
	const key = `${root}\u0000${request.ruleId}`;
	const known = asked.get(key);
	if (known !== undefined) return known;
	const files = measure("index.eslint", () => askedEslint(root, request.ruleId));
	asked.set(key, files);

	return files;
};

/**
 * The files of `folder` a rule names in its settings, which may sit outside the
 * lint root. A folder inside the root is answered by the root's own flat config
 * (its `files` and `ignores`, with the rule switched on). A folder OUTSIDE the
 * root is its own lint root — ESLint reports such a file as `external` under the
 * root's config and applies no config to it — so the folder's own config decides
 * which files it holds; the rule need not be on there, because canon is only
 * parsed. One ESLint answer per (root, folder, ruleId) per process.
 */
export const canonFiles = (request: { readonly root: string; readonly folder: string; readonly ruleId: string }): readonly string[] => {
	const root = canonicalRoot(request.root);
	const folder = path.resolve(root, request.folder);
	const key = `${root}\u0000${folder}\u0000${request.ruleId}`;
	const known = asked.get(key);
	if (known !== undefined) return known;
	const relative = relativePathOf(root, folder);
	const outside = relative === ".." || relative.startsWith("../");
	const files = measure("index.eslint", () => (outside ? filesOf(folder, folder, null) : filesOf(root, folder, request.ruleId)));
	asked.set(key, files);

	return files;
};

// ── THE SCOPE ───────────────────────────────────────────────────────────────

/** One file of the scope: a root-relative path and the stat that decides freshness. */
export type ScopeFile = {
	readonly path: string;
	readonly abs: string;
	readonly size: number;
	readonly mtimeMs: number;
	/** `true` for the files the rule named besides the linted ones — the canonical side. */
	readonly canon: boolean;
};

/** What one pass is asked to cover. */
export type Scope = {
	readonly root: string;
	readonly files: readonly ScopeFile[];
	readonly aliases: readonly ImportAlias[];
	readonly tsconfig: string | readonly string[] | null;
};

/** What {@link scopeOf} is asked: the lint root, the files ESLint answered, which of them are canonical, and how imports resolve. */
export type ScopeRequest = {
	readonly root: string;
	readonly files: readonly string[];
	/** The canonical files the rule named besides the linted ones. */
	readonly canon?: readonly string[];
	readonly aliases?: readonly ImportAlias[];
	readonly tsconfig?: string | readonly string[] | null;
};

/** The lint root's stat for one file; a missing file or a folder is no scope entry. */
const statOf = (file: string): { size: number; mtimeMs: number } | null => {
	try {
		const stat = statSync(file);

		return stat.isFile() ? { size: stat.size, mtimeMs: stat.mtimeMs } : null;
	} catch {
		return null;
	}
};

/**
 * The files one run covers, as the pass holds them: an alias-prefixed path is
 * read through the project's aliases, a missing path is skipped, and the result
 * is root-relative, deduplicated and sorted.
 */
export const scopeOf = (request: ScopeRequest): Scope =>
	measure("index.scope", () => {
		const root = canonicalRoot(request.root);
		const aliases = request.aliases ?? [];
		const canonical = new Set((request.canon ?? []).map((entry) => (path.isAbsolute(entry) ? path.resolve(entry) : path.resolve(root, entry))));
		const files: ScopeFile[] = [];
		const seen = new Set<string>();
		for (const entry of request.files) {
			const resolved = path.isAbsolute(entry) ? path.resolve(entry) : path.resolve(root, aliasPathOf(entry, aliases, root));
			if (seen.has(resolved)) continue;
			seen.add(resolved);
			const stat = statOf(resolved);
			if (stat === null) continue;
			files.push({ path: relativePathOf(root, resolved), abs: resolved, size: stat.size, mtimeMs: Math.round(stat.mtimeMs), canon: canonical.has(resolved) });
		}
		files.sort((left, right) => left.path.localeCompare(right.path));

		return { root, files, aliases, tsconfig: request.tsconfig ?? null };
	});

// ── ONE FILE ────────────────────────────────────────────────────────────────

/** One import as the index stores it: the specifier, its kind, and the file it led to. */
export type IndexedImport = {
	readonly specifier: string;
	readonly kind: ImportKind;
	/** The absolute file TypeScript resolved, `null` when it resolved none. */
	readonly file: string | null;
	readonly outcome: ImportOutcome;
	/** The graph id of a project file; `null` for an external or unresolved import. */
	readonly target: string | null;
};

/** One file as the pass hands it to a rule's workflow: the stat, its imports, and whether it is a canonical file the rule itself named. The text is NOT carried: §5.4 keeps no file's text for the run — a reader that draws the source asks the disk for it. */
export type IndexedFile = ScopeFile & {
	readonly imports: readonly IndexedImport[];
	/** `true` for the files the rule named besides the linted ones — the canonical side. */
	readonly canon: boolean;
};
/** One statement a file makes about ITS OWN re-export: the specifier it names, and the names it carries. */
export type NamedStatement = { readonly specifier: string; readonly names: readonly ImportName[] };

/** ONE specifier as it lands: where it goes, and — on a project file — the graph key it landed on. */
export type LandedImport = {
	readonly outcome: ImportOutcome;
	/** The graph id (root-relative path) of a project file; `null` when it landed on no file. */
	readonly target: string | null;
};

/**
 * The shared import graph, ASKED WHERE A SPECIFIER LANDS: the one question a
 * product's usage identity asks — "where does this module specifier go" — answered
 * from the graph this pass holds open. A specifier is asked per file (the file's
 * own key), a barrel or a re-export walk is asked per graph id. The statement
 * shape of a target is this run's answer over its text when this run read it,
 * else a fresh scan of the text on disk.
 */
export type LandingGraph = {
	/** Where `specifier` from `fileKey` lands, under this run's tsconfigs and aliases. */
	edgeOf(fileKey: string, specifier: string): LandedImport | null;
	/** The statements `fileKey` says about its own re-exports: this run's scan over its text, else the disk's. */
	statementsOf(fileKey: string): readonly NamedStatement[];
};
/**
 * One file as the rule's workflow sees it: the indexed file, with nothing extra
 * attached. §5.4 releases every batch's rows to the rule's SQLite table per
 * file and holds no text for the run — the FORMS are read back through
 * `readEntities`, and a reader that draws the source asks the disk for it.
 */
export type NormalizedFile = IndexedFile;

/** The graph node the pass uses: a file, plus the props the pass stores for it. */
export type IndexNode = GraphNode & { readonly props: Readonly<Record<string, unknown>> };

/** A rule as the pass calls it: its id (`<id>_normalized`), the pure §5.4 normalizers of §1.3 field 2, the batch size of `memory.batchSize`, and the width of a form's fingerprint. */
export type RuleSpec = {
	readonly id: string;
	/** The product's §5.4 pure passes: one entry per normalizer the product declared. */
	readonly normalizers: ReadonlyArray<ProductRulePlugin<BaseRuleConfig>["normalizers"][number]>;
	/** Files one ts-morph `Project` holds before the batch is rebuilt (§2.1, `memory.batchSize`). */
	readonly batchSize: number;
	/** How many hex characters a form's fingerprint carries (§5.4's `form_hash`): the base config's `index.hashChars`. */
	readonly hashChars: number;
};

/** One entity row as the per-rule table stores it: the §5.3 `entities` columns, the normalizer that answered it, and the form. */
export type StoredEntity = EntityMeta & {
	readonly normalizer_id: number;
	readonly normalizer_version: number;
	readonly form_hash: string;
	readonly form: unknown;
};

/** One file's answer of one normalizer: the entities it declared, and their stored rows. */
type NormalizedBatch = {
	readonly path: string;
	readonly rows: readonly StoredEntity[];
};

/** A rule's normalized data in memory: only the graph's Identity Map — the entity rows live in the SQLite table and are read back only when asked. */
export type ScopeCache = {
	readonly graph: GraphCache<IndexNode>;
};

/** What one pass answers: the in-memory graph, its caches, its islands and every file with its normalized data. */
export type IndexedScope = {
	readonly root: string;
	readonly database: string;
	/** `true` when the graph came from the stored index instead of a fresh walk. */
	readonly loaded: boolean;
	/** The files this run walked (the changed islands, or every file of a first pass). */
	readonly rebuilt: readonly string[];
	readonly files: readonly NormalizedFile[];
	readonly graph: Graph<IndexNode>;
	readonly cache: ScopeCache;
	readonly islands: Islands<IndexNode>;
	/** Where a specifier lands, as the pass's own graph answers it. */
	readonly landing: LandingGraph;
};

/** What one pass is asked. */
export type IndexRequest = {
	readonly scope: Scope;
	/** The rule whose normalized data the pass carries; omitted by a caller that only wants the graph. */
	readonly rule?: RuleSpec;
	/** The progress line of a cold run; omitted when the caller wants none. */
	readonly progress?: { readonly tool: string; readonly enabled?: boolean };
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const KINDS: readonly ImportKind[] = ["import", "export", "type", "dynamic", "require"];
const OUTCOMES: readonly ImportOutcome[] = ["project", "external", "unresolved"];

const isImportKind = (value: unknown): value is ImportKind => typeof value === "string" && KINDS.includes(value as ImportKind);
const isImportOutcome = (value: unknown): value is ImportOutcome => typeof value === "string" && OUTCOMES.includes(value as ImportOutcome);

/** One stored import, or `false` when the JSON is not the shape this package wrote. */
const isIndexedImport = (value: unknown): value is IndexedImport => {
	if (!isRecord(value)) return false;

	return (
		typeof value.specifier === "string" &&
		isImportKind(value.kind) &&
		(value.file === null || typeof value.file === "string") &&
		isImportOutcome(value.outcome) &&
		(value.target === null || typeof value.target === "string")
	);
};

/** The imports a node's props carry; an unreadable value is no imports. */
const importsOfProps = (props: Readonly<Record<string, unknown>>): readonly IndexedImport[] => {
	const list = props.imports;

	return Array.isArray(list) ? list.filter(isIndexedImport) : [];
};

/** The props of a stored node; a repository row with no props carries an empty object. */
const propsOf = (value: Readonly<Record<string, unknown>> | undefined): Readonly<Record<string, unknown>> => (value !== undefined ? value : {});

/** One import as the index stores it. */
const indexedImportOf = (root: string, item: ResolvedImport): IndexedImport => ({
	specifier: item.specifier,
	kind: item.kind,
	file: item.file,
	outcome: item.outcome,
	target: item.outcome === "project" && item.file !== null ? relativePathOf(root, item.file) : null,
});

/** What the walk shares across files. No texts live here: §5.4 holds no run's texts — a reader that needs a source reads the disk. */
type WalkContext = {
	readonly root: string;
	readonly aliases: readonly ImportAlias[];
	readonly tsconfig: string | readonly string[] | null;
	/** The resolved compiler options, one entry per (tsconfig, folder) pair. */
	readonly options: Map<string, TypeScript.CompilerOptions>;
};

/** The compiler options one file is resolved under, cached by tsconfig and folder. */
const optionsOf = (file: ScopeFile, context: WalkContext): TypeScript.CompilerOptions => {
	const key = `${JSON.stringify(context.tsconfig)}\u0000${path.dirname(file.abs)}`;
	const known = context.options.get(key);
	if (known !== undefined) return known;
	const options = compilerOptionsOf({ tsconfig: context.tsconfig, aliases: context.aliases, root: context.root, fileName: file.abs });
	context.options.set(key, options);

	return options;
};

/** One file's imports, as the resolver answers them. The text is read, scanned, and dropped — §5.4's peak is one walk, never a map of every text. */
const nodeOf = (file: ScopeFile, context: WalkContext): IndexNode | null => {
	const source = readSource(file.abs);
	if (source === null) return null;
	const module = scanImports(source.text, file.abs);
	const options = optionsOf(file, context);
	const imports = resolveImports(module.imports, { fileName: file.abs, options });

	return {
		id: file.path,
		type: "file",
		props: { abs: file.abs, size: file.size, mtimeMs: file.mtimeMs, imports: imports.map((item) => indexedImportOf(context.root, item)) },
	};
};

/** Join every project import the graph's nodes carry; an edge to a file outside the graph is refused by the graph. */
const addEdges = (graph: Graph<IndexNode>): void => {
	for (const node of graph.nodes.values()) {
		for (const imported of importsOfProps(node.props)) {
			if (imported.target !== null) graph.addEdge(node.id, imported.target);
		}
	}
};

/** The stored graph as the generic graph, with the repository's two tables. */
const loadGraph = (stored: StoredGraph): Graph<IndexNode> => {
	const graph = createGraph<IndexNode>();
	for (const node of stored.nodes) graph.addNode({ id: node.id, type: node.type, props: propsOf(node.props) });
	for (const edge of stored.edges) graph.addEdge(edge.from, edge.to);

	return graph;
};

/** Whether a scope file differs from what the stored node recorded. */
const isStale = (file: ScopeFile, node: IndexNode | undefined): boolean =>
	node === undefined || Number(node.props.size) !== file.size || Number(node.props.mtimeMs) !== file.mtimeMs;

/** A first pass: every file read once. */
const buildAll = (files: readonly ScopeFile[], context: WalkContext, progress: Progress | null): Graph<IndexNode> => {
	const graph = createGraph<IndexNode>();
	const total = files.length;
	let done = 0;
	for (const file of files) {
		const node = nodeOf(file, context);
		if (node !== null) graph.addNode(node);
		done += 1;
		progress?.({ stage: "index", done, total });
	}
	addEdges(graph);

	return graph;
};

/** The dirty set widened by the islands: a changed file makes every file of its island stale. */
const dirtyIslands = (graph: Graph<IndexNode>, dirty: ReadonlySet<string>): ReadonlySet<string> => {
	const widened = new Set(dirty);
	for (const group of islandsOf(graph).groups) {
		const ids = group.nodes.map((node) => node.id);
		if (!ids.some((id) => dirty.has(id))) continue;
		for (const id of ids) widened.add(id);
	}

	return widened;
};

/** An incremental pass: the untouched islands stay as stored, the dirty ones are read again. */
const rebuild = (
	stored: Graph<IndexNode>,
	scope: Scope,
	context: WalkContext,
	progress: Progress | null,
): { graph: Graph<IndexNode>; rebuilt: readonly string[] } => {
	const dirty = new Set<string>();
	for (const file of scope.files) if (isStale(file, stored.getById(file.path))) dirty.add(file.path);
	const inScope = new Set(scope.files.map((file) => file.path));
	for (const id of stored.nodes.keys()) if (!inScope.has(id)) dirty.add(id);
	const widened = dirtyIslands(stored, dirty);

	const graph = createGraph<IndexNode>();
	for (const node of stored.nodes.values()) if (!widened.has(node.id) && inScope.has(node.id)) graph.addNode(node);

	const toWalk = scope.files.filter((file) => widened.has(file.path) || !stored.nodes.has(file.path));
	const total = toWalk.length;
	let done = 0;
	for (const file of toWalk) {
		const node = nodeOf(file, context);
		if (node !== null) graph.addNode(node);
		done += 1;
		progress?.({ stage: "index", done, total });
	}
	addEdges(graph);

	return { graph, rebuilt: toWalk.map((file) => file.path) };
};

/** The graph as the repository stores it: every file row, and one edge per project import. */
const storedOf = (graph: Graph<IndexNode>): StoredGraph => {
	const nodes: StoredNode[] = [];
	const edges: StoredEdge[] = [];
	for (const node of graph.nodes.values()) {
		nodes.push({ id: node.id, type: node.type, props: node.props });
		for (const imported of importsOfProps(node.props)) {
			if (imported.target !== null && graph.nodes.has(imported.target)) edges.push({ from: node.id, to: imported.target, kind: imported.kind });
		}
	}

	return { nodes, edges };
};

// ── THE RULE'S NORMALIZED DATA ──────────────────────────────────────────────
//
// The rule hands its id; its normalized data is stored under `<id>_normalized`,
// one row per file. Freshness is decided by the file's stat and the declared
// normalizer versions.

/** A SQLite identifier, quoted so a rule id with a slash or a dash is one name. */
const quote = (name: string): string => `"${name.split('"').join('""')}"`;

/** The table name for one rule's normalized data: `<id>_normalized`, quoted so a dash in the id is one name. */
const normalizedTableOf = (id: string): string => quote(`${id}_normalized`);

/**
 * The table a rule keeps once its §5.4 normalizers answer: one row per entity
 * this build saw for a file — the §5.3 `entities` columns, the normalizer that
 * answered it (`normalizer_id`, `normalizer_version`), the form's fingerprint
 * (`form_hash`) and the form itself. The file's root-relative path is a column
 * (`file`), not the key: the brief keys the rows by the entity, and the same
 * entity may be answered by several normalizers. A file whose own rows are all
 * gone (a first run stored rows, a rewrite found a file with none) has no row
 * at all, and the read answers it without.
 */
const entityDdlOf = (id: string): string => `
CREATE TABLE IF NOT EXISTS ${quote(`${id}_normalized`)} (
        file TEXT NOT NULL,
        entity_id INTEGER NOT NULL,
        file_id INTEGER NOT NULL,
        parent_entity_id INTEGER,
        rule_mask INTEGER NOT NULL,
        kind INTEGER NOT NULL,
        name TEXT NOT NULL,
        line_start INTEGER NOT NULL,
        line_end INTEGER NOT NULL,
        member_count INTEGER NOT NULL,
        symbol_uid TEXT,
        normalizer_id INTEGER NOT NULL,
        normalizer_version INTEGER NOT NULL,
        form_hash TEXT NOT NULL,
        form TEXT,
        PRIMARY KEY (file, entity_id, normalizer_id, normalizer_version)
) WITHOUT ROWID;
`;

/** The text one normalized value is stored as; a value JSON cannot express is `null`. */
const asJson = (value: unknown): string => {
	const text = JSON.stringify(value);

	return text === undefined ? "null" : text;
};

/** One stored entity row, guarded to the shape this build writes. */
const isStoredEntity = (value: unknown): value is StoredEntity => {
	if (!isRecord(value)) return false;

	return (
		typeof value.entity_id === "number" &&
		typeof value.file_id === "number" &&
		(value.parent_entity_id === null || typeof value.parent_entity_id === "number") &&
		typeof value.rule_mask === "number" &&
		typeof value.kind === "number" &&
		typeof value.name === "string" &&
		typeof value.line_start === "number" &&
		typeof value.line_end === "number" &&
		typeof value.member_count === "number" &&
		(value.symbol_uid === null || typeof value.symbol_uid === "string") &&
		typeof value.normalizer_id === "number" &&
		typeof value.normalizer_version === "number" &&
		typeof value.form_hash === "string"
	);
};

/** The column names of one table, in its own order. */
const columnsOf = (db: DatabaseSync, table: string): readonly string[] => {
	const columns: string[] = [];
	for (const row of db.prepare(`PRAGMA table_info(${table})`).all()) if (isRecord(row) && typeof row.name === "string") columns.push(row.name);

	return columns;
};

/** Put one rule's data table in the entity shape: the table it holds today (a legacy `(path, value)` pair, or none) cannot answer an entity read, so it goes. */
const entityTableIn = (db: DatabaseSync, id: string): string => {
	const table = normalizedTableOf(id);
	const columns = columnsOf(db, table);
	if (columns.length > 0 && !columns.includes("entity_id")) db.exec(`DROP TABLE IF EXISTS ${table}`);
	if (columns.length === 0 || !columns.includes("entity_id")) db.exec(entityDdlOf(id));

	return table;
};

/** Parse one stored `form` text back into the value the normalizer answered; a form that is not JSON stays a string. */
const formOf = (value: unknown): unknown => {
	if (typeof value !== "string") return value;
	try {
		return JSON.parse(value);
	} catch {
		return value;
	}
};

/** Every stored entity row of one rule, by file path: the entity columns of the row, the form, and the normalizer that answered it. */
const readEntitiesOf = (db: DatabaseSync, id: string): Map<string, readonly StoredEntity[]> => {
	// One push per row into a per-file array, set ONCE at the end — never
	// `[...current, row]` per row, which re-copies the whole array for every row
	// (quadratic, and the garbage it sheds is most of what the heap never frees).
	const buckets = new Map<string, StoredEntity[]>();
	for (const row of stmt(db, `SELECT * FROM ${normalizedTableOf(id)}`).all()) {
		if (!isRecord(row) || typeof row.file !== "string") continue;
		if (!isStoredEntity(row)) continue;
		const bucket = buckets.get(row.file);
		const entity: StoredEntity = { ...row, form: formOf(row.form) };
		if (bucket === undefined) buckets.set(row.file, [entity]);
		else bucket.push(entity);
	}

	const stored = new Map<string, readonly StoredEntity[]>();
	for (const [file, rows] of buckets) stored.set(file, rows);

	return stored;
};

/** The stored index, or the empty answer when the file does not exist. */
type StoredIndex = {
	readonly graph: StoredGraph | null;
};

/**
 * The stored GRAPH, the one thing a warm pass reuses across the whole run. The
 * stored ENTITY ROWS are NOT read here: they are released per §5.4 and read back
 * only when the rule's workflow asks for them (`readEntities`, reading the table
 * per file). Preloading every stored form would put the whole run's data in
 * memory — exactly the accumulation §5.4 forbids.
 */
const readStored = (database: string, rule: RuleSpec): StoredIndex => {
	if (!databaseExists(database)) return { graph: null };
	const handle = openSqlite({ file: database });
	try {
		ensureStore(handle.db);
		const graph = readStore(handle.db);
		entityTableIn(handle.db, rule.id);

		return { graph };
	} finally {
		handle.close();
	}
};

/**
 * The pure §5.4 pass over one batch of files: ONE `Project` for the batch —
 * the scope's `tsconfig` and aliases as its compiler options, every file read
 * from the disk when it is opened, every normalizer called as
 * `normalize(sourceFile, checker)` — two arguments, no carrier — and the batch's
 * nodes forgotten and its files removed, so never more than one batch is in
 * memory. The batch's texts are read here, used once, and dropped: §5.4 holds no
 * run's texts. A normalizer that throws is reported and its file carries no
 * entities. EVERY scope file is a candidate: a warm pass may hold a file whose
 * stored rows were written by a different normalizer version (or not at all),
 * and a stale one carries none.
 */
const normalizeBatch = (rule: RuleSpec, batch: readonly ScopeFile[], scope: Scope): NormalizedBatch[] => {
	const options: TypeScript.CompilerOptions = {
		...compilerOptionsOf({ tsconfig: scope.tsconfig, aliases: scope.aliases, root: scope.root, fileName: batch[0]?.abs }),
		skipLibCheck: true,
	};
	const project = new Project({ skipAddingFilesFromTsConfig: true, compilerOptions: options });
	const results: NormalizedBatch[] = [];
	const created: SourceFile[] = [];
	try {
		for (const file of batch) {
			const text = readSource(file.abs)?.text ?? "";
			const sourceFile = project.createSourceFile(file.path, text, { overwrite: true });
			created.push(sourceFile);
			const checker: TypeChecker = project.getTypeChecker();
			const rows: StoredEntity[] = [];
			for (const normalizer of rule.normalizers) {
				try {
					const entities = project.forgetNodesCreatedInBlock(() => normalizer.normalize(sourceFile, checker));
					for (const { entity, form } of entities) {
						rows.push({
							entity_id: entity.entity_id,
							file_id: entity.file_id,
							parent_entity_id: entity.parent_entity_id,
							rule_mask: entity.rule_mask,
							kind: entity.kind,
							name: entity.name,
							line_start: entity.line_start,
							line_end: entity.line_end,
							member_count: entity.member_count,
							symbol_uid: entity.symbol_uid,
							normalizer_id: normalizer.id,
							normalizer_version: normalizer.version,
							form_hash: formHash(form, rule.hashChars),
							form,
						});
					}
				} catch (error) {
					logError(`md-code index: rule "${rule.id}" normalizer ${normalizer.id} failed on ${file.path} — ${failureText(error)}`);
				}
			}
			results.push({ path: file.path, rows });
		}
	} finally {
		for (const sourceFile of created) project.removeSourceFile(sourceFile);
	}

	return results;
};

/** One rule's normalized rows written as ONE transaction, then the rows go: this is §5.4's "сбрасывается". */
const storeEntities = (db: DatabaseSync, id: string, batch: readonly NormalizedBatch[]): void => {
	const table = entityTableIn(db, id);
	tx(db, () => {
		const remove = stmt(db, `DELETE FROM ${table} WHERE file = ?`);
		const insert = stmt(
			db,
			`INSERT OR REPLACE INTO ${table} (file, entity_id, file_id, parent_entity_id, rule_mask, kind, name, line_start, line_end, member_count, symbol_uid, normalizer_id, normalizer_version, form_hash, form) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		);
		for (const result of batch) {
			remove.run(result.path);
			for (const row of result.rows) {
				insert.run(
					result.path,
					row.entity_id,
					row.file_id,
					row.parent_entity_id,
					row.rule_mask,
					row.kind,
					row.name,
					row.line_start,
					row.line_end,
					row.member_count,
					row.symbol_uid,
					row.normalizer_id,
					row.normalizer_version,
					row.form_hash,
					row.form === undefined ? null : asJson(row.form),
				);
			}
		}
	});
};

/**
 * The files that must be normalized now, in batches of the rule's own size. Per
 * §5.4 each batch's rows are written to the rule's table in ONE transaction and
 * then RELEASED — no batch's rows live in memory after its transaction commits,
 * so the peak is one batch's forms, not every batch's. Each batch's texts are
 * read from the disk inside its own iteration and dropped with it. The rows a
 * workflow reads back are re-read from the table through `readEntities`, never
 * from a map held across the run.
 */
const normalizeStale = (rule: RuleSpec, files: readonly ScopeFile[], scope: Scope, db: DatabaseSync): void => {
	for (let from = 0; from < files.length; from += rule.batchSize) {
		const batch = files.slice(from, from + rule.batchSize);
		const batchResult = normalizeBatch(rule, batch, scope);
		storeEntities(db, rule.id, batchResult);
	}
};

// ── WHERE A SPECIFIER LANDS ─────────────────────────────────────────────────
//
// The graph as a question-asker: "where does THIS specifier from THAT file go" —
// the one question the products' usage identities ask. A specifier the pass
// walked is answered by the import row the graph stores; a specifier it never
// walked is resolved now, under this run's options — the answer `nodeOf` gave
// when it walked the file. A file's export rows are the text of the file itself:
// this run's read, or the text of the file the graph's node holds.

/** One file key as the graph stores it: root-relative POSIX, however the caller spelled it. */
const keyOf = (context: WalkContext, fileKey: string): string =>
	relativePathOf(context.root, path.isAbsolute(fileKey) ? fileKey : path.resolve(context.root, fileKey));

/** The landing graph over one pass's graph and walk context. The statements of a file are read from the DISK it lives at — §5.4 keeps no run's texts — and memoized for this landing only. */
const landingOf = (context: WalkContext, graph: Graph<IndexNode>): LandingGraph => {
	const statements = new Map<string, readonly NamedStatement[]>();
	const statementsFor = (key: string, abs: string): readonly NamedStatement[] => {
		const known = statements.get(key);
		if (known !== undefined) return known;
		const text = statOf(abs) === null ? null : readSource(abs)?.text ?? null;
		const found = text === null ? [] : scanImports(text, abs).imports.filter((statement) => statement.kind === "export");
		statements.set(key, found);

		return found;
	};

	return {
		edgeOf(fileKey: string, specifier: string): LandedImport | null {
			const key = keyOf(context, fileKey);
			const node = graph.getById(key);
			const stored = importsOfProps(node === undefined ? {} : node.props).find((imported) => imported.specifier === specifier);
			if (stored !== undefined) return { outcome: stored.outcome, target: stored.target };

			// A specifier the pass never walked (a warm pass holds no import row for
			// it): resolved now, under this run's options, the way `nodeOf` resolved it.
			const abs = node === undefined ? null : typeof node.props.abs === "string" ? node.props.abs : path.resolve(context.root, key);
			if (abs === null || statOf(abs) === null) return null;
			const statement: ImportStatement = { specifier, kind: "import", names: [] };
			const options = optionsOf({ path: key, abs, size: 0, mtimeMs: 0, canon: false }, context);
			const landed = resolveImports([statement], { fileName: abs, options })[0];
			if (landed === undefined) return null;

			return {
				outcome: landed.outcome,
				target: landed.outcome === "project" && landed.file !== null ? relativePathOf(context.root, landed.file) : null,
			};
		},
		statementsOf(fileKey: string): readonly NamedStatement[] {
			const key = keyOf(context, fileKey);
			const node = graph.getById(key);
			const abs = typeof node?.props.abs === "string" ? node.props.abs : path.resolve(context.root, key);

			return statementsFor(key, abs);
		},
	};
};

/**
 * Each file path the rule's table holds rows for, mapped to the `<id>@<version>`
 * pairs its rows carry — one query, no forms.
 */
const storedFilesOf = (db: DatabaseSync, id: string): Map<string, ReadonlySet<string>> => {
	const versions = new Map<string, Set<string>>();
	for (const row of stmt(db, `SELECT DISTINCT file, normalizer_id, normalizer_version FROM ${normalizedTableOf(id)}`).all()) {
		if (!isRecord(row) || typeof row.file !== "string") continue;
		const stored = versions.get(row.file);
		const pair = new Set(stored ?? []);
		pair.add(`${String(row.normalizer_id)}@${String(row.normalizer_version)}`);
		versions.set(row.file, pair);
	}

	return versions;
};

/** A file is fresh only when every declared normalizer's `<id>@<version>` is stored for it and no other version is — a version the rule no longer declares makes it stale. */
const isStoredCurrent = (rule: RuleSpec, stored: ReadonlyMap<string, ReadonlySet<string>>, file: ScopeFile): boolean => {
	const rows = stored.get(file.path);
	if (rows === undefined || rows.size !== rule.normalizers.length) return false;

	for (const normalizer of rule.normalizers) if (!rows.has(`${normalizer.id}@${normalizer.version}`)) return false;

	return true;
};

/**
 * Every scope file as the rule's workflow sees it: its stat and its imports. No
 * text and no entity rows are carried — §5.4 writes each batch's rows to the
 * rule's table and releases them (read back through `readEntities`), and it
 * holds no file's text for the run (a reader that draws the source reads the
 * disk). A `null` `rule` is an unnormalized pass whose scope is exactly these files.
 */
const indexedFilesOf = (options: {
	readonly files: readonly ScopeFile[];
	readonly graph: Graph<IndexNode>;
}): readonly IndexedFile[] => {
	const mapped = (file: ScopeFile): IndexedFile => {
		const node = options.graph.getById(file.path);

		return { ...file, imports: node === undefined ? [] : importsOfProps(node.props) };
	};
	return options.files.map(mapped);
};

/** The pass itself. */
const runIndex = (request: IndexRequest): IndexedScope => {
	const root = canonicalRoot(request.scope.root);
	const scope: Scope = { ...request.scope, root };
	const database = databaseOf(root);
	const rule = request.rule ?? null;
	const context: WalkContext = {
		root,
		aliases: scope.aliases,
		tsconfig: scope.tsconfig,
		options: new Map<string, TypeScript.CompilerOptions>(),
	};
	const progress = request.progress === undefined ? null : createProgress({ tool: request.progress.tool, enabled: request.progress.enabled });
	let graph: Graph<IndexNode>;
	let loaded = false;
	let rebuilt: readonly string[] = [];
	let storedIndex: StoredIndex;
	try {
		try {
			storedIndex = measure("index.load", () => (rule === null ? { graph: null } : readStored(database, rule)));
		} catch {
			// The file was written by another schema generation (an older tree): the
			// worker's rows cannot be read by this build, so the cache goes and the
			// pass rebuilds every file.
			forgetStore(database);
			storedIndex = { graph: null };
		}
		loaded = storedIndex.graph !== null && storedIndex.graph.nodes.some((node) => node.type === "file");
		if (storedIndex.graph === null || !loaded) {
			graph = measure("index.build", () => buildAll(scope.files, context, progress));
			rebuilt = scope.files.map((file) => file.path);
		} else {
			const known = loadGraph(storedIndex.graph);
			const islands = measure("index.rebuild", () => rebuild(known, scope, context, progress));
			graph = islands.graph;
			rebuilt = islands.rebuilt;
		}
	} finally {
		progress?.end();
	}

	const landing = landingOf(context, graph);

	// THE §5.4 PASS: every file whose rows this run must (re)write — the files
	// the graph just rebuilt, plus any file the stored table has no rows for — is
	// normalized in batches of `memory.batchSize`. Each batch's rows are written
	// to the rule's table in ONE transaction and then released, so the peak is one
	// batch's forms, never every batch's. The rows live ONLY in the table from
	// here; the workflow reads them back through `readEntities`.
	const files = measure("index.normalize", () => {
		const indexed = indexedFilesOf({ files: scope.files, graph });
		if (rule === null || rule.normalizers.length === 0) return indexed;
		ensureDir(path.dirname(database));
		const handle = openSqlite({ file: database });
		try {
			ensureStore(handle.db);
			entityTableIn(handle.db, rule.id);
			const stored = storedFilesOf(handle.db, rule.id);
			const stale = scope.files.filter((file) => rebuilt.includes(file.path) || !isStoredCurrent(rule, stored, file));
			normalizeStale(rule, stale, scope, handle.db);
		} finally {
			handle.close();
		}

		return indexed;
	});

	return {
		root,
		database,
		loaded,
		rebuilt,
		files,
		graph,
		cache: { graph: graphCache(graph) },
		islands: islandsOf(graph),
		landing,
	};
};

/** One pass over the scope: the stored graph when it covers the files, otherwise the files themselves. */
export const index = (request: IndexRequest): IndexedScope => measure("index", () => runIndex(request));

/** Write the pass's graph back at the end of the run. The rule's entity rows are already written — each batch wrote them to the table and released them per §5.4 — so this no longer touches them. */
export const save = (indexed: IndexedScope, _rule: RuleSpec): void =>
	measure("index.save", () => {
		ensureDir(path.dirname(indexed.database));
		const handle = openSqlite({ file: indexed.database });
		try {
			writeStore(handle.db, storedOf(indexed.graph));
		} finally {
			handle.close();
		}
	});

/**
 * The stored entity rows for one rule, by file path — read from the DATABASE, the
 * only place they live. The §5.4 pass wrote each batch's rows into the rule's
 * table and released them, and nothing holds them in memory for the whole run, so
 * this reads them back per file rather than copying an in-memory map. The result
 * is the same rows `save` used to write at the end: this run re-read its own pass.
 */
export const readEntities = (indexed: IndexedScope, ruleId: string): ReadonlyMap<string, readonly StoredEntity[]> => {
	const stored = new Map<string, readonly StoredEntity[]>();
	if (!databaseExists(indexed.database)) return stored;

	const handle = openSqlite({ file: indexed.database });
	try {
		ensureStore(handle.db);
		entityTableIn(handle.db, ruleId);
		const onDisk = readEntitiesOf(handle.db, ruleId);
		for (const [file, rows] of onDisk) stored.set(file, rows);
	} finally {
		handle.close();
	}

	return stored;
};
