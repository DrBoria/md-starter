"use strict";

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as crypto from "node:crypto";

import { resolveIndexFile, sectionGate } from "@md-code/utils/node/index-cache";
import type { Gate } from "@md-code/utils/node/index-cache";
import { requestWarm } from "@md-code/utils/node/index-warm";

import { isIgnored } from "./config";
import { collectFiles, parseUtils } from "./main";
import { factsFor, fingerprintFor, SECTION_NAME, SECTION_VERSION } from "./index-facts";
import { slimRecord, dedupeAndSort, writeCatalog } from "./utils";
import { warn } from "./report/output";
import { render } from "./report/errorTypes/codes";
import { CODE } from "./constants";

// Self-maintained catalog: the rule keeps its own catalog fresh by walking the
// configured roots on every lint and re-parsing only the files whose
// mtime+size changed since the last refresh (per-file cache in os.tmpdir()).
// This is the "cache WHAT to compare against" part — the file being linted is
// always judged from its live editor buffer by the rule itself, so the disk
// catalog only ever supplies the OTHER files.
//
// Budget guard: the refresh is capped at `budgetMs`; past it the partial
// catalog is written as-is (better a slightly stale catalog than a frozen
// editor). The per-file cache makes the fast path ~0ms and a single changed
// file ~100-300ms.

const cachePathFor = (root, ruleName) => {
	const key = crypto.createHash("md5").update(path.resolve(root)).digest("hex");
	return path.join(os.tmpdir(), ".md-code-cache", `${ruleName}-${key}.json`);
};

const readCache = (cachePath) => {
	try {
		const parsed = JSON.parse(fs.readFileSync(cachePath, "utf8"));
		return parsed && typeof parsed === "object" && parsed.files ? parsed : { files: {} };
	} catch {
		return { files: {} };
	}
};

const readCatalogUtils = (catalogPath) => {
	try {
		const parsed = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
		return parsed && Array.isArray(parsed.utils) ? parsed.utils : null;
	} catch {
		return null;
	}
};

// One verdict per process per root+options. The editor re-enters the rule for every
// keystroke, and "nothing changed since the last refresh" has to cost a stat walk —
// opening the shared index is ~2 s and ~1 GB of RSS on this repo, so it may only
// happen when the sources really moved.
const FRESH = new Map();
const FRESH_MAX = 8;

const memoKeyOf = (config) =>
	JSON.stringify([
		config.root,
		config.utilsFolder,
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
// that is gone. An equal stamp means there is nothing to refresh — the common case
// between two keystrokes.
const stampOf = (files, catalogPath, records) => {
	let catalog;
	try {
		catalog = fs.statSync(catalogPath);
	} catch {
		return null;
	}
	if (records === null) return null;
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
	for (const record of records) if (!seen.has(record.path)) return null;
	return parts.join("|");
};

// The same refresh, with the per-file facts read from the SHARED FILE INDEX
// instead of the temp-file cache: one freshness test per file (the index's own
// mtime+size, then its content hash), one catalog rewrite when the record set
// differs. A file the parser fails on keeps its previous catalog records, the way
// the cached path above keeps them.
const refreshFromIndex = (config, files, catalogPath) => {
	const root = config.root;
	if (!root) return { wrote: false, records: null };
	const batch = factsFor(files, config);
	if (batch && batch.warning) warn(batch.warning);

	const records = dedupeAndSort(parseUtils(files, config).map((u) => slimRecord(u, root)));
	const previous = readCatalogUtils(catalogPath);
	if (batch && batch.failures.size > 0 && previous) {
		for (const record of previous) if (batch.failures.has(record.path)) records.push(record);
	}
	const next = dedupeAndSort(records);
	// A root that holds no files says nothing about the catalog: keep it, the way the
	// cached path below only writes when it actually re-parsed or pruned something.
	if (files.length === 0 && previous !== null) return { wrote: false, records: previous };
	if (previous !== null && JSON.stringify(previous) === JSON.stringify(next)) return { wrote: false, records: next };

	try {
		writeCatalog(catalogPath, next);
	} catch (err) {
		warn(render(CODE.CatalogWriteFailed, { path: catalogPath, reason: err && err.message ? err.message : err }));
		return { wrote: false, records: null };
	}

	return { wrote: true, records: next };
};

// Refresh the on-disk catalog in place. Returns true when the catalog was
// rewritten (or created), false when nothing changed or the refresh was
// skipped entirely.
const refreshCatalog = (config, { budgetMs = 30000 } = {}) => {
	let wrote = false;
	const root = config.root;
	if (!root) return false;
	const catalogPath = path.isAbsolute(config.exportPath) ? config.exportPath : path.join(root, config.exportPath);
	const { files } = collectFiles(
		config.utilsFolder,
		root,
		(abs) => isIgnored(abs.split(path.sep).join("/"), [], config.exclude),
		config.exts,
		config.ignoreDirs,
	);
	const memoKey = memoKeyOf(config);
	const stamp = stampOf(files, catalogPath, readCatalogUtils(catalogPath));
	if (stamp !== null && FRESH.get(memoKey) === stamp) return false;

	// A shared index is configured (the default): it is the per-file cache, and the
	// temp-file one below is the path for `index: "off"`.
	if (resolveIndexFile({ root, option: config.index }) !== null) {
		const indexed = refreshFromIndex(config, files, catalogPath);
		remember(memoKey, stampOf(files, catalogPath, indexed.records));
		return indexed.wrote;
	}
	const cachePath = cachePathFor(root, "utils");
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
			const records = parseUtils([{ file, rel }], config).map((u) => slimRecord(u, root));
			cache.files[rel] = { mtimeMs: stat.mtimeMs, size: stat.size, records };
			changed += 1;
		} catch (err) {
			// Keep the previous records for a file that fails to parse — a
			// transient error must not silently drop half the catalog.
			if (prev) cache.files[rel] = prev;
			else cache.files[rel] = { mtimeMs: stat.mtimeMs, size: stat.size, records: [] };
		}
	}
	for (const rel of Object.keys(cache.files)) {
		if (!seen.has(rel)) {
			delete cache.files[rel];
			pruned += 1;
		}
	}

	const records = dedupeAndSort(Object.values(cache.files).flatMap((b: any) => b.records));
	if (changed > 0 || pruned > 0 || !fs.existsSync(catalogPath)) {
		try {
			writeCatalog(catalogPath, records);
			wrote = true;
		} catch (err) {
			warn(render(CODE.CatalogWriteFailed, { path: catalogPath, reason: err && err.message ? err.message : err }));
			return false;
		}
	}
	// A partial (budget-capped) catalog must not be remembered as fresh: the next
	// call has to finish the walk any source already shortened.
	remember(memoKey, budgetHit ? null : stampOf(files, catalogPath, records));

	try {
		fs.mkdirSync(path.dirname(cachePath), { recursive: true });
		fs.writeFileSync(cachePath, JSON.stringify(cache), "utf8");
	} catch {
		// Cache write failure is non-fatal: the catalog is already written,
		// the next lint simply re-parses more files.
	}

	if (budgetHit) warn(render(CODE.CatalogBudget));
	return wrote;
};

// THE COLD CHECK — can this workspace be checked from the shared index right now?
//
// A rule inside an editor may not build the corpus: on a fresh clone that walk plus
// the parse happened in the ESLint server and cost tens of seconds and gigabytes of
// RSS. `sectionGate` answers without touching a source file (it stats the index and
// its own seal), and `cold` means the rule reports the file as unchecked instead.
//
// The file list is the one `refreshCatalog` walks, built lazily: a workspace that is
// cold pays the walk once anyway to learn that, and an editor re-entering the rule on
// every keystroke gets the cached verdict (`sectionGate` memoises on the index seal).
// `cache: false` is not gated: that run maintains the catalog elsewhere and never
// reads the index at all.
const canonFilesOf = (config) =>
	collectFiles(
		config.utilsFolder,
		config.root,
		(abs) => isIgnored(abs.split(path.sep).join("/"), [], config.exclude),
		config.exts,
		config.ignoreDirs,
	).files;

const catalogGate = (config): Gate => {
	if (!config.root || resolveIndexFile({ root: config.root, option: config.index }) === null || config.cache === false) {
		// Old behaviour, unchanged: no index configured means parse inline, and a
		// `cache: false` run reads only the catalog on disk.
		return { state: "off", file: null, cached: 0 };
	}

	return sectionGate({
		root: config.root,
		option: config.index,
		name: SECTION_NAME,
		v: SECTION_VERSION,
		tool: fingerprintFor(config),
		files: () => canonFilesOf(config).map((entry) => entry.file),
		// A second scope must not read the first scope's verdict.
		scope: JSON.stringify([config.utilsFolder, config.exts, config.exclude, config.ignoreDirs]),
	});
};

// Asks for the one background warm of this workspace. `requestWarm` is the guard
// (one spawn per process, one run per workspace, a lock file), so a rule may ask on
// every cold file; `warmIndex: false` is the documented way out.
const requestWarmFor = (config) => {
	if (config.warmIndex === false) return;
	requestWarm({
		root: config.root,
		script: path.join(config.root, "scripts", "index-warm.mjs"),
		// One warm per WORKSPACE, shared with the other rules and with `pnpm index:warm`.
		label: "workspace",
	});
};

export { catalogGate, refreshCatalog, requestWarmFor };
