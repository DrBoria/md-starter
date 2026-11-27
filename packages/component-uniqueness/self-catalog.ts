"use strict";

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as crypto from "node:crypto";

import { resolveIndexFile, sectionGate } from "@md-code/utils/node/index-cache";
import type { Gate } from "@md-code/utils/node/index-cache";
import { requestWarm } from "@md-code/utils/node/index-warm";

import { canonNamesOf, parseComponents } from "./main";
import { walk, dedupeAndSort, writeCatalog } from "./utils";
import { isIgnored, resolveAgainst, DEFAULT_EXTS, DEFAULT_IGNORE_DIRS } from "./config";
import { fingerprintFor, SECTION_NAMES, SECTION_VERSION } from "./index-facts";

// Self-maintained catalog: the rule keeps its own catalog fresh by walking the
// configured componentsFolder on every lint and re-parsing only the files
// whose mtime+size changed since the last refresh (per-file cache in
// os.tmpdir()). This is the "cache WHAT to compare against" part — the file
// being linted is always judged from its live editor buffer by the rule
// itself, so the disk catalog only ever supplies the OTHER files.
//
// Two-pass parsing (same logic as the old external refresher): pass 1 parses
// changed files with canonNames=null to recover their component names; a
// file's `usesCanonical` fields depend on the GLOBAL name set, so when that
// set changes every file's final records are rebuilt (rare — only when a
// component is added, renamed, or removed).
//
// Budget guard: the refresh is capped at `budgetMs`; past it the partial
// catalog is written as-is (better a slightly stale catalog than a frozen
// editor). The per-file cache makes the fast path ~0ms and a single changed
// file ~100-300ms.

const relPosix = (repoRoot, abs) => path.relative(repoRoot, abs).split(path.sep).join("/");

const cachePathFor = (root) => {
	const key = crypto.createHash("md5").update(path.resolve(root)).digest("hex");
	return path.join(os.tmpdir(), ".md-code-cache", `components-${key}.json`);
};

const readCache = (cachePath) => {
	try {
		const parsed = JSON.parse(fs.readFileSync(cachePath, "utf8"));
		return parsed && typeof parsed === "object" ? parsed : { files: {}, componentsSig: null };
	} catch {
		return { files: {}, componentsSig: null };
	}
};

const readCatalogComponents = (catalogPath) => {
	try {
		const parsed = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
		return parsed && Array.isArray(parsed.components) ? parsed.components : null;
	} catch {
		return null;
	}
};

// The same refresh, with the per-file facts read from the SHARED FILE INDEX
// instead of the temp-file cache: one freshness test per file (the index's own
// mtime+size, then its content hash) and one catalog rewrite when the record set
// differs. The two passes stay: the names section feeds the canonical name set,
// the records section is keyed by a hash of that set, so a canonical component
// added or renamed rebuilds every record — the same conservative rule as above.
const refreshFromIndex = (config, files, catalogPath) => {
	const root = config.root;
	const canonNames = canonNamesOf(files, config);
	const next = dedupeAndSort(parseComponents(files, canonNames, config));
	// A root that holds no files says nothing about the catalog: keep it, the way
	// the cached path below only writes when it actually re-parsed or pruned
	// something.
	const previous = readCatalogComponents(catalogPath);
	if (files.length === 0 && previous !== null) return { wrote: false, components: previous };
	if (previous !== null && JSON.stringify(previous) === JSON.stringify(next)) {
		return { wrote: false, components: next };
	}

	try {
		writeCatalog(catalogPath, next);
	} catch (err) {
		console.warn(
			`[component-uniqueness] self-catalog: could not write ${catalogPath}: ${err && err.message ? err.message : err}`,
		);
		return { wrote: false, components: null };
	}

	return { wrote: true, components: next };
};

// One verdict per process per root+options: the editor re-enters the rule for every
// keystroke, so "nothing changed since the last refresh" must cost a stat walk, not
// a re-parse of every component in the repo.
const FRESH = new Map();
const FRESH_MAX = 8;

const memoKeyOf = (config) =>
	JSON.stringify([
		config.root,
		config.componentsFolder,
		config.exts,
		config.include,
		config.exclude,
		config.ignoreDirs,
		config.exportPath,
		// "off" and the default index are different caches: a run with the index
		// off must not teach the memo that the index is already written.
		config.index,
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
const stampOf = (files, catalogPath, components) => {
	let catalog;
	try {
		catalog = fs.statSync(catalogPath);
	} catch {
		return null;
	}
	if (components === null) return null;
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
	for (const component of components) if (!seen.has(component.path)) return null;
	return parts.join("|");
};

// Refresh the on-disk catalog in place. `config` is the normalized rule
// config (see config.js normalizeOptions). Returns true when the catalog was
// rewritten (or created), false when nothing changed or the refresh was
// skipped entirely.
// The canonical file list of a run: the one walk both the catalog refresh and the
// cold/ready verdict below stand on. `rel` is what the catalog stores; `file` is
// what the index knows.
const canonFilesOf = (config) => {
	const root = config.root;
	if (!root) return [];
	const shouldSkip = (abs) => isIgnored(relPosix(root, abs), [], config.exclude);
	const files = [];
	for (const relRoot of config.componentsFolder || []) {
		const dir = resolveAgainst(relRoot, root);
		if (!fs.existsSync(dir)) continue;
		for (const file of walk(dir, config.exts || DEFAULT_EXTS, config.ignoreDirs || DEFAULT_IGNORE_DIRS)) {
			if (shouldSkip(file)) continue;
			files.push({ file, rel: relPosix(root, file) });
		}
	}

	return files;
};

// What the shared index can answer for this workspace RIGHT NOW: "off" (no index for
// this run), "cold" (built for nothing — no file yet, a foreign header, no records of
// this tool's section, or another schema/tool version) or "ready". The verdict looks
// at the `component-names` section only: it is a pure function of the file list, while
// the records section is keyed by a hash of the canonical name set, which cannot be
// read without the records themselves. A READY verdict with a few stale records is not
// cold — those files are re-parsed, exactly as before.
const catalogGate = (config): Gate => {
	if (!config.root || config.cache === false) return { state: "off", file: null, cached: 0 };
	if (resolveIndexFile({ root: config.root, option: config.index }) === null) {
		return { state: "off", file: null, cached: 0 };
	}

	return sectionGate({
		root: config.root,
		option: config.index,
		name: SECTION_NAMES,
		v: SECTION_VERSION,
		tool: fingerprintFor(config),
		files: () => canonFilesOf(config).map((entry) => entry.file),
		scope: JSON.stringify([config.componentsFolder, config.exts, config.ignoreDirs, config.exclude]),
	});
};

// Ask for ONE detached background warm of the shared index for this workspace. The
// script is the workspace's own (`pnpm index:warm`'s entry point): it reads the rule
// options from `packages/eslint/products.js`, so the facts it builds are the facts
// this rule is looking for. A missing script or a warm already running is not an
// error here — the rule's answer for this pull is "not built" either way.
const requestWarmFor = (config): void => {
	if (!config.root || config.warmIndex === false) return;
	requestWarm({ root: config.root, script: path.join(config.root, "scripts", "index-warm.mjs"), label: "workspace" });
};

const refreshCatalog = (config, { budgetMs = 30000 } = {}) => {
	let wrote = false;
	const root = config.root;
	if (!root) return false;
	const folders = config.componentsFolder || [];
	if (folders.length === 0) return false;
	const catalogPath = path.isAbsolute(config.exportPath) ? config.exportPath : path.join(root, config.exportPath);

	const files = canonFilesOf(config);
	const memoKey = memoKeyOf(config);
	const stamp = stampOf(files, catalogPath, readCatalogComponents(catalogPath));
	if (stamp !== null && FRESH.get(memoKey) === stamp) return false;

	// The shared index, when it is on, holds the same per-file facts the cache
	// below does — see refreshFromIndex. `indexPath: "off"` keeps this file's
	// original behaviour, byte for byte.
	if (resolveIndexFile({ root, option: config.index }) !== null) {
		const indexed = refreshFromIndex(config, files, catalogPath);
		remember(memoKey, stampOf(files, catalogPath, indexed.components));
		return indexed.wrote;
	}
	const cachePath = cachePathFor(root);
	const started = Date.now();
	const cache = readCache(cachePath);
	const bucket = (cache.files = cache.files || {});

	// Pass 1: re-parse changed files with canonNames=null to recover names.
	let reparsed = 0;
	let pruned = 0;
	let budgetHit = false;
	for (const { file, rel } of files) {
		let stat;
		try {
			stat = fs.statSync(file);
		} catch {
			continue;
		}
		const prev = bucket[rel];
		if (prev && prev.mtimeMs === stat.mtimeMs && prev.size === stat.size) continue;
		if (Date.now() - started > budgetMs) {
			budgetHit = true;
			break;
		}
		try {
			const recs = parseComponents([{ file, rel }], null, config);
			bucket[rel] = { mtimeMs: stat.mtimeMs, size: stat.size, names: recs.map((c) => c.name), finalRecords: null };
			reparsed += 1;
		} catch (err) {
			// Keep the previous records for a file that fails to parse — a
			// transient error must not silently drop half the catalog.
			if (prev) bucket[rel] = prev;
			else bucket[rel] = { mtimeMs: stat.mtimeMs, size: stat.size, names: [], finalRecords: [] };
		}
	}
	for (const rel of Object.keys(bucket)) {
		if (!files.some((f) => f.rel === rel)) {
			delete bucket[rel];
			pruned += 1;
		}
	}

	// Pass 2: final records, rebuilt for every file when the global name set
	// changed (a component was added/renamed/removed), otherwise only for
	// files that were reparsed in pass 1.
	const allNames = new Set();
	for (const { rel } of files) for (const n of (bucket[rel] || {}).names || []) allNames.add(n);
	const canonNames = allNames;
	const newSig = JSON.stringify([...allNames].sort());
	const sigChanged = cache.componentsSig !== newSig;
	for (const { file, rel } of files) {
		const b = bucket[rel];
		if (!b) continue;
		if (!sigChanged && b.finalRecords) continue;
		if (Date.now() - started > budgetMs) {
			budgetHit = true;
			break;
		}
		b.finalRecords = parseComponents([{ file, rel }], canonNames, config);
	}
	cache.componentsSig = newSig;

	const final = files.flatMap(({ rel }) => (bucket[rel] && bucket[rel].finalRecords) || []);

	if (reparsed > 0 || pruned > 0 || !fs.existsSync(catalogPath)) {
		try {
			writeCatalog(catalogPath, dedupeAndSort(final));
			wrote = true;
		} catch (err) {
			console.warn(
				`[component-uniqueness] self-catalog: could not write ${catalogPath}: ${err && err.message ? err.message : err}`,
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

	if (budgetHit) console.warn("[component-uniqueness] self-catalog: budget exhausted, catalog may be partially stale");
	// A partial (budget-capped) catalog must not be remembered as fresh.
	remember(memoKey, budgetHit ? null : stampOf(files, catalogPath, dedupeAndSort(final)));
	return wrote;
};

export { canonFilesOf, catalogGate, refreshCatalog, requestWarmFor };
