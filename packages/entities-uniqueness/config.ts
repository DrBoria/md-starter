"use strict";

import * as fs from "node:fs";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import { minimatch } from "minimatch";
import { findRepoRoot as findRepoRootShared } from "@md-code/utils/node/files";
import { canonicalRoot } from "@md-code/utils/node/index-cache";

import { THRESHOLD_KEY_MEANINGS } from "./constants";

// Only build artifacts and dependency trees are excluded by default — tests and
// stories are real code and must be scanned like everything else. An emitted
// `.d.ts` (one with a same-basename `.ts`/`.tsx` sibling) is skipped in
// `collectFiles`: it restates its source, not a second fact.
const DEFAULT_EXCLUDE = ["**/node_modules/**"];
const DEFAULT_EXTS = [".ts", ".tsx", ".js", ".jsx"];
// The walker does not read .gitignore, so common build-artifact names must be
// listed here explicitly ("out" is the default VS Code extension build dir).
const DEFAULT_IGNORE_DIRS = ["node_modules", "dist", "build", "out", "coverage", "storybook-static"];
const DEFAULT_ROOT_MARKERS = [".git"];

const RULE_NAME = "md-code/entities-uniqueness";
const RULE_SHORT = "md-code";

// The algorithm is shared (@md-code/utils/node/files); what stays here is this
// product's rule: a bare marker dir is not the root unless it also holds a
// package.json.
const findRepoRoot = (startDir, markers = DEFAULT_ROOT_MARKERS) =>
	findRepoRootShared(startDir, markers, { requirePackageJson: true });

const normalizeFolders = (folders) =>
	(folders || []).map((f) => {
		const raw = f && typeof f === "object" ? f.path : f;
		let s = String(raw).trim().split(path.sep).join("/");
		while (s.startsWith("./")) s = s.slice(2);
		if (!s.endsWith("/")) s += "/";

		return s;
	});

const list = (v) => (Array.isArray(v) ? v.map(String) : typeof v === "string" && v ? [v] : []);

// A config threshold key is either a valid severity tier or a hard error. There
// is no guessing and no migration: an unknown/old key fails the run with the
// full list of ACCEPTED keys and what each one means.
const assertThresholdKeys = (thresholds) => {
	if (thresholds === undefined || thresholds === null) return;
	if (typeof thresholds !== "object" || Array.isArray(thresholds)) {
		throw new Error(
			"[entities-uniqueness] `thresholds` must be an object like { error: 0.85, extract: 0.5, warn: 0.35 }",
		);
	}
	const unknown = Object.keys(thresholds).filter(
		(key) => !Object.prototype.hasOwnProperty.call(THRESHOLD_KEY_MEANINGS, key),
	);
	if (unknown.length === 0) return;
	const available = Object.entries(THRESHOLD_KEY_MEANINGS)
		.map(([key, meaning]) => `  ${key}: ${meaning}`)
		.join("\n");
	throw new Error(
		`[entities-uniqueness] unknown thresholds key(s): ${unknown.join(", ")}.\n` +
			`Available thresholds keys:\n${available}`,
	);
};

// `anchorFile` is the file this run is ABOUT: the linted file for the rule, the
// config file for the CLI. The canon root is discovered from it, never from
// process.cwd() — in the editor the cwd is wherever the ESLint server happened to
// be started, which is not the project the reported file belongs to.
const normalizeOptions = (opts, anchorFile = null) => {
	const o = opts && typeof opts === "object" ? opts : {};
	const rootMarkers = o.rootMarkers || DEFAULT_ROOT_MARKERS;
	const anchor = anchorFile ? findRepoRoot(path.dirname(path.resolve(anchorFile)), rootMarkers) : null;
	// A consumer project need not be a git checkout: the marker walk can find
	// nothing, and a rule that then resolves `path.relative(null, …)` dies on the
	// first file. cwd is the last resort — in a project it IS the root.
	// Canonicalised: the shared index is keyed by the root, and `/home/…` and
	// `/var/home/…` are two spellings of one repo (index-cache, canonicalRoot).
	const root = canonicalRoot(o.root || anchor || findRepoRoot(process.cwd(), rootMarkers) || process.cwd());
	assertThresholdKeys(o.thresholds);

	return {
		root,
		// Where the project's TypeScript lives. Property types come from the
		// checker, so a program built without `paths`/`baseUrl` reads an aliased
		// import as `any` — and an unknown type makes two different shapes look
		// identical. Resolved against `root`; the nearest tsconfig is the fallback.
		tsconfig: o.tsconfig ? path.resolve(root, String(o.tsconfig)) : null,
		// `exportPath` is THE name for "where this rule writes its catalog",
		// shared by every rule in the family; `catalogPath` is accepted as the
		// other spelling of the same option.
		exportPath: o.exportPath || o.catalogPath || "reports/entities-catalog.json",
		// The interactive HTML page, written by the rule only when a run asks for
		// one (`pnpm lint:overview`). `null` — the plain `pnpm lint` case — means
		// no page, and the report layer is never even loaded.
		overviewPath: typeof o.overviewPath === "string" && o.overviewPath.length > 0 ? o.overviewPath : null,
		weights: o.weights && typeof o.weights === "object" ? o.weights : null,
		thresholds: o.thresholds && typeof o.thresholds === "object" ? o.thresholds : null,
		// Central tuning (weights, thresholds, matcher discounts, cluster floor,
		// suggester minimums, filter thresholds). Partial overrides merge over
		// DEFAULT_TUNING per section — see tuning.js.
		tuning: o.tuning && typeof o.tuning === "object" ? o.tuning : null,
		// members that never count toward overlap (id, createdAt, ...). Configurable,
		// never invented here. Consumers may spell the list `ignoredProperties`.
		ignoredMembers: list(o.ignoredProperties).length ? list(o.ignoredProperties) : list(o.ignoredMembers),
		roots: normalizeFolders(o.roots || []),
		include: o.include || [],
		exclude: o.exclude || DEFAULT_EXCLUDE,
		requireExported: o.requireExported === true,
		exts: list(o.exts).length ? list(o.exts) : DEFAULT_EXTS,
		ignoreDirs: o.ignoreDirs ? [...new Set([...DEFAULT_IGNORE_DIRS, ...list(o.ignoreDirs)])] : DEFAULT_IGNORE_DIRS,
		rootMarkers,
		index: o.indexPath === undefined ? null : o.indexPath,
		cache: o.cache !== false,
		warmIndex: o.warmIndex !== false,
	};
};

const compileMatcher = (pattern) => {
	if (pattern instanceof RegExp) return (p) => pattern.test(p);
	if (typeof pattern !== "string" || pattern.length === 0) return null;
	if (pattern.startsWith("/") && pattern.endsWith("/") && pattern.length > 2) {
		try {
			const re = new RegExp(pattern.slice(1, -1));

			return (p) => re.test(p);
		} catch {
			return null;
		}
	}
	if (pattern.startsWith("^") && pattern.endsWith("$")) {
		try {
			const re = new RegExp(pattern);

			return (p) => re.test(p);
		} catch {
			return null;
		}
	}

	return (p) => minimatch(p, pattern);
};

const matchesPath = (m, relPath) => {
	if (m(relPath)) return true;
	const base = relPath.slice(relPath.lastIndexOf("/") + 1);

	return base !== relPath && m(base);
};

const isIgnored = (relPath, include, exclude) => {
	for (const pattern of exclude || []) {
		const m = compileMatcher(pattern);
		if (m && matchesPath(m, relPath)) return true;
	}
	if (include && include.length > 0) {
		return !include.some((pattern) => {
			const m = compileMatcher(pattern);

			return m ? matchesPath(m, relPath) : false;
		});
	}

	return false;
};

const isRuleKey = (key) =>
	typeof key === "string" &&
	(key === RULE_NAME || key === RULE_SHORT || key === "entities-uniqueness" || key.endsWith("/entities-uniqueness"));

const ruleValue = (rules) => {
	for (const [key, v] of Object.entries(rules || {})) {
		if (!isRuleKey(key)) continue;
		if (v === undefined || v === null) continue;

		return v;
	}

	return null;
};

const pickOptions = (v) => {
	if (v === undefined || v === null) return null;
	if (Array.isArray(v)) return v[1] && typeof v[1] === "object" ? v[1] : {};
	if (typeof v === "object") return v;

	return {};
};

const loadModule = (file) => {
	const src = fs.readFileSync(file, "utf8");
	if (file.endsWith(".json")) return Promise.resolve(JSON.parse(src));
	if (/^\s*(exports?\s+(default|const|let|var)|import\s)/m.test(src)) {
		return import(pathToFileURL(file).href).catch((esmErr) => {
			try {
				return require(file);
			} catch {
				throw esmErr;
			}
		});
	}

	return Promise.resolve().then(() => require(file));
};

const loadFlatOptions = async (file) => {
	const mod = await loadModule(file);
	const list2 = mod && mod.default !== undefined ? mod.default : mod;
	if (!Array.isArray(list2)) return null;
	for (const entry of list2) {
		if (!entry || typeof entry !== "object") continue;
		const v = (entry.rules && ruleValue(entry.rules)) || null;
		if (v === undefined || v === null) continue;

		return pickOptions(v);
	}

	return null;
};

const loadLegacyOptions = async (file) => {
	const mod = await loadModule(file);
	const v = ruleValue((mod && mod.rules) || {});

	return v === undefined || v === null ? null : pickOptions(v);
};

const loadRuleOptions = async (dir, explicitFile = null) => {
	if (explicitFile) {
		const file = path.isAbsolute(explicitFile) ? explicitFile : path.resolve(dir, explicitFile);
		if (!fs.existsSync(file)) return null;
		if (file.endsWith(".json")) {
			const options = pickOptions(JSON.parse(fs.readFileSync(file, "utf8")));

			return options ? { options, source: file } : null;
		}
		try {
			const isFlat = path.basename(file).startsWith("eslint.config");
			const options = isFlat ? await loadFlatOptions(file) : pickOptions(await loadModule(file));

			return options ? { options, source: file } : null;
		} catch {
			return null;
		}
	}
	let d = dir;
	for (;;) {
		const standalone = path.join(d, "md-code-entities-uniqueness.config.js");
		if (fs.existsSync(standalone)) {
			const mod = await loadModule(standalone);
			const options = mod && mod.default !== undefined ? mod.default : mod;
			if (options && typeof options === "object") return { options, source: standalone };
		}
		for (const name of ["eslint.config.js", "eslint.config.mjs", "eslint.config.cjs", "eslint.config.ts"]) {
			const file = path.join(d, name);
			if (!fs.existsSync(file)) continue;
			try {
				const options = await loadFlatOptions(file);
				if (options) return { options, source: file };
			} catch {}
		}
		for (const name of [".eslintrc.js", ".eslintrc.cjs", ".eslintrc.json"]) {
			const file = path.join(d, name);
			if (!fs.existsSync(file)) continue;
			try {
				const options = await loadLegacyOptions(file);
				if (options) return { options, source: file };
			} catch {}
		}
		const parent = path.dirname(d);
		if (parent === d) break;
		d = parent;
	}

	return null;
};

const loadCatalog = (config) => {
	const file = path.isAbsolute(config.exportPath) ? config.exportPath : path.join(config.root, config.exportPath);
	// Process-level memo keyed by path + mtime + size: the ESLint rule loads the
	// catalog on every linted file, and JSON.parse of a large catalog per file was
	// the whole per-save overhead. A rewrite changes mtime/size, invalidating it.
	try {
		const stat = fs.statSync(file);
		const hit = catalogCache.get(file);
		if (hit && hit.mtimeMs === stat.mtimeMs && hit.size === stat.size) return hit.value;
		const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
		const value = parsed && Array.isArray(parsed.entities) ? parsed : null;
		catalogCache.set(file, { mtimeMs: stat.mtimeMs, size: stat.size, value });

		return value;
	} catch {
		return null;
	}
};

// `path → { mtimeMs, size, value }` — see loadCatalog.
const catalogCache = new Map();

export {
	RULE_NAME,
	RULE_SHORT,
	DEFAULT_EXCLUDE,
	DEFAULT_EXTS,
	DEFAULT_IGNORE_DIRS,
	DEFAULT_ROOT_MARKERS,
	findRepoRoot,
	normalizeFolders,
	normalizeOptions,
	assertThresholdKeys,
	isIgnored,
	loadRuleOptions,
	loadCatalog,
};
