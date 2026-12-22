"use strict";

// packages/eslint-plugin/rule/session.ts — single invalidation dispatcher and
// run orchestrator for any namespace (§1.4 "Standard ESLint v9 plugin and the
// Saga stream contract", six steps; §3.2 "Standardized hash format and the layer dispatcher code").
//
// Domain-blind: no product name, no lists in code.
// The base domain part of the run (root, cache paths, budgets, pool numbers)
// comes from `context`/`context.settings` without defaults (§1.4: domain options
// belong to products); the storage and
// paths registries are wired directly. The only thing the session cannot invent
// is the tap and matcher specifiers: they arrive through `SagaRunInputs.pool`
// (functions are not cloned across worker_threads, §2.3).

import { readFileSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, extname, isAbsolute, relative, resolve, sep } from "node:path";

import { partitionTopologicalBatches } from "@md-code/utils/algos";
import { decodeBlobZstd, withDerivedPostings } from "@md-code/utils/csr";
import type { EdgeCsrView, PostingCsrView } from "@md-code/utils/csr";
import type { Json } from "@md-code/utils/chain";
import { blake2b64, hashNormalizeLayers } from "@md-code/utils/hash/layer-hash";
import type { NormalizeLayerPayload } from "@md-code/utils/hash/layer-hash";
import { pathGlobMatches } from "@md-code/utils/normalize/glob-match";
import { scanImports } from "@md-code/utils/fs/imports";
import { walk } from "@md-code/utils/fs";

import { createPathCanonicalizer, loadTsconfigs } from "../paths";
import type { PathCanonicalizer } from "../paths";
import {
	allEdges,
	buildCsrSnapshot,
	buildEdgeCsrViewFromRows,
	buildPostingCsrViewFromRows,
	createNamespace,
	ensurePostingDictKey,
	getFile,
	postingDictOfNamespace,
	postingsOfNamespace,
	recordIdOfPiece,
	recordIdsOfFilesInNamespace,
	recordMetaOfNamespace,
	refreshPostingDictStats,
	restrictPostingCsrViewToRecords,
	upsertEdge,
	getFileByKey,
	getLayerVersions,
	getMatchCache,
	getRecordBlob,
	getVerdictsCache,
	getRunMeta,
	insertFileRecords,
	openSqliteStore,
	readCsrSnapshot,
	setRunMeta,
	upsertFile,
	upsertLayerVersions,
	upsertMatchCache,
	upsertPostings,
	upsertVerdictsCache,
	withTransaction,
} from "../storage";
import type { RecordWriteInput } from "../storage";
import type { BatchResult, MatchJob, NormalizeJob, WorkerPoolOptions } from "../runner";
import { relationCodeOfName, subkindCodeOf } from "./relation-codes";
import { runMatchPhase, runNormalizePhase, runSinglePassBatch } from "../runner";
import { reportDiagnostic, reportFailure, reportHtmlWriteFailure } from "../error-handler";
import { writeHtmlReport } from "../report/html";
import type { DiagnosticReportItem, NamespaceLayerHashes, NormalizerTap, RecordMeta, SagaOutput, SagaRulePlugin, SagaStreamContext, SharedLayerPayload } from "./types";

/**
 * Invalidation plan of one namespace — five outcomes (§3.2 dispatcher).
 * L1 (normalization) is SHARED: one codec, one hash per run, no namespace —
 * `run_meta['l1_norm_hash']`. Its change arrives as the boolean `l1Changed`;
 * the namespace layer vector holds only L2, L3, L4. `hasDirtyFiles` is
 * checked LAST: the plan names the deepest layer the layer vector changed. A
 * dirty source file is NOT a plan — it is the input of the normalize stage: the
 * dirtyFileIds delta-normalization executes on any plan below `CACHE_HIT`
 * (§3.2; step 5: "runSinglePassBatch — only if the plan is
 * L1_FULL_NORMALIZE or dirty files"). `reindexFromStream1` (L2, zero TS
 * parsing) rebuilds the index from ready record_blobs on an L2 plan.
 */
export type InvalidationPlan =
	| "CACHE_HIT"
	| "L4_POLICY_ONLY"
	| "L3_MATCH_AND_POLICY"
	| "L2_REINDEX_FROM_STREAM1"
	| "L1_FULL_NORMALIZE";

/**
 * Layer dispatcher (§3.2, the document function verbatim). Layers are compared
 * always, up to the deepest changed one, so a simultaneous edit of a file and
 * of the configuration does not lose L3/L4; a source edit with unchanged
 * layers is the L2 plan — the dirty files are re-parsed by the normalize stage
 * on top of it.
 */
export const planNamespaceInvalidation = (
	l1Changed: boolean,
	prev: NamespaceLayerHashes | null,
	next: NamespaceLayerHashes,
	hasDirtyFiles: boolean,
): InvalidationPlan => {
	if (l1Changed || prev === null) return "L1_FULL_NORMALIZE";
	// Dirty files are not a plan, but the input of the normalize stage: the
	// dirtyFileIds delta-normalization executes on any plan below L1. Layers are
	// compared always, up to the deepest changed one, so a simultaneous edit of a
	// file and of the configuration does not lose L3/L4.
	if (prev.l2Index !== next.l2Index) return "L2_REINDEX_FROM_STREAM1";
	if (prev.l3Match !== next.l3Match) return "L3_MATCH_AND_POLICY";
	if (prev.l4Policy !== next.l4Policy) return "L4_POLICY_ONLY";
	if (hasDirtyFiles) return "L2_REINDEX_FROM_STREAM1";
	return "CACHE_HIT";
};

/**
 * Pool run parameters: jobs, chunks and numbers — all come from the config.
 * Everything is optional: without specifiers the pool does not run phases L1–L4, and
 * `runInMatchWorkers` builds its Phase 2 job per call (§2.3).
 */
export interface PoolInputs {
	/** Phase 1 jobs (normalize) — tap specifiers, paths, configs. */
	readonly normalizeJobs?: readonly NormalizeJob[];
	/** Phase 2 jobs (matching) — matcher specifier, config, DB path. */
	readonly matchJobs?: readonly MatchJob[];
	/** Pool numbers: workers, batch size, planned reschedule (§2.3). */
	readonly poolOptions?: WorkerPoolOptions;
	/** Ready Phase 2 chunks: their slicing is done by the caller. */
	readonly matchChunks?: readonly Json[];
}

/**
 * What the run takes from outside beyond `context`. Cache paths, root, budgets and
 * pool numbers are derived from `context`/`context.settings` (§2.1, §2.3, no defaults:
 * a missing key — an error naming it); `inputs` overrides them individually. The tap/
 * matcher specifiers CANNOT be derived (functions are not cloned across the
 * worker_threads boundary, §2.3) — they arrive only here.
 */
export interface SagaRunInputs {
	/** Repository root (defaults to `context.cwd`). */
	readonly rootDir?: string;
	/** Path to `index.sqlite` (§2.1: `<root>/node_modules/.cache/md-code/`). */
	readonly dbPath?: string;
	/** Path to `index.csr.bin` (§2.1): same cache dir, snapshot of tables 7–9. */
	readonly csrBinPath?: string;
	/** SQLite budgets (§2.1): mmap and cache_size. From the `memory.budgetMb` setting (no defaults). */
	readonly budget?: { readonly mmapBytes: number; readonly cacheSizeKib: number };
	/**
	 * Cold-run scan scope (§2.3, step 1: "input is dirtyFileIds,
	 * cold run: all ~30 000"): the repository root and the flat config
	 * whose standard `files` / `ignores` select the files it lints (§1.3, §1.4).
	 * Optional: derived from `context.cwd` when absent.
	 */
	readonly scan?: ScanScope;
	/** Run pool (§2.3): normalize jobs, match jobs, chunks, numbers. */
	readonly pool?: PoolInputs;
}

/**
 * Cold-run scan scope (§1.3 "Ban: no lists in code", §1.4): `root` is the
 * repository root in canonical POSIX form, and `configFile` is the flat config
 * whose standard `files` / global `ignores` are the only file selection the
 * core applies. No list of roots, extensions or ignored folders exists here.
 */
export interface ScanScope {
	/** Absolute canonical POSIX repository root — the one directory the scan walks. */
	readonly root: string;
	/** Absolute path of the flat config on disk, or `null` when none is found. */
	readonly configFile: string | null;
}

/** Slice a value as a record (or `null`): read `context.settings` without guessing. */
const asRecord = (value: unknown): Record<string, unknown> | null =>
	typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

/** A number from a setting if it is finite (otherwise `undefined`). */
const numberSetting = (value: unknown): number | undefined =>
	typeof value === "number" && Number.isFinite(value) ? value : undefined;

/** One flat-config object after flattening, narrowed to the properties the scan reads. */
interface FlatConfigEntry {
	/** Directory the entry's patterns are relative to (its `basePath`, else the config folder). */
	readonly baseDir: string;
	/** The entry's `files` patterns; a nested list is an AND of its patterns. */
	readonly files: readonly (string | readonly string[])[];
	/** The entry's `ignores` patterns. */
	readonly ignores: readonly string[];
	/** A global ignore entry: `ignores` only (plus meta fields), no `files`. */
	readonly globalOnly: boolean;
}

/** Flat-config meta fields that do not make an `ignores`-only entry a normal config. */
const FLAT_META_KEYS: readonly string[] = ["name", "basePath"];

/** A glob that selects files by a fixed suffix, unlike the universal `**` catch-all. */
const UNIVERSAL_GLOB = /^\*$|^!|\/\*{1,2}$/u;

/** Read the config module ESLint loaded; an ESM default export is unwrapped. */
const loadConfigModule = (configFile: string): unknown => {
	const load = createRequire(configFile);
	const loaded: unknown = load(configFile);
	if (typeof loaded === "object" && loaded !== null && !Array.isArray(loaded) && "default" in loaded) {
		return (loaded as { readonly default: unknown }).default;
	}

	return loaded;
};

/** Flatten a flat-config export (arrays may be nested) into its config objects. */
const flattenConfig = (value: unknown, out: Record<string, unknown>[]): void => {
	if (Array.isArray(value)) {
		for (const item of value) flattenConfig(item, out);
		return;
	}
	const record = asRecord(value);
	if (record !== null) out.push(record);
};

/** The string patterns of one `ignores` field (non-strings are skipped). */
const stringPatternsOf = (value: unknown): readonly string[] =>
	Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

/** Normalize one `files` field: strings and arrays of strings (AND) stay as written. */
const filePatternsOf = (value: unknown): readonly (string | readonly string[])[] => {
	const out: (string | readonly string[])[] = [];
	const add = (item: unknown): void => {
		if (typeof item === "string") out.push(item);
		else if (Array.isArray(item)) {
			const patterns = stringPatternsOf(item);
			if (patterns.length === item.length && patterns.length > 0) out.push(patterns);
		}
	};
	if (Array.isArray(value)) for (const item of value) add(item);
	else add(value);

	return out;
};

/**
 * The entries of one flat config file, or `null` when the file cannot be loaded
 * so the caller falls back to the file ESLint is visiting.
 */
const flatEntriesOf = (configFile: string): readonly FlatConfigEntry[] | null => {
	let loaded: unknown;
	try {
		loaded = loadConfigModule(configFile);
	} catch {
		return null;
	}
	const records: Record<string, unknown>[] = [];
	flattenConfig(loaded, records);
	const configDir = dirname(configFile);
	const entries: FlatConfigEntry[] = [];
	for (const record of records) {
		const ignores = stringPatternsOf(record["ignores"]);
		const files = filePatternsOf(record["files"]);
		if (files.length === 0 && ignores.length === 0) continue;
		const basePath = record["basePath"];
		const otherKeys = Object.keys(record).filter((key) => key !== "ignores" && !FLAT_META_KEYS.includes(key));
		entries.push({
			baseDir: typeof basePath === "string" ? resolve(basePath) : configDir,
			files,
			ignores,
			globalOnly: files.length === 0 && ignores.length > 0 && otherKeys.length === 0,
		});
	}

	return entries;
};

/** The POSIX path of `absPath` relative to `baseDir`, or `null` outside it. */
const relativePosix = (baseDir: string, absPath: string): string | null => {
	const rel = relative(baseDir, absPath).split(sep).join("/");
	if (rel === "" || rel === ".." || rel.startsWith("../") || isAbsolute(rel)) return null;

	return rel;
};

/** Every folder prefix of a POSIX path, so a folder pattern also covers files inside it. */
const pathChain = (relPath: string): readonly string[] => {
	const parts = relPath.split("/").filter((part) => part !== "");
	const chain: string[] = [];
	for (let index = 1; index <= parts.length; index += 1) chain.push(parts.slice(0, index).join("/"));

	return chain;
};

/** One pattern against one path; a trailing slash names the folder itself. */
const globHit = (pattern: string, relPath: string): boolean =>
	pathGlobMatches(pattern, relPath) || (pattern.endsWith("/") && pathGlobMatches(pattern.slice(0, -1), relPath));

/** Do the ordered patterns ignore the path? `!pattern` lifts a previous match. */
const ignoredByPatterns = (patterns: readonly string[], relPath: string): boolean => {
	const chain = pathChain(relPath);
	let ignored = false;
	for (const pattern of patterns) {
		const negated = pattern.startsWith("!");
		const bare = negated ? pattern.slice(1) : pattern;
		if (!chain.some((item) => globHit(bare, item))) continue;
		ignored = !negated;
	}

	return ignored;
};

/** Is the path excluded by an `ignores`-only config object (with its own base path)? */
const globallyIgnored = (entries: readonly FlatConfigEntry[], absPath: string): boolean => {
	for (const entry of entries) {
		if (!entry.globalOnly) continue;
		const rel = relativePosix(entry.baseDir, absPath);
		if (rel === null) continue;
		if (ignoredByPatterns(entry.ignores, rel)) return true;
	}

	return false;
};

/** Does one config entry's `files` select the path (with its own `ignores` applied)? */
const entrySelects = (entry: FlatConfigEntry, absPath: string): boolean => {
	if (entry.globalOnly || entry.files.length === 0) return false;
	const rel = relativePosix(entry.baseDir, absPath);
	if (rel === null) return false;
	const hit = (pattern: string): boolean => globHit(pattern, rel);
	const selected = entry.files.some((item) => {
		if (typeof item === "string") return !UNIVERSAL_GLOB.test(item) && hit(item);

		// An AND list counts as configured only when it names a non-universal pattern.
		return item.some((pattern) => !UNIVERSAL_GLOB.test(pattern)) && item.every(hit);
	});
	if (!selected) return false;

	return entry.ignores.length === 0 || !ignoredByPatterns(entry.ignores, rel);
};

/**
 * The files ESLint lints in this run: `scope.root` is walked once without any
 * list of the core's own, filtered by the flat config's `files` and global
 * `ignores` — ESLint's standard properties (§1.4). When no flat config is on
 * disk, the extension of the file ESLint is visiting is the only filter.
 */
const lintedFilesOf = (scope: ScanScope, visitedFile: string): readonly string[] => {
	const entries = scope.configFile === null ? null : flatEntriesOf(scope.configFile);
	const selected: string[] = [];
	if (entries !== null && entries.some((entry) => entry.files.length > 0)) {
		const skipDir = (dir: string): boolean => globallyIgnored(entries, dir);
		for (const file of walk(scope.root, { skipDir })) {
			if (globallyIgnored(entries, file)) continue;
			if (entries.some((entry) => entrySelects(entry, file))) selected.push(file);
		}

		return selected;
	}
	const suffix = extname(visitedFile).toLowerCase();
	for (const file of walk(scope.root)) {
		if (suffix === "" || file.toLowerCase().endsWith(suffix)) selected.push(file);
	}

	return selected;
};

/** The flat config in the cwd ESLint resolves by default: the `eslint.config.*` file. */
const defaultConfigFileOf = (cwd: string): string | null => {
	let names: string[];
	try {
		names = readdirSync(cwd).filter((name) => name.startsWith("eslint.config.")).sort();
	} catch {
		return null;
	}
	const first = names[0];

	return first === undefined ? null : resolve(cwd, first);
};

/**
 * The cold-run scan scope: the canonical repository root (`context.cwd` through
 * the canonicalizer) and the flat config in that root (§1.3, §1.4). ESLint's
 * rule context exposes no path of the config file it resolved, so the config
 * file is the `eslint.config.*` fallback in the cwd; its `files` / global
 * `ignores` do the selection.
 */
const scanScopeOf = (rootRealPosix: string): ScanScope => ({
	root: rootRealPosix,
	configFile: defaultConfigFileOf(rootRealPosix),
});

/**
 * Required setting number: the value is taken only from `context.settings`,
 * the core does NOT substitute defaults (§1.4: "domain options belong to products").
 * No key or a non-finite value — an explicit error naming the key.
 */
const requiredNumberSetting = (value: unknown, key: string): number => {
	const parsed = numberSetting(value);
	if (parsed === undefined) {
		throw new Error(
			`context.settings["${key}"] is not set or is not a finite number — domain options come from product settings without defaults (§1.4)`,
		);
	}

	return parsed;
};

/** Everything the run takes from outside: cache paths, budgets, pool — already resolved. */
interface ResolvedRunInputs {
	readonly rootDir: string;
	readonly dbPath: string;
	readonly csrBinPath: string;
	/** Destination of the atomic HTML report (plugin option `reportHtmlPath`). */
	readonly reportHtmlPath: string;
	readonly budget: { readonly mmapBytes: number; readonly cacheSizeKib: number };
	readonly pool: {
		readonly normalizeJobs: readonly NormalizeJob[];
		readonly matchJobs: readonly MatchJob[];
		readonly matchChunks: readonly Json[];
		readonly poolOptions: WorkerPoolOptions;
	};
	/** The file ESLint is visiting in this call (fallback filter without a flat config). */
	readonly visitedFile: string;
}

/**
 * Destination of the HTML report: the plugin option `reportHtmlPath` (first rule
 * option, with `context.settings.reportHtmlPath` as the plugin-level fallback);
 * relative paths resolve against the repository root. Without the option the
 * default is `<cacheDir>/report.html` (`node_modules/.cache/md-code/report.html`).
 */
const reportHtmlPathOf = (
	context: {
		readonly settings: Readonly<Record<string, unknown>>;
		readonly options?: readonly unknown[];
	},
	rootDir: string,
	cacheDir: string,
): string => {
	const option = asRecord(context.options?.[0])?.["reportHtmlPath"];
	const setting = asRecord(context.settings)?.["reportHtmlPath"];
	const configured =
		typeof option === "string" && option !== ""
			? option
			: typeof setting === "string" && setting !== ""
				? setting
				: null;

	return configured === null ? `${cacheDir}/report.html` : resolve(rootDir, configured);
};

/**
 * Assemble the run parameters. The base domain part — from `context` and
 * `context.settings`; a missing key — an explicit error naming it (§1.4:
 * the cache dir of §2.1 is fixed
 * (<root>/node_modules/.cache/md-code/), so the paths are derived from the root, not
 * given; the container budget decides mmap_size (§2.1: 64 MB at > 2 GB, else 0).
 * Pool numbers (`concurrency`/`memory`) and the batch count between Project reschedules
 * are settings, without defaults (§2.3). The tap and
 * matcher specifiers — from `inputs.pool`, otherwise the pool phases do not run (see below).
 */
const resolveRunInputs = (
	context: {
		readonly cwd: string;
		readonly filename: string;
		readonly settings: Readonly<Record<string, unknown>>;
		readonly options?: readonly unknown[];
	},
	inputs: SagaRunInputs | undefined,
): ResolvedRunInputs => {
	const settings = asRecord(context.settings) ?? {};
	const concurrency = asRecord(settings["concurrency"]) ?? {};
	const memory = asRecord(settings["memory"]) ?? {};
	const rootDir = inputs?.rootDir ?? context.cwd;
	const cacheDir = `${rootDir}/node_modules/.cache/md-code`;
	const budgetMb = requiredNumberSetting(memory["budgetMb"], "memory.budgetMb");
	const pool = inputs?.pool;
	const poolOptions = pool?.poolOptions ?? {
		normalizeWorkers: requiredNumberSetting(concurrency["normalizeWorkers"], "concurrency.normalizeWorkers"),
		matchWorkers: requiredNumberSetting(concurrency["matchWorkers"], "concurrency.matchWorkers"),
		batchSize: requiredNumberSetting(memory["batchSize"], "memory.batchSize"),
		rescheduleEvery: requiredNumberSetting(concurrency["rescheduleEvery"], "concurrency.rescheduleEvery"),
	};

	return {
		rootDir,
		dbPath: inputs?.dbPath ?? `${cacheDir}/index.sqlite`,
		csrBinPath: inputs?.csrBinPath ?? `${cacheDir}/index.csr.bin`,
		reportHtmlPath: reportHtmlPathOf(context, rootDir, cacheDir),
		budget: inputs?.budget ?? { mmapBytes: budgetMb > 2048 ? 67108864 : 0, cacheSizeKib: -64000 },
		pool: {
			normalizeJobs: pool?.normalizeJobs ?? [],
			matchJobs: pool?.matchJobs ?? [],
			matchChunks: pool?.matchChunks ?? [],
			poolOptions,
		},
		visitedFile: context.filename,
	};
};

/**
 * Session of one run for one namespace (§1.4, "Step 1. The session opens"):
 * one object per run, cache in the rule's memory, a diagnostics report.
 */
export interface SagaSession {
	/** Run path canonicalizer (§1.3, §1.4 step 1). */
	readonly canonicalizer: PathCanonicalizer;
	/** Diagnostics by namespace → fileKey (for emit in the rule, §1.4 step 6). */
	readonly diagnosticsByNamespace: Map<string, Map<string, readonly DiagnosticReportItem[]>>;
	/** Plan chosen for this namespace and run (§3.2). */
	readonly plan: InvalidationPlan;
	/** The shared L1 (normalization) hash of the run — one value for all products (§3.1). */
	readonly l1Normalize: bigint;
	/** Close the run: wal_checkpoint + quick_check + close (§1.4, step 6). */
	close(): void;
}

/** 8-byte BLOB → bigint (big-endian — the `blake2b64` convention of the document). */
function bytesToBigUint64(bytes: Uint8Array): bigint {
	if (bytes.length !== 8) {
		throw new Error(`layer_versions: expected an 8-byte BLOB, got ${String(bytes.length)}`);
	}

	return new DataView(bytes.buffer, bytes.byteOffset, 8).getBigUint64(0, false);
}

/** bigint → 8-byte BLOB (big-endian, for upsertLayerVersions). */
function bigUint64ToBytes(value: bigint): Uint8Array {
	const bytes = new Uint8Array(8);
	new DataView(bytes.buffer).setBigUint64(0, value, false);

	return bytes;
}

/**
 * The content hash of one file on disk (L0a, §3.1: "mtime_ms, size_bytes ->
 * content_hash"), or `null` when it vanished before the read. The file is read
 * only after the cheap mtime/size test did not settle the question.
 */
const currentContentHash = (osPath: string): bigint | null => {
	try {
		return blake2b64(readFileSync(osPath, "utf8"));
	} catch {
		return null;
	}
};

/** The stored 8-byte content hash as a bigint. */
const storedHashValue = (stored: Uint8Array): bigint =>
	new DataView(stored.buffer, stored.byteOffset, 8).getBigUint64(0, false);

/** One run's dirty files for a root: their ids and canonical keys (classification result). */
interface DirtySet {
	readonly fileIds: readonly number[];
	readonly keyById: ReadonlyMap<number, string>;
}

/**
 * Direct importers of the given files: every source file with an edge into one of
 * them (EdgeCSR reverse offsets). A dependency's change can change the importer's
 * exported-API view, so the importers join the dirty set (L0b, §3.1).
 */
const importersOfFiles = (edges: EdgeCsrView, fileIds: readonly number[]): number[] => {
	const importers = new Set<number>();
	for (const fileId of fileIds) {
		if (fileId < 0 || fileId + 1 >= edges.revOffsets.length) continue;
		const start = edges.revOffsets[fileId] ?? 0;
		const end = edges.revOffsets[fileId + 1] ?? start;
		for (let index = start; index < end; index += 1) {
			const source = edges.revSrcIds[index];
			if (source !== undefined && source !== fileId) importers.add(source);
		}
	}

	return [...importers].sort((left, right) => left - right);
};

/**
 * Classify every file ESLint lints against the `files` table (L0a, §3.1): a file
 * with no row is new (its row is created), a row whose mtime/size/content_hash
 * differs is changed (its row is updated), an equal row is clean. The dirty
 * files' direct importers join the set (L0b). Computed once per root per run.
 */
const dirtySetOf = (
	rootDir: string,
	db: ReturnType<typeof openSqliteStore>,
	canonicalizer: PathCanonicalizer,
	scan: ScanScope,
	visitedFile: string,
	edges: EdgeCsrView,
): DirtySet => {
	const rootKey = resolve(rootDir);
	const existing = normalizedRunsByRoot.get(rootKey);
	if (existing !== undefined) return { fileIds: existing.dirtyFileIds, keyById: existing.dirtyKeyById };

	const keys = lintedFilesOf(scan, visitedFile)
		.map((absPath) => canonicalizer.toCanonicalKey(absPath))
		.sort((left, right) => left.localeCompare(right));
	const fileIds: number[] = [];
	const keyById = new Map<number, string>();
	for (const key of keys) {
		const osPath = canonicalizer.toOsPath(key);
		let mtimeMs: number;
		let sizeBytes: number;
		try {
			const stat = statSync(osPath);
			mtimeMs = stat.mtimeMs;
			sizeBytes = stat.size;
		} catch {
			// The file vanished between the scan and the stat — skip it.
			continue;
		}
		const row = getFileByKey(db, key);
		if (row === null) {
			const contentDigest = currentContentHash(osPath);
			if (contentDigest === null) continue;
			const fileId = upsertFile(db, {
				canonical_key: key,
				mtime_ms: mtimeMs,
				size_bytes: sizeBytes,
				content_hash: bigUint64ToBytes(contentDigest),
				exported_api_hash: bigUint64ToBytes(0n),
				dts_stub: null,
			});
			fileIds.push(fileId);
			keyById.set(fileId, key);
			continue;
		}
		const statDiffers = row.mtime_ms !== mtimeMs || row.size_bytes !== sizeBytes;
		let currentHash: bigint | null = null;
		let dirty = statDiffers;
		if (!dirty) {
			currentHash = currentContentHash(osPath);
			if (currentHash === null) continue;
			dirty = storedHashValue(row.content_hash) !== currentHash;
		}
		if (!dirty) continue;
		if (currentHash === null) {
			currentHash = currentContentHash(osPath);
			if (currentHash === null) continue;
		}
		upsertFile(db, {
			canonical_key: key,
			mtime_ms: mtimeMs,
			size_bytes: sizeBytes,
			content_hash: bigUint64ToBytes(currentHash),
			exported_api_hash: row.exported_api_hash,
			dts_stub: row.dts_stub,
		});
		fileIds.push(row.file_id);
		keyById.set(row.file_id, key);
	}
	for (const importerId of importersOfFiles(edges, fileIds)) {
		if (keyById.has(importerId)) continue;
		const importer = getFile(db, importerId);
		if (importer === null) continue;
		try {
			statSync(canonicalizer.toOsPath(importer.canonical_key));
		} catch {
			continue;
		}
		fileIds.push(importerId);
		keyById.set(importerId, importer.canonical_key);
	}
	fileIds.sort((left, right) => left - right);
	const result: DirtySet = { fileIds, keyById };
	normalizedRunsByRoot.set(rootKey, {
		dirtyFileIds: result.fileIds,
		dirtyKeyById: result.keyById,
		namespaces: new Set<string>(),
	});

	return result;
};

/**
 * The record ids whose pairs touch a dirty record: the dirty records and every
 * record sharing a non-stop posting key with one of them. The product filter stage
 * restricts BOTH ends of every selected pair, so the restriction must carry the
 * unchanged partner of every pair a dirty record can form.
 */
const affectedRecordIdsOf = (view: PostingCsrView, dirtyIds: ReadonlySet<number>): Set<number> => {
	const affected = new Set<number>(dirtyIds);
	if (dirtyIds.size === 0) return affected;
	for (let feature = 0; feature < view.featureCount; feature += 1) {
		if ((view.stopFlags[feature] ?? 0) !== 0) continue;
		const start = view.offsets[feature] ?? 0;
		const end = view.offsets[feature + 1] ?? start;
		let touches = false;
		for (let row = start; row < end; row += 1) {
			const recordId = view.recordIds[row];
			if (recordId !== undefined && dirtyIds.has(recordId)) {
				touches = true;
				break;
			}
		}
		if (!touches) continue;
		for (let row = start; row < end; row += 1) {
			const recordId = view.recordIds[row];
			if (recordId !== undefined) affected.add(recordId);
		}
	}

	return affected;
};

/** All file ids in the DB (for a full re-parse on L1_FULL_NORMALIZE). */
const allFileIds = (db: ReturnType<typeof openSqliteStore>): number[] =>
	db.prepare("SELECT file_id FROM files ORDER BY file_id").all().map((row) => (row as { file_id: number }).file_id);

/** id→canonical key map for the given file ids (used by the normalize phase). */
const keyByIdOfFiles = (db: ReturnType<typeof openSqliteStore>, fileIds: readonly number[]): Map<number, string> => {
	const map = new Map<number, string>();
	for (const fileId of fileIds) {
		const row = getFile(db, fileId);
		if (row !== null) map.set(fileId, row.canonical_key);
	}
	return map;
};

/**
 * L2 reindex (§3.2, the L2 row): rebuild the postings from ready
 * record_blobs without touching the source files. The plugin's
 * `reindexFromStream1` receives each record's decoded form and the config;
 * it returns the new key postings for that record. The old postings for the
 * record are deleted, and the new ones are written via `upsertPostings`; the
 * dictionary metadata (`df_count`, `df_rank`, `is_stop`) is recomputed from
 * the committed postings before the transaction commits.
 * The snapshot (`index.csr.bin`) is rebuilt after all records are done.
 */
const reindexFromStream1 = (
	db: ReturnType<typeof openSqliteStore>,
	namespaceId: number,
	config: unknown,
	reindex: (recordId: number, form: unknown, config: unknown) => readonly { keyHash: bigint; count: number }[],
): void => {
	withTransaction(db, () => {
		const deletePosting = db.prepare("DELETE FROM postings WHERE record_id = ? AND namespace_id = ?");
		const records = db.prepare("SELECT record_id FROM records WHERE namespace_id = ? ORDER BY record_id").all(namespaceId) as Array<{ record_id: number }>;
		for (const { record_id: recordId } of records) {
			const blob = getRecordBlob(db, recordId);
			if (blob === null) continue;
			const form = decodeBlobZstd(blob.form_blob);
			deletePosting.run(recordId, namespaceId);
			const newKeys = reindex(recordId, form, config);
			for (const { keyHash, count } of newKeys) {
				const featureId = ensurePostingDictKey(db, namespaceId, bigUint64ToBytes(keyHash));
				upsertPostings(db, { namespace_id: namespaceId, feature_id: featureId, record_id: recordId, count });
			}
		}
		refreshPostingDictStats(db, namespaceId);
	});
};

/**
 * One active product contributing to the shared L1 payload of a run. The rule
 * factory registers every product when ESLint builds its rule context (before
 * the first `Program` visitor of the run), so a session opened for any namespace
 * sees the union of all active products' L1 payloads (§3.1).
 */
export interface ActiveProductRegistration {
	/** Repository root of the run (`context.cwd` for the ESLint rule). */
	readonly rootDir: string;
	/** The product's namespace. */
	readonly namespace: string;
	/** The product's own L1 contribution (its `compileConfig(...).normalizeLayer`). */
	readonly normalizeLayer: () => SharedLayerPayload;
	/** The product's tap — set by `createSagaRule`, so all active taps share one parse. */
	readonly normalizerTap?: () => NormalizerTap<unknown>;
	/** The product's compiled config, paired with its tap. */
	readonly config?: () => unknown;
}

interface RegisteredProduct {
	readonly namespace: string;
	readonly normalizeLayer: () => SharedLayerPayload;
	readonly normalizerTap?: () => NormalizerTap<unknown>;
	readonly config?: () => unknown;
}

const activeProductsByRoot = new Map<string, Map<string, RegisteredProduct>>();

/** Register one active product for the run rooted at `rootDir` (per namespace). */
export const registerActiveProduct = (registration: ActiveProductRegistration): void => {
	const rootKey = resolve(registration.rootDir);
	let byNamespace = activeProductsByRoot.get(rootKey);
	if (byNamespace === undefined) {
		byNamespace = new Map();
		activeProductsByRoot.set(rootKey, byNamespace);
	}
	byNamespace.set(registration.namespace, {
		namespace: registration.namespace,
		normalizeLayer: registration.normalizeLayer,
		normalizerTap: registration.normalizerTap,
		config: registration.config,
	});
};

/** One tap with its config, as `runSinglePassBatch` takes them. */
interface ActiveTapEntry {
	readonly tap: NormalizerTap<unknown>;
	readonly config: unknown;
}

/**
 * Every active product's tap and config for this run, in a deterministic
 * namespace order; the current product is always present. A registered product
 * without a tap (a probe that only registered its L1 payload) is not added — the
 * one parse then carries the taps that are really known.
 */
const activeTapsFor = (
	rootDir: string,
	currentNamespace: string,
	currentTap: NormalizerTap<unknown>,
	currentConfig: unknown,
): readonly ActiveTapEntry[] => {
	const byNamespace = new Map<string, ActiveTapEntry>();
	const registered = activeProductsByRoot.get(resolve(rootDir));
	if (registered !== undefined) {
		for (const entry of registered.values()) {
			if (entry.normalizerTap === undefined || entry.config === undefined) continue;
			byNamespace.set(entry.namespace, { tap: entry.normalizerTap(), config: entry.config() });
		}
	}
	byNamespace.set(currentNamespace, { tap: currentTap, config: currentConfig });

	return [...byNamespace.entries()]
		.sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
		.map(([, entry]) => entry);
};

/**
 * The normalization executed in THIS process, per repository root (§2.3 step 2:
 * one parse, four projections). The first session that normalizes the dirty set
 * runs the single pass with ALL active taps and writes every active namespace's
 * records; the remaining sessions of the same run see their namespace in this
 * record and do not parse the same files again. Keyed by the shared L1 hash and
 * the exact file-id set, so any other run — or another dirty set — parses.
 */
interface NormalizedRun {
	/** The dirty set of this root's run: computed once by the first session, reused by the rest. */
	readonly dirtyFileIds: readonly number[];
	readonly dirtyKeyById: ReadonlyMap<number, string>;
	/** The normalization executed in this process, filled once the shared pass ran. */
	readonly l1Hash?: bigint;
	readonly fileIdsKey?: string;
	readonly namespaces: ReadonlySet<string>;
}

const normalizedRunsByRoot = new Map<string, NormalizedRun>();

const fileIdsKeyOf = (fileIds: readonly number[]): string => [...fileIds].sort((left, right) => left - right).join(",");

const normalizedRunOf = (rootDir: string, l1Hash: bigint, namespace: string, fileIds: readonly number[]): boolean => {
	const record = normalizedRunsByRoot.get(resolve(rootDir));

	return (
		record !== undefined &&
		record.l1Hash === l1Hash &&
		record.fileIdsKey === fileIdsKeyOf(fileIds) &&
		record.namespaces.has(namespace)
	);
};

/**
 * The L1 payloads of every active product of the run, one per namespace, in a
 * deterministic namespace order; the current product's payload is always one of
 * them (a direct `getOrRunSession` caller need not register it first).
 */
const activeNormalizePayloads = (
	rootDir: string,
	currentNamespace: string,
	currentPayload: SharedLayerPayload,
): readonly NormalizeLayerPayload[] => {
	const byNamespace = new Map<string, NormalizeLayerPayload>();
	const registered = activeProductsByRoot.get(resolve(rootDir));
	if (registered !== undefined) {
		for (const entry of registered.values()) byNamespace.set(entry.namespace, entry.normalizeLayer());
	}
	byNamespace.set(currentNamespace, currentPayload);

	return [...byNamespace.entries()]
		.sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
		.map(([, payload]) => payload);
};

/**
 * Registry of live sessions: key — `(rootDir, namespace)`, value — the run.
 *
 * The session opens on the first `Program` of a run and lives for the whole run (§1.4,
 * step 1: "the open cache in memory"). ESLint gives the rule no end-of-run
 * event, so the close happens via the process hook `process.on("exit")`
 * (the DB and snapshot are closed deterministically). A repeat `Program` of the same
 * run returns the already-opened session and does NOT call `close()`.
 */
const openSessions = new Map<string, SagaSession>();

/**
 * Registry of failed sessions, keyed exactly like `openSessions`
 * (`(rootDir, namespace)`): a run that threw is remembered as failed for the rest
 * of the process, so the `Program` visitor of every following file returns the
 * dead session instead of re-running the whole session from scratch (observed on
 * a consumer with 1341 files: one throw meant 1341 full runs). The failure lives
 * exactly as long as a cached session — the module holds both registries for the
 * life of the process; no explicit reset exists today and none is added here.
 */
const failedSessions = new Map<string, Error>();

/**
 * The session handed out after a failed run for the same `(rootDir, namespace)`:
 * it emits nothing (empty diagnostics by namespace) and does not throw. The
 * `Program` visitor reads `diagnosticsByNamespace` and finds no items, so the
 * product emits nothing for the rest of the process.
 */
const deadSession = (): SagaSession => ({
	// A pass-through canonicalizer: the visitor asks for fileKey only to look it up
	// in the (empty) diagnostics map, so returning the path unchanged is correct.
	// The remaining members are unreachable because the map is empty; this is the
	// minimal honest stand-in, no product behaviour is derived from it.
	canonicalizer: {
		rootRealPosix: "",
		aliases: [],
		toCanonicalKey: (filePath: string): string => filePath,
		resolveSpecifier: (specifier: string): string | null => specifier,
		toOsPath: (canonicalKey: string): string => canonicalKey,
	},
	diagnosticsByNamespace: new Map(),
	plan: "CACHE_HIT",
	l1Normalize: 0n,
	close: () => {
		// The open store was closed in the catch of the failed run; nothing to close.
	},
});
const sessionKey = (rootDir: string, namespace: string): string => `${rootDir}|${namespace}`;

/** One product's entry in the HTML report envelope: no product payload is inspected here. */
interface ProductReportEntry {
	readonly namespace: string;
	readonly htmlViewModule?: string;
	readonly payload: unknown;
}

/** Payloads collected per report output path across the namespace sessions of one process. */
const reportProductsByPath = new Map<string, Map<string, ProductReportEntry>>();

/**
 * Step 6, atomic HTML output (§1.2, §1.4): collect `{ namespace, htmlViewModule, payload }`
 * per product and write `{ products: [...] }` atomically. A product without
 * `htmlPayload` is skipped. A write failure is classified and reported by the error
 * handler and never aborts the run, so the CLI diagnostics are still emitted.
 */
const writeRunHtmlReport = (
	outPath: string,
	namespace: string,
	htmlViewModule: string | undefined,
	htmlPayload: unknown,
): void => {
	const entries = reportProductsByPath.get(outPath) ?? new Map<string, ProductReportEntry>();
	if (htmlPayload === undefined) {
		entries.delete(namespace);
	} else {
		entries.set(namespace, { namespace, htmlViewModule, payload: htmlPayload });
	}
	reportProductsByPath.set(outPath, entries);
	if (entries.size === 0) return;
	try {
		writeHtmlReport(outPath, { products: [...entries.values()] });
	} catch (error) {
		reportHtmlWriteFailure(outPath, error);
	}
};

process.on("exit", () => {
	for (const session of openSessions.values()) {
		try {
			session.close();
		} catch {
			// Closing on process exit must not crash ESLint; the error is not reported.
		}
	}
});

/**
 * Write the result of one batch (§2.3, step 4: "the result is written in one
 * transaction"). For each file of the batch: `upsertFile` (L0a — `content_hash`
 * from content, L0b — `exported_api_hash`/`dts_stub` from `fileUpdates`) and
 * its emitted records via `insertFileRecords` (records + record_blobs +
 * postings) FOR EVERY NAMESPACE the batch parsed. The batch is one parse with
 * all active taps (§2.3 step 2), so `result.byNamespace` carries every active
 * product's records, and each product's namespace receives its own projection
 * in the same transaction. Deletion of the file's old rows is done by
 * `insertFileRecords` itself, per namespace. All records of one batch — in one
 * `withTransaction`; the `index.csr.bin` snapshot is built once after all
 * batches (step 6), here it is not built.
 *
 * `batchFileIds` — exactly the id slice that went into the pool: the pool's
 * answer arrives for each batch separately and is written with its own slice. `keyById`
 * — id→canonical batch key (needed by `upsertFile` and `records`); `canonicalizer` —
 * translates the key to an OS path for `statSync` and reading.
 */
const writeBatch = (
	db: ReturnType<typeof openSqliteStore>,
	canonicalizer: PathCanonicalizer,
	batchFileIds: readonly number[],
	keyById: ReadonlyMap<number, string>,
	result: BatchResult,
): void => {
	withTransaction(db, () => {
		for (const fileId of batchFileIds) {
			const key = keyById.get(fileId);
			if (key === undefined) continue;
			const osPath = canonicalizer.toOsPath(key);
			const stat = statSync(osPath);
			const text = readFileSync(osPath, "utf8");
			const fileUpdate = result.fileUpdates.find((update) => update.fileId === fileId);
			// exported_api_hash and dts_stub — from `runSinglePassBatch` (L0b). In their
			// absence (the file did not emit declarations) we write the 0-hash and null-stub:
			// this is the honest "no export" value, not a temporary replacement.
			const fileInput = {
				canonicalKey: key,
				mtimeMs: stat.mtimeMs,
				sizeBytes: stat.size,
				contentHash: blake2b64(text),
				exportedApiHash: fileUpdate?.exportedApiHash ?? 0n,
				dtsStub: fileUpdate?.dtsStubBlob ?? null,
			};

			// Every active namespace of the batch gets its own records in the same
			// transaction: one parse produced all projections (§2.3 step 2).
			for (const [namespaceName, namespaceRecords] of result.byNamespace) {
				const namespaceId = createNamespace(db, namespaceName);
				const records: RecordWriteInput[] = [];
				for (const emitted of namespaceRecords) {
					if (emitted.fileId !== fileId) continue;
					records.push({
						fileId,
						localKey: emitted.record.localKey,
						parentLocalKey: emitted.record.parentLocalKey,
						kindCode: emitted.record.kindCode,
						name: emitted.record.name,
						lineStart: emitted.record.lineStart,
						lineEnd: emitted.record.lineEnd,
						sizeMetric: emitted.record.sizeMetric,
						formHash: emitted.record.formHash,
						formBlob: emitted.stream1Blob,
						stream2Postings: emitted.record.stream2Postings,
					});
				}
				insertFileRecords(db, namespaceId, fileInput, records);
			}

			// The edges of this file, written ONCE — after its records, so a source piece can be
			// named by a `record_id` (§4.3: one edge for all four products, no namespace). The
			// same file's edges are written no matter how many products ran on it: the run above
			// did not create them, and there is nothing per product here.
			for (const edge of edgesOfResult(result, fileId)) {
				upsertEdge(db, {
					src_file_id: edge.srcFileId,
					// The record of the SAME piece (same `file_id` + `local_key`) in ANY namespace;
					// the smallest id when several exist; 0 when no product emitted a record for the
					// piece — the edge still counts.
					src_record_id: recordIdOfPiece(db, edge.srcFileId, edge.srcLocalKey),
					// The target's id belongs to the database, and only here is it known for the whole
					// run: the worker holds the ids of its own batch alone (§2.3). A target outside the
					// project — `node_modules/…` or `global#…` — has no id and stays NULL (§1.3).
					dst_file_id: dstFileIdOf(db, canonicalizer, edge),
					target_symbol: edge.targetSymbol,
					edge_kind: relationCodeOfName(edge.kind),
					subkind: subkindCodeOf(edge.kind, edge.subkind),
					flags: 0,
				});
			}
		}
	});
};

/**
 * The `dst_file_id` of one edge draft: the id of the target's file in `files`, or NULL.
 * The target is named `<canonical key>#<symbol>` for a file of the project (§1.3), so the file
 * half goes through the canonicalizer and the DB; a `node_modules/…` or a `global#…` target has
 * no part before `#` that names a project file and is left NULL.
 */
const dstFileIdOf = (db: ReturnType<typeof openSqliteStore>, canonicalizer: PathCanonicalizer, edge: BatchResult["edges"][number]): number | null => {
	const symbol = edge.targetSymbol;
	if (symbol.startsWith("node_modules/") || symbol.startsWith("global#")) return null;
	const hashAt = symbol.indexOf("#");
	const fileKey = canonicalizer.toCanonicalKey(hashAt === -1 ? symbol : symbol.slice(0, hashAt));
	const target = getFileByKey(db, fileKey);

	return target === null ? null : target.file_id;
};

/** The relations of ONE file of a batch result: the drafts whose source is that file. */
const edgesOfResult = (result: BatchResult, fileId: number): readonly BatchResult["edges"][number][] =>
	result.edges.filter((edge) => edge.srcFileId === fileId);

/**
 * Run session (§1.4, six steps) for one namespace:
 *
 * 1. The session opens: DB, `layer_versions` (prev), `index.csr.bin` as one
 *    piece in memory (§2.1: ~35 ms versus ~1 800 ms of row-by-row reading).
 * 2. The product describes itself: `plugin.compileConfig` → config, layers (next),
 *    aliasMaps, normalizerTap.
 * 3. It is decided what to recompute: `planNamespaceInvalidation(l1Changed,
 *    prev, next, hasDirtyFiles)` — five outcomes, `hasDirtyFiles` is checked last.
 * 4. Recompute — four cases (§1.4): L1 → normalize phase of the pool for ALL
 *    files; any other plan with dirty files → the dirty files only
 *    (`writeBatch`: files, records, record_blobs, postings, edges), then the
 *    snapshot; L2 without dirty files → `reindexFromStream1` on `record_blobs`
 *    (0 TS calls); CACHE_HIT → nothing.
 * 5. The product judges: `plugin.runSaga(stream)` with `SagaStreamContext`.
 * 6. The result is fixed: `match_cache`/`verdicts_cache` deltas, update
 *    `run_meta['l1_norm_hash']` + `layer_versions` (L2–L4), atomic snapshot,
 *    checkpoint and quick_check.
 *
 * The open run session lives in the registry until the end of the run; a repeat call
 * for the same `(rootDir, namespace)` returns it without opening and without closing.
 *
 * The signature — two arguments, as in the document (§1.4, the
 * create-saga-rule.ts block): `getOrRunSession(context, plugin)`. Everything that
 * can be derived from the context is derived: root — `context.cwd`, cache paths — §2.1
 * (<root>/node_modules/.cache/md-code/), registries — the existing storage and
 * paths layers, budgets and pool numbers — `context.settings` (a missing key — an error
 * naming it; the core does not substitute defaults).
 * The third parameter `inputs` is optional: it carries the tap and
 * matcher specifiers (functions are not cloned across the worker_threads boundary, §2.3) that
 * the session cannot invent; without it the pool phases L1–L4 do not run.
 */
export const getOrRunSession = <TOptions, TConfig>(
	context: {
		readonly cwd: string;
		readonly filename: string;
		readonly options: readonly TOptions[];
		readonly settings: Readonly<Record<string, unknown>>;
	},
	plugin: SagaRulePlugin<TOptions, TConfig>,
	inputs?: SagaRunInputs,
): SagaSession => {
	const resolved = resolveRunInputs(context, inputs);
	const key = sessionKey(resolved.rootDir, plugin.namespace);
	const existing = openSessions.get(key);
	if (existing !== undefined) return existing;
	// A failed session is remembered as failed for the rest of the process: the next
	// call does NOT re-run the session, it returns a dead session that emits nothing.
	if (failedSessions.has(key)) return deadSession();
	let db: ReturnType<typeof openSqliteStore> | undefined;
	try {
		db = openSqliteStore({ dbPath: resolved.dbPath, mmapBytes: resolved.budget.mmapBytes, cacheSizeKib: resolved.budget.cacheSizeKib });
	
		// ── Step 1. The session opens — the previous run is read ──────────────────
		const namespaceId = createNamespace(db, plugin.namespace);
		const prevRow = getLayerVersions(db, namespaceId);
		// L1 (normalization) is shared: one codec, one hash per run, no namespace —
		// stored once in `run_meta` as a decimal string. Absent — the L1 changed.
		const prevL1Text = getRunMeta(db, "l1_norm_hash");
		const prevL1 = prevL1Text === null ? null : BigInt(prevL1Text);
		const prev: NamespaceLayerHashes | null = prevRow
			? {
				l2Index: bytesToBigUint64(prevRow.l2_index_hash),
				l3Match: bytesToBigUint64(prevRow.l3_match_hash),
				l4Policy: bytesToBigUint64(prevRow.l4_policy_hash),
			}
			: null;

		// The CSR snapshot as one piece (§2.1). With a stale snapshot
		// (csr_generation_hash does not match run_meta) it is rebuilt from SQLite and read again.
		let snapshot = readCsrSnapshot(resolved.csrBinPath, db);
		if (snapshot === null) {
			buildCsrSnapshot(resolved.csrBinPath, db);
			snapshot = readCsrSnapshot(resolved.csrBinPath, db);
		}
		const postings: PostingCsrView = snapshot.postings;
		const edges: EdgeCsrView = snapshot.edges;

		// ── Step 2. The product describes itself ──────────────────────────────────
		const compiled = plugin.compileConfig(context.options, context.settings, resolved.rootDir);
		const config = compiled.config;
		const layers: NamespaceLayerHashes = compiled.layers;
		// L1 (normalization) is shared: one codec, one hash per run, no namespace.
		// The hash is over EVERY active product's payload (§3.1): each product's
		// normalizeVersion is part of it on its own, so raising one product's version
		// changes the hash even when another product's version is already higher.
		// One hash for the whole run goes to every product's `SagaStreamContext`
		// and to `run_meta['l1_norm_hash']`.
		const activePayloads = activeNormalizePayloads(resolved.rootDir, plugin.namespace, compiled.normalizeLayer);
		const frameworks = [...new Set(activePayloads.map((payload) => payload.framework))];
		if (frameworks.length > 1) {
			reportDiagnostic(
				`shared L1: active products disagree on the framework (${frameworks.join(", ")}); using "${activePayloads[0]?.framework ?? ""}"`,
			);
		}
		const l1Hash = hashNormalizeLayers(activePayloads);
		const l1Changed = prevL1 === null || prevL1 !== l1Hash;

		// The project tsconfig — from loadTsconfigs (nearest upward), if there is one:
		// compilerOptions/paths give the resolver the resolution of relative specifiers
		// (§1.3 "Extensions do not work separately": resolution is one function, config — tsconfig).
		const tsconfigPaths = loadTsconfigs(resolved.rootDir);
		const canonicalizer = createPathCanonicalizer(resolved.rootDir, compiled.aliasMaps ?? [], tsconfigPaths);
		const scan: ScanScope =
			inputs?.scan !== undefined && typeof inputs.scan.root === "string" ? inputs.scan : scanScopeOf(canonicalizer.rootRealPosix);

		// The file table is read before the dirty scan: a cold run (no file row yet)
		// must stay distinguishable after the scan creates the new rows.
		const fileCount = (db.prepare("SELECT COUNT(*) AS c FROM files").get() as { c: number }).c;
		const isCold = fileCount === 0;

		// L0a: dirty files (§3.1: "mtime_ms, size_bytes -> content_hash", the files
		// table — "L0a and L0b — check against the current files"). Every file ESLint
		// lints is classified against the table; the set is computed once per root per
		// run and its direct importers join it (L0b). A file not on disk is skipped.
		const dirtySet = dirtySetOf(resolved.rootDir, db, canonicalizer, scan, resolved.visitedFile, edges);
		const changedFileIds = dirtySet.fileIds;

		// ── Step 3. It is decided what to recompute ───────────────────────────────
		const plan = planNamespaceInvalidation(l1Changed, prev, layers, changedFileIds.length > 0);

		// ── Step 4. Recompute — only if needed (§1.4, four cases) ─────────────────
		// Case 1. `L1_FULL_NORMALIZE` (the shared L1 changed): re-parse ALL
		// files of the scan — the normalizer version of every record is new.
		// Case 2. any other plan except CACHE_HIT with dirty files (a source edit —
		// §3.2 comment: "dirty files are the input of the normalize stage; the
		// delta-normalization executes on any plan below L1"): re-parse only the
		// dirty files, even when the plan is L2/L3/L4.
		// Case 3. `L2_REINDEX_FROM_STREAM1` without dirty files: `reindexFromStream1`
		// reads ready record_blobs — zero TS parsing. Case 4. `CACHE_HIT`: nothing
		// is recomputed (the match phase below is not a Case).
		const needsFullReparse = plan === "L1_FULL_NORMALIZE" && !isCold;
		const hasDeltaFiles = changedFileIds.length > 0;
		if (isCold || needsFullReparse || hasDeltaFiles) {
			// §2.3, step 1: "input is dirtyFileIds (cold run: all ~30 000; PR: ~25).
			// Files are cut into batches of 200 in topological order: the imported
			// before the importer". A cold run (the DB knows no file) normalizes ALL
			// files ESLint lints: the root is `context.cwd` and the flat config's
			// `files` / global `ignores` decide the set (§1.3, §1.4) — never a list
			// of the core's own.
			let fileIdsToNormalize: number[] = [];
			let keyById = new Map<number, string>();
			if (needsFullReparse) {
				fileIdsToNormalize = allFileIds(db);
				keyById = keyByIdOfFiles(db, fileIdsToNormalize);
			} else {
				// Cold run or delta (Case 2): the dirty set's ids and canonical keys —
				// a new file's key is carried from the classification step.
				fileIdsToNormalize = [...changedFileIds];
				keyById = new Map(dirtySet.keyById);
			}

			// One parse per run, all active taps (§2.3 step 2): the first session that
			// normalizes this file-id set under this shared L1 hash already ran the pass
			// with every active tap and wrote every active namespace's records; a later
			// session of the same process does not parse the same files again.
			const normalizedFileIdsKey = fileIdsKeyOf(fileIdsToNormalize);
			const alreadyNormalized =
				!isCold && normalizedRunOf(resolved.rootDir, l1Hash, plugin.namespace, fileIdsToNormalize);
			if (alreadyNormalized) fileIdsToNormalize = [];

			// importsOf: the dependencies of a file — the ids of the files it references.
			// Import statements are read by the canonical scanner `scanImports` (one implementation
			// for all files; not a list in code), the specifier is resolved by the canonicalizer
			// (aliases `aliasMaps` + tsconfig via `resolveSpecifier`). A target outside
			// the known-set is dropped by the partition.
			const importsOf = (id: number): readonly number[] => {
				const key = keyById.get(id);
				if (key === undefined) return [];
				const osPath = canonicalizer.toOsPath(key);
				const text = readFileSync(osPath, "utf8");
				const { imports } = scanImports(text, osPath);
				const deps: number[] = [];
				const seen = new Set<number>();
				for (const statement of imports) {
					const targetKey = canonicalizer.resolveSpecifier(statement.specifier, key);
					if (targetKey === null) continue;
					const target = getFileByKey(db, targetKey);
					if (target !== null && !seen.has(target.file_id)) {
						seen.add(target.file_id);
						deps.push(target.file_id);
					}
				}
				return deps;
			};

			const activeTaps = activeTapsFor(resolved.rootDir, plugin.namespace, compiled.normalizerTap, config);
			const normalizedNamespaces = new Set<string>();
			const batches = partitionTopologicalBatches(fileIdsToNormalize, importsOf, resolved.pool.poolOptions.batchSize);
			for (const batchFileIds of batches) {
				if (batchFileIds.length === 0) continue;
				// The Phase 1 job: batch ids + id→key + key→OS path (the worker
				// gets the data; the tap — a module specifier from `normalizeJobs`).
				const job: NormalizeJob = {
					batchFileIds,
					fileKeys: batchFileIds.map((fileId) => ({ fileId, fileKey: keyById.get(fileId) ?? canonicalizer.toCanonicalKey(canonicalizer.toOsPath(getFile(db, fileId)?.canonical_key ?? "")) })),
					osPaths: batchFileIds.map((fileId) => {
						const key = keyById.get(fileId) ?? canonicalizer.toCanonicalKey(canonicalizer.toOsPath(getFile(db, fileId)?.canonical_key ?? ""));
						return { key, osPath: canonicalizer.toOsPath(key) };
					}),
					dtsStubDeps: [],
					aliasMaps: compiled.aliasMaps ?? [],
					tsconfigs: tsconfigPaths,
					rootDir: resolved.rootDir,
					activeTaps: resolved.pool.normalizeJobs[0]?.activeTaps ?? [],
				};
				// The pool cuts the input ids into batches by `batchSize` itself and returns
				// an answer for each; `batchFileIds` here is exactly one topological batch, so
				// the answer is one. §2.3, step 4: "the result is written in one transaction" —
				// each BatchResult goes into `writeBatch` with its own id slice; the
				// index.csr.bin snapshot is built once after all batches (step 6), here it is not built.
				// A product rule that carries no worker tap specifier normalizes with ALL
				// active taps in this thread — one parse, one projection per product
				// (§2.3 step 2); the pool path (specifiers supplied) keeps its job's taps.
				const answers =
					resolved.pool.normalizeJobs.length === 0
						? [
								{
									ok: true as const,
									result: runSinglePassBatch(
										batchFileIds,
										(id: number) => keyById.get(id) ?? "",
										(key: string) => canonicalizer.toOsPath(key),
										new Map<string, string>(),
										activeTaps,
										canonicalizer,
										(canonicalKey: string) => {
											for (const id of batchFileIds) if (keyById.get(id) === canonicalKey) return id;
											return null;
										},
									),
								},
							]
						: runNormalizePhase(batchFileIds, [job], resolved.pool.poolOptions);
				const answer = answers[0];
				if (answer === undefined || !answer.ok || answer.result === undefined) {
					throw new Error(`getOrRunSession: the normalize worker failed: ${answer?.message ?? "no answer"}`);
				}
				writeBatch(db, canonicalizer, batchFileIds, keyById, answer.result);
				for (const namespaceName of answer.result.byNamespace.keys()) normalizedNamespaces.add(namespaceName);
			}
			// The dictionary metadata of every namespace this pass wrote is derived
			// once from the committed postings: df_count, is_stop (df_count > DF_MAX)
			// and the namespace-local DF-Rank (§2.1 posting_dict).
			if (normalizedNamespaces.size > 0) {
				withTransaction(db, () => {
					for (const namespaceName of normalizedNamespaces) {
						refreshPostingDictStats(db, createNamespace(db, namespaceName));
					}
				});
				const previousRun = normalizedRunsByRoot.get(resolve(resolved.rootDir));
				normalizedRunsByRoot.set(resolve(resolved.rootDir), {
					dirtyFileIds: previousRun?.dirtyFileIds ?? changedFileIds,
					dirtyKeyById: previousRun?.dirtyKeyById ?? new Map(dirtySet.keyById),
					l1Hash,
					fileIdsKey: normalizedFileIdsKey,
					namespaces: normalizedNamespaces,
				});
			}
		}

		// Case 3: L2 without dirty files — the index is rebuilt from the ready
		// record_blobs (`reindexFromStream1`, zero TS parsing). When the plan came
		// with dirty files (Case 2), the normalize phase above already rewrote the
		// records of the dirty files, and the rebuild from `record_blobs` over all
		// records is not needed — the snapshot after step 6 covers their new keys.
		const reindexed = plan === "L2_REINDEX_FROM_STREAM1" && !isCold && !hasDeltaFiles;
		if (reindexed) {
			reindexFromStream1(db, namespaceId, config, compiled.reindexFromStream1);
		}

		// L2/L3: the match phase of the pool recomputes the filters and matchers (§3.1: at L2/L3
		// normalization and parsing are not needed, only the matchers); L4_POLICY_ONLY runs no
		// matcher — the decision-maker re-evaluates over the cached matches (§3.1, L4 row).
		if (plan === "L2_REINDEX_FROM_STREAM1" || plan === "L3_MATCH_AND_POLICY") {
			if (resolved.pool.matchJobs.length > 0 && resolved.pool.matchChunks.length > 0) {
				runMatchPhase(resolved.pool.matchChunks, resolved.pool.matchJobs, resolved.pool.poolOptions);
			}
		}

		// { fileId, fileKey, parentRecordId } of EVERY record of the namespace (§1.4 step 5):
		// one query over `records` ⋈ `files`, read into one map before the product runs.
		const recordMetaByRecord = recordMetaOfNamespace(db, namespaceId);

		// Step 4 wrote records, postings and edges (normalize of the dirty files and/or the L2
		// reindex): the product judges over the index just written, so the in-memory Stream 2 is
		// built from the committed tables before `runSaga` (§1.4 step 5). The view is restricted
		// to THIS namespace's records: the shared DB and snapshot hold all four namespaces'
		// postings, while each product judges only its own projection (§2.1 isolation). The
		// `index.csr.bin` snapshot is rebuilt atomically after the commit in step 6.
		const wroteStream2 = isCold || needsFullReparse || hasDeltaFiles || reindexed;
		const streamPostings: PostingCsrView = wroteStream2
			? buildPostingCsrViewFromRows(postingDictOfNamespace(db, namespaceId), postingsOfNamespace(db, namespaceId))
			: restrictPostingCsrViewToRecords(postings, (recordId) => recordMetaByRecord.has(recordId));
		const streamEdges: EdgeCsrView = wroteStream2 ? buildEdgeCsrViewFromRows(allEdges(db)) : edges;

		// ── Step 5. The product judges — isolated per namespace ───────────────────
		const l3Hash = bigUint64ToBytes(layers.l3Match);
		const dirtyRecordIds = recordIdsOfFilesInNamespace(db, namespaceId, changedFileIds);
		// With unchanged layers only the pairs touching a dirty record are affected:
		// the product selects every pair with both ends inside the restriction, so the
		// restriction carries the dirty records and their posting-key partners. When a
		// namespace layer changed every pair is affected and the restriction is empty.
		const namespaceLayersChanged =
			prev === null ||
			prev.l2Index !== layers.l2Index ||
			prev.l3Match !== layers.l3Match ||
			prev.l4Policy !== layers.l4Policy;
		const changedRecordIds = namespaceLayersChanged
			? new Set<number>()
			: affectedRecordIdsOf(streamPostings, new Set(dirtyRecordIds));
		const childrenByParent = new Map<number, { readonly recordId: number; readonly meta: RecordMeta }[]>();
		for (const [recordId, meta] of recordMetaByRecord) {
			if (meta.parentRecordId === null) continue;
			const list = childrenByParent.get(recordId) ?? [];
			list.push({ recordId, meta });
			childrenByParent.set(recordId, list);
		}		let currentPostings: PostingCsrView = streamPostings;
		const indexedFileCount = (db.prepare("SELECT COUNT(*) AS c FROM files").get() as { c: number }).c;
		const stream: SagaStreamContext<TConfig> = {
			namespace: plugin.namespace,
			config,
			rootDir: resolved.rootDir,
			indexedFileCount,
			recordCount: recordMetaByRecord.size,
			l1Normalize: l1Hash,
			prevLayers: prev,
			nextLayers: layers,
			changedFileIds: new Set(changedFileIds),
			// The record ids whose pairs are affected in this namespace (§1.4 step 5): the
			// pair selection of the filter stage takes these, not the file ids. Empty when
			// no file is dirty, on a cold run or when a layer changed — the product then
			// selects over every record (§1.4).
			changedRecordIds,
			// { fileId, fileKey, parentRecordId } for ANY record of the namespace — the warm
			// pair's unchanged end included (§1.4 step 5). One query over `records` ⋈ `files`.
			recordMeta: (recordId: number) => recordMetaByRecord.get(recordId) ?? null,
			childRecords: (recordId: number) => childrenByParent.get(recordId) ?? [],
			get postings(): PostingCsrView {
				return currentPostings;
			},
			addDerivedKeys: (entries) => {
				currentPostings = withDerivedPostings(currentPostings, entries);
			},
			edges: streamEdges,
			readBlob: <T>(recordId: number): T | null => {
				const blob = getRecordBlob(db, recordId);
				if (blob === null) return null;

				return decodeBlobZstd(blob.form_blob) as T;
			},
			// match_cache (§2.1, table 10 and "Why" of group D): a pair's match under
			// the current l3_match_hash AND both records' current form hashes (§3.2
			// rule 2). No row — null; a row — its match_blob.
			readCachedMatches: (recordA: number, recordB: number, formHashA: bigint, formHashB: bigint): Uint8Array | null =>
				getMatchCache(db, namespaceId, l3Hash, recordA, recordB, formHashA, formHashB)?.match_blob ?? null,
			// verdicts_cache (§3.3 scenario 4): the pair's verdict under the CURRENT
			// l4_policy_hash. No row — null (the decision-maker recomputes); a row —
			// its score/tier/groupId/metaBlob, so L4_POLICY_ONLY never re-runs the
			// matchers over a pair whose match has not changed.
			readCachedVerdicts: (recordA: number, recordB: number) => {
				const row = getVerdictsCache(db, namespaceId, bigUint64ToBytes(layers.l4Policy), recordA, recordB);
				if (row === null) return null;
				return { score: row.score, tier: row.tier, groupId: row.group_id, metaBlob: row.meta_blob };
			},
			// The two-phase pool (§2.3): chunks go to the pool's Phase 2
			// (runner/worker-pool → match-worker) — light Match-workers with a { readonly: true } connection
			// to SQLite WAL, NOT runSync in the current thread. The matcher is loaded by the worker by
			// module specifier (workerUrl); the DB path (readonly) is carried by shared —
			// without it the match-worker will not open the index (§2.3; runner/match-worker.ts:
			// `new DatabaseSync(task.dbPath, { readOnly: true })`). The worker count
			// of the pool comes from the pool numbers, not a constant.
			runInMatchWorkers: <TIn, TOut>(workerUrl: string, chunks: readonly TIn[], shared: unknown): readonly TOut[] => {
				const sharedRecord = asRecord(shared);
				const exportName = typeof sharedRecord?.["exportName"] === "string" ? sharedRecord["exportName"] : undefined;
				const config = (sharedRecord?.["config"] ?? {}) as Json;
				// worker by specifier (workerUrl), the chunks are passed by the call and the pool
				// slices them itself. The matcher is a pure function of its slice of chunks and the
				// config; the worker opens no DB of its own — the pair's raw bytes and the
				// observations are data that travel in the job. The result — one element per chunk
				// (chunks order).
				const job: MatchJob = {
					chunks: [],
					matcherModule: workerUrl,
					exportName,
					config,
					dbPath: resolved.dbPath,
				};
				const results = runMatchPhase([...chunks] as Json[], [job], resolved.pool.poolOptions);

				return results as readonly TOut[];
			},
		};

		const output: SagaOutput = plugin.runSaga(stream);

		// ── Step 6. The result is fixed and goes outward ─────────────────────────
		const diagnosticsByNamespace = new Map<string, Map<string, readonly DiagnosticReportItem[]>>();
		const perFile = new Map<string, DiagnosticReportItem[]>();
		for (const item of output.diagnostics) {
			const bucket = perFile.get(item.fileKey) ?? [];
			bucket.push(item);
			perFile.set(item.fileKey, bucket);
		}
		diagnosticsByNamespace.set(plugin.namespace, perFile);

		// Only the match and verdict deltas go into the DB; the report does not go into the DB (§1.4, step 6).
		// One transaction for the whole delta: a large delta is committed once, not row by row.
		const matchesDelta = output.matchesDelta ?? [];
		const verdictsDelta = output.verdictsDelta ?? [];
		if (matchesDelta.length > 0 || verdictsDelta.length > 0) {
			const l3Bytes = bigUint64ToBytes(layers.l3Match);
			const l4Bytes = bigUint64ToBytes(layers.l4Policy);
			withTransaction(db, () => {
				for (const match of matchesDelta) {
					upsertMatchCache(db, {
						namespace_id: namespaceId,
						l3_match_hash: l3Bytes,
						record_a: match.recordA,
						record_b: match.recordB,
						form_hash_a: bigUint64ToBytes(match.formHashA),
						form_hash_b: bigUint64ToBytes(match.formHashB),
						match_blob: match.payload,
					});
				}
				for (const verdict of verdictsDelta) {
					upsertVerdictsCache(db, {
						namespace_id: namespaceId,
						l4_policy_hash: l4Bytes,
						record_a: verdict.recordA,
						record_b: verdict.recordB,
						score: verdict.score,
						tier: verdict.tier,
						group_id: verdict.groupId,
						meta_blob: verdict.metaBlob,
					});
				}
			});
		}

		// L1 (normalization) is shared: one hash per run, no namespace — written once
		// in `run_meta`, not per namespace.
		setRunMeta(db, "l1_norm_hash", String(l1Hash));
		// Update layer_versions with the namespace layer vector (§3.1: the product sets
		// the layers; no l1 — it lives in run_meta above).
		upsertLayerVersions(db, {
			namespace_id: namespaceId,
			l2_index_hash: bigUint64ToBytes(layers.l2Index),
			l3_match_hash: bigUint64ToBytes(layers.l3Match),
			l4_policy_hash: bigUint64ToBytes(layers.l4Policy),
			df_epoch: prevRow?.df_epoch ?? 1,
		});

		// Atomic index.csr.bin snapshot after committing the deltas (§2.3, step 4).
		buildCsrSnapshot(resolved.csrBinPath, db);

		// Step 6, atomic HTML output: once per session run, after the commit; the
		// core collects `{ namespace, htmlViewModule, payload }` per product and writes
		// `{ products: [...] }` without looking inside any product payload.
		writeRunHtmlReport(resolved.reportHtmlPath, plugin.namespace, plugin.htmlViewModule, output.htmlPayload);

		const session: SagaSession = {
			canonicalizer,
			diagnosticsByNamespace,
			plan,
			l1Normalize: l1Hash,
			close: () => {
				db.exec("PRAGMA wal_checkpoint(TRUNCATE);");
				db.exec("PRAGMA quick_check;");
				db.close();
			},
		};

		openSessions.set(key, session);

		return session;
	} catch (error) {
		// A failed session is remembered for the rest of the process: the next file
		// does NOT re-run the whole session from scratch. The failure line is announced
		// once (the handler de-duplicates by text), the store is closed so no resource
		// leaks, and every following call for this key gets a dead session that emits
		// nothing — the `Program` visitor reads empty diagnostics and throws nothing.
		try { db?.close(); } catch { /* the store may have been closed already */ }
		reportFailure(error);
		failedSessions.set(key, error instanceof Error ? error : new Error(String(error)));
		return deadSession();
	}
};
