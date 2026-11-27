"use strict";

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as crypto from "node:crypto";

import { buildConfig, collectFiles, extractEntities } from "./main";
import { buildCatalogEnvelope } from "./catalog-record";
import { writeAtomic } from "./report/output";
import { resolveIndexFile, sectionGate } from "@md-code/utils/node/index-cache";
import type { Gate } from "@md-code/utils/node/index-cache";
import { requestWarm } from "@md-code/utils/node/index-warm";
import { fingerprintFor, SECTION_NAME, SECTION_VERSION } from "./index-facts";

// Self-maintained catalog: the rule keeps its own catalog fresh by walking the
// configured roots on every lint and re-extracting only the files whose
// mtime+size changed since the last refresh (per-file cache in os.tmpdir()).
// This is the "cache WHAT to compare against" part — the file being linted is
// always judged from its live editor buffer by the rule itself, so the disk
// catalog only ever supplies the OTHER files.
//
// Budget guard: the refresh is capped at `budgetMs`; past it the partial
// catalog is written as-is (better a slightly stale catalog than a frozen
// editor). The per-file cache makes the fast path ~0ms and a single changed
// file ~100-300ms.

const cachePathFor = (root) => {
	const key = crypto.createHash("md5").update(path.resolve(root)).digest("hex");
	return path.join(os.tmpdir(), ".md-code-cache", `entities-${key}.json`);
};

const readCache = (cachePath) => {
	try {
		const parsed = JSON.parse(fs.readFileSync(cachePath, "utf8"));
		return parsed && typeof parsed === "object" && parsed.files ? parsed : { files: {} };
	} catch {
		return { files: {} };
	}
};

// Refresh the on-disk catalog in place. `config` is the normalized rule config
// (see config.js normalizeOptions). Returns true when the catalog was
// rewritten (or created), false when nothing changed or the refresh was
// skipped entirely.
// The catalog entities already on disk, or null when there is no readable one.
const readCatalogEntities = (catalogPath) => {
	try {
		const parsed = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
		return parsed && Array.isArray(parsed.entities) ? parsed.entities : null;
	} catch {
		return null;
	}
};

// Same catalog, filled from the shared file index instead of the temp-file
// cache: the index already knows which files changed (mtime, then content hash)
// and keeps their entity lists, so the walk only has to ask for them, and only
// the records of files that really changed are rewritten.
const refreshFromIndex = (config, pipeline, files, count, catalogPath) => {
	const root = config.root;
	const previous = readCatalogEntities(catalogPath);
	const entities = extractEntities(files, pipeline);
	// A root that holds no files says nothing about the catalog: keep it.
	if (files.length === 0 && previous !== null) return { wrote: false, entities: previous };

	const catalog = buildCatalogEnvelope({
		root,
		weights: pipeline.tuning.weights,
		thresholds: pipeline.tuning.thresholds,
		files: count,
		entities,
	});
	if (previous !== null && JSON.stringify(previous) === JSON.stringify(catalog.entities)) {
		return { wrote: false, entities: catalog.entities };
	}

	try {
		fs.mkdirSync(path.dirname(catalogPath), { recursive: true });
		// Replace, do not truncate: another lint may be reading this catalog, and a
		// bare write leaves it empty for the duration of the write.
		writeAtomic(catalogPath, JSON.stringify(catalog, null, 2));

		return { wrote: true, entities: catalog.entities };
	} catch (err) {
		console.warn(
			`[entities-uniqueness] self-catalog: could not write ${catalogPath}: ${err && err.message ? err.message : err}`,
		);

		return { wrote: false, entities: null };
	}
};

// One verdict per process per root+options: the editor re-enters the rule for every
// keystroke, so "nothing changed since the last refresh" must cost a stat walk, not
// a re-extraction of every file in the repo.
const FRESH = new Map();
const FRESH_MAX = 8;

const memoKeyOf = (config) =>
	JSON.stringify([
		config.root,
		config.roots,
		config.include,
		config.exclude,
		config.ignoreDirs,
		config.exportPath,
		// "off" and the default index are different caches: a run with the index
		// off must not teach the memo that the index is already written. The rule
		// hands over its raw options (`indexPath`), the CLI a normalized config
		// (`index`) — both spellings have to key the same entry.
		indexOptionOf(config),
	]);

const remember = (key, stamp) => {
	if (stamp === null) {
		FRESH.delete(key);
		return;
	}
	if (FRESH.size >= FRESH_MAX && !FRESH.has(key)) FRESH.delete(FRESH.keys().next().value);
	FRESH.set(key, stamp);
};

// The stamp of the state the catalog on disk describes, or null when it cannot stand
// for the sources: no catalog, a source file newer than it, or a record naming a file
// that is gone. An equal stamp means there is nothing to refresh.
const stampOf = (files, catalogPath, entities) => {
	let catalog;
	try {
		catalog = fs.statSync(catalogPath);
	} catch {
		return null;
	}
	if (entities === null) return null;
	const parts = [String(catalog.mtimeMs), String(catalog.size), String(files.length)];
	const seen = new Set();
	for (const { file, rel } of files) {
		let stat;
		try {
			stat = fs.statSync(file);
		} catch {
			return null;
		}
		if (stat.mtimeMs > catalog.mtimeMs) return null;
		seen.add(rel);
		parts.push(`${rel}:${stat.mtimeMs}:${stat.size}`);
	}
	for (const entity of entities) if (!seen.has(entity.sourceFile)) return null;
	return parts.join("|");
};

// The canonical file list of a run: the one walk both the catalog refresh and the
// cold/ready verdict below stand on.
const canonFilesOf = (config) => {
	const root = config.root;
	if (!root) return { files: [], count: 0 };
	// The same pipeline the refresh builds its file list from, so the gate judges
	// exactly the corpus the records are written for.
	const pipeline = buildConfig(root, { options: config }, {});

	return collectFiles(pipeline.roots, root, pipeline);
};

// What the shared index can answer for this workspace RIGHT NOW: "off" (no index for
// this run), "cold" (built for nothing — no file yet, a foreign header, no records of
// this tool's section, or another schema/tool version) or "ready". A READY verdict with
// a few stale records is not cold — those files are re-extracted, exactly as before.
// The rule hands over its RAW options (`indexPath`), the CLI a normalized config
// (`index`): the gate has to read the same spelling the rest of this module does.
const indexOptionOf = (config) => (config.indexPath === undefined ? config.index : config.indexPath);

const catalogGate = (config): Gate => {
	if (!config.root || config.cache === false) return { state: "off", file: null, cached: 0 };
	if (resolveIndexFile({ root: config.root, option: indexOptionOf(config) }) === null) {
		return { state: "off", file: null, cached: 0 };
	}

	return sectionGate({
		root: config.root,
		option: indexOptionOf(config),
		name: SECTION_NAME,
		v: SECTION_VERSION,
		tool: fingerprintFor(config),
		files: () => canonFilesOf(config).files.map((entry) => entry.file),
		scope: JSON.stringify([config.roots, config.exts, config.ignoreDirs, config.files]),
	});
};

// Ask for ONE detached background warm of the shared index for this workspace. The
// script is the workspace's own (`pnpm index:warm`'s entry point): it reads the rule
// options from `packages/eslint/products.js`, so the facts it builds are the facts this
// rule is looking for. A missing script or a warm already running is not an error here
// — the rule's answer for this pull is "not built" either way.
const requestWarmFor = (config): void => {
	if (!config.root || config.warmIndex === false) return;
	requestWarm({ root: config.root, script: path.join(config.root, "scripts", "index-warm.mjs"), label: "workspace" });
};

const refreshCatalog = (config, { budgetMs = 30000 } = {}) => {
	let wrote = false;
	const root = config.root;
	if (!root) return false;
	const pipeline = buildConfig(root, { options: config }, {});
	pipeline.out = config.exportPath;
	const exportPath = config.exportPath || "reports/entities-catalog.json";
	const catalogPath = path.isAbsolute(exportPath) ? exportPath : path.join(root, exportPath);
	const { files, count } = collectFiles(pipeline.roots, root, pipeline);
	const memoKey = memoKeyOf(config);
	const stamp = stampOf(files, catalogPath, readCatalogEntities(catalogPath));
	if (stamp !== null && FRESH.get(memoKey) === stamp) return false;

	// With the shared index enabled the refresh reads the per-file facts from it;
	// the temp-file cache below stays the `indexPath: "off"` path, unchanged.
	if (resolveIndexFile({ root, option: config.index }) !== null) {
		const indexed = refreshFromIndex(config, pipeline, files, count, catalogPath);
		remember(memoKey, stampOf(files, catalogPath, indexed.entities));
		return indexed.wrote;
	}
	const cachePath = cachePathFor(root);
	const started = Date.now();
	const cache = readCache(cachePath);
	const seen = new Set();
	let changed = 0;
	let pruned = 0;
	let budgetHit = false;

	for (const { file, rel } of files) {
		seen.add(rel);
		let stat;
		try {
			stat = fs.statSync(file);
		} catch {
			continue;
		}
		const prev = cache.files[rel];
		if (prev && prev.mtimeMs === stat.mtimeMs && prev.size === stat.size) continue;
		if (Date.now() - started > budgetMs) {
			budgetHit = true;
			break;
		}
		try {
			const entities = extractEntities([{ file, rel }], pipeline); // already carries sourceFile: rel
			cache.files[rel] = { mtimeMs: stat.mtimeMs, size: stat.size, entities };
			changed += 1;
		} catch (err) {
			// Keep the previous entities for a file that fails to parse — a
			// transient error must not silently drop half the catalog.
			if (prev) cache.files[rel] = prev;
			else cache.files[rel] = { mtimeMs: stat.mtimeMs, size: stat.size, entities: [] };
		}
	}
	for (const rel of Object.keys(cache.files)) {
		if (!seen.has(rel)) {
			delete cache.files[rel];
			pruned += 1;
		}
	}

	// The rule's runtime path re-runs its own match pipeline against
	// `catalog.entities` for the live file, so the only fields it needs from
	// the catalog are `entities` plus `weights`/`thresholds`. The heavy
	// O(n^2) match/cluster/decision pipeline is deliberately NOT run here —
	// it is what made a cold catalog refresh take minutes on a large repo.
	const entities = Object.values(cache.files).flatMap((b: any) => b.entities);

	if (changed > 0 || pruned > 0 || !fs.existsSync(catalogPath)) {
		try {
			fs.mkdirSync(path.dirname(catalogPath), { recursive: true });
			const catalog = buildCatalogEnvelope({
				root,
				weights: pipeline.tuning.weights,
				thresholds: pipeline.tuning.thresholds,
				files: count,
				entities,
			});
			writeAtomic(catalogPath, JSON.stringify(catalog, null, 2));
			wrote = true;
		} catch (err) {
			console.warn(
				`[entities-uniqueness] self-catalog: could not write ${catalogPath}: ${err && err.message ? err.message : err}`,
			);
			return false;
		}
	}

	try {
		fs.mkdirSync(path.dirname(cachePath), { recursive: true });
		fs.writeFileSync(cachePath, JSON.stringify(cache), "utf8");
	} catch {
		// Cache write failure is non-fatal: the catalog is already written,
		// the next lint simply re-parses more files.
	}

	if (budgetHit) console.warn("[entities-uniqueness] self-catalog: budget exhausted, catalog may be partially stale");
	// A partial (budget-capped) catalog must not be remembered as fresh.
	remember(memoKey, budgetHit ? null : stampOf(files, catalogPath, entities));
	return wrote;
};

export { canonFilesOf, catalogGate, refreshCatalog, requestWarmFor };
