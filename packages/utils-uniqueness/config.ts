"use strict";

import * as fs from "node:fs";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import { minimatch } from "minimatch";
import { findRepoRoot } from "@md-code/utils/node/files";
import { canonicalRoot } from "@md-code/utils/node/index-cache";

import { notice } from "./report/notices";
import { render } from "./report/errorTypes/codes";
import {
	DEFAULT_EXTS,
	DEFAULT_IGNORE_DIRS,
	DEFAULT_ROOT_MARKERS,
	DEFAULT_TEST_EXCLUDES,
	RULE_NAME,
	RULE_SHORT,
	FLAT_CANDIDATES,
	LEGACY_CANDIDATES,
	THRESHOLD_KEY_MEANINGS,
	CODE,
} from "./constants";
// "out" is the default VS Code extension build dir (vsce pack / F5); "coverage"
// is the standard test-output dir. The walker does not read .gitignore, so
// common build-artifact names must be listed here explicitly.

// Test files are not production utils: scanning them recommends "extract to
// shared util" for test helpers (seedPatient ×3, row ×3, …) — pure noise in
// every report. Excluded by default, always: the defaults are prepended to
// any consumer-provided exclude list, so they cannot be turned off without a
// code change.
//
// Storybook files (*.stories.tsx) are demo/prototype code: full of play()
// functions, inline render callbacks and one-liner filters that match
// canonical utils at 0.70–0.72 — hundreds of noise rows in every report.
// Same treatment as tests.
//
// Files inside an `e2e/` directory are end-to-end test code regardless of
// their filename (e.g. `core/e2e/coverage.ts` is not named *.e2e.*). Excluded
// like other test code.

// The tool can live in its OWN git repo (a nested .git), so walking up from the
// cwd finds the tool's root, not the consumer project's. When a config file is
// loaded, that file sits in the consumer's tree — anchor on its directory first,
// then fall back to the cwd. An explicit --repo-root always wins.
const pickRepoRoot = ({
	cwd,
	configSource = null,
	explicitRepoRoot = null,
	rootMarkers = DEFAULT_ROOT_MARKERS,
}: any = {}) => {
	if (explicitRepoRoot) return path.resolve(cwd, explicitRepoRoot);
	const anchors = [];
	if (configSource) anchors.push(path.dirname(path.resolve(configSource)));
	anchors.push(cwd);
	for (const anchor of anchors) {
		const found = findRepoRoot(anchor, rootMarkers);
		if (found) return found;
	}
	return cwd;
};

const normalizeFolders = (folders) => {
	return (folders || []).map((f) => {
		const raw = f && typeof f === "object" ? f.path : f;
		let s = String(raw).trim().split(path.sep).join("/");
		while (s.startsWith("./")) s = s.slice(2);
		if (!s.endsWith("/")) s += "/";
		return s;
	});
};

// A config threshold key is either a valid severity tier or a hard error. There
// is no guessing and no migration: an unknown/old key fails the run with the
// full list of ACCEPTED keys and what each one means.
const assertThresholdKeys = (thresholds) => {
	if (thresholds === undefined || thresholds === null) return;
	if (typeof thresholds !== "object" || Array.isArray(thresholds)) {
		throw new Error("[utils-uniqueness] `thresholds` must be an object like { error: 0.75, warn: 0.65 }");
	}
	const unknown = Object.keys(thresholds).filter(
		(key) => !Object.prototype.hasOwnProperty.call(THRESHOLD_KEY_MEANINGS, key),
	);
	if (unknown.length === 0) return;
	const available = Object.entries(THRESHOLD_KEY_MEANINGS)
		.map(([key, meaning]) => `  ${key}: ${meaning}`)
		.join("\n");
	throw new Error(
		`[utils-uniqueness] unknown thresholds key(s): ${unknown.join(", ")}.\n` +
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
		// Where the project's TypeScript lives. Types are read from the checker
		// (`paths`, `baseUrl`, module resolution), so a program built without this
		// reads every aliased import as `any` and two identical signatures stop
		// looking identical. Resolved against `root`; discovery from the nearest
		// tsconfig is the fallback when it is not given.
		tsconfig: o.tsconfig ? path.resolve(root, String(o.tsconfig)) : null,
		registry: o.registry || null,
		registryPath: o.registryPath || "reports/utils-registry.json",
		catalog: o.catalog || null,
		// `exportPath` is THE name for "where this rule writes its catalog",
		// shared by every rule in the family; `catalogPath` is its old name.
		exportPath: o.exportPath || o.catalogPath || "reports/utils-catalog.json",
		// The overview page this rule writes when the run asks for one
		// (`pnpm lint:overview` turns it on for the whole workspace). `null` —
		// the plain `pnpm lint` case — means no page, no report layer loaded.
		overviewPath: typeof o.overviewPath === "string" && o.overviewPath.length > 0 ? o.overviewPath : null,
		parts: o.parts === true,
		weights: o.weights && typeof o.weights === "object" ? o.weights : null,
		// The evidence arithmetic LIMITS (see `constants.EVIDENCE_LIMITS`): overridable
		// the same way `weights.evidence` is, and handed to the matchers unchanged.
		limits: o.limits && typeof o.limits === "object" ? o.limits : null,
		thresholds: o.thresholds && typeof o.thresholds === "object" ? o.thresholds : null,
		utilsFolder: normalizeFolders(o.utilsFolder || []),
		include: o.include || [],
		exclude: [...DEFAULT_TEST_EXCLUDES, ...(o.exclude || [])],
		exts: o.exts || DEFAULT_EXTS,
		ignoreDirs: o.ignoreDirs ? [...new Set([...DEFAULT_IGNORE_DIRS, ...o.ignoreDirs])] : DEFAULT_IGNORE_DIRS,
		rootMarkers,
		proposeUtils: o.proposeUtils === true,
		compareAll: o.compareAll === true,
		proposeFromLib: o.proposeFromLib === true,
		cache: o.cache !== false,
		// Whether a rule that finds the shared index cold may ask for a background
		// warm of the workspace (`requestWarm`). On by default: without it a cold
		// workspace stays cold until somebody runs the script by hand.
		warmIndex: o.warmIndex !== false,
		// The shared file index the per-file facts come from. `null` — the default —
		// is `<root>/.turbo/md-code/file-index.jsonl`; `"off"` parses every file on
		// every run, exactly as before.
		index: o.indexPath === undefined ? null : o.indexPath,
	};
};

const inUtilsFolder = (relPath, utilsFolder) => {
	return utilsFolder.some((d) => relPath.startsWith(d));
};

const layerOf = (relPath, utilsFolder) => {
	return utilsFolder.findIndex((d) => relPath.startsWith(d));
};

const canSeeCanon = (appPath, canonPath, utilsFolder, compareAll = false) => {
	// compareAll mode: every file sees every canon in the catalog, so a
	// single-layer utilsFolder (all files in layer 0) still flags duplicates.
	if (compareAll) return true;
	const appLayer = layerOf(appPath, utilsFolder);

	return appLayer < 0 || layerOf(canonPath, utilsFolder) < appLayer;
};

const inCanonicalDir = (relPath, dirs) => {
	return dirs.some((d) => relPath === d || relPath.startsWith(d + "/"));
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

const pickOptions = (v) => {
	if (v === undefined || v === null) return null;
	if (Array.isArray(v)) return v[1] && typeof v[1] === "object" ? v[1] : {};
	if (typeof v === "object") return v;
	return {};
};

const isRuleKey = (key) =>
	typeof key === "string" &&
	(key === RULE_NAME || key === RULE_SHORT || key === "utils-uniqueness" || key.endsWith("/utils-uniqueness"));

const ruleValue = (rules) => {
	for (const [key, v] of Object.entries(rules)) {
		if (!isRuleKey(key)) continue;
		if (v === undefined || v === null) continue;
		return v;
	}
	return null;
};

const pluginRuleValue = (plugins) => {
	for (const plugin of Object.values(plugins || {}) as any[]) {
		if (!plugin || typeof plugin !== "object") continue;
		const v = ruleValue(plugin.rules || {});
		if (v !== null && v !== undefined) return v;
	}
	return null;
};

const loadFlatOptions = async (file) => {
	const mod = await loadModule(file);
	const list = mod && mod.default !== undefined ? mod.default : mod;
	if (!Array.isArray(list)) return null;
	for (const entry of list) {
		if (!entry || typeof entry !== "object") continue;
		const v = (entry.rules && ruleValue(entry.rules)) || (entry.plugins && pluginRuleValue(entry.plugins)) || null;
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
		const mod = await loadModule(file);
		const list = mod && mod.default !== undefined ? mod.default : mod;
		if (Array.isArray(list)) {
			const opts = await loadFlatOptions(file);
			return opts ? { options: opts, source: file } : null;
		}
		const opts = pickOptions(ruleValue((mod && mod.rules) || {}) || mod);
		return opts ? { options: opts, source: file } : null;
	}

	const candidates = [...FLAT_CANDIDATES, ...LEGACY_CANDIDATES];
	for (const name of candidates) {
		const file = path.join(dir, name);
		if (!fs.existsSync(file)) continue;
		try {
			const opts = LEGACY_CANDIDATES.includes(name) ? await loadLegacyOptions(file) : await loadFlatOptions(file);
			if (opts) return { options: opts, source: file };
		} catch {
			continue;
		}
	}
	return null;
};

const loadJson = (file) => {
	// Process-level memo keyed by path + mtime + size: the ESLint rule loads the
	// catalog on EVERY linted file, and JSON.parse of a large catalog per file
	// dominated the per-save cost. A rewritten catalog (refreshCatalog) changes
	// mtime/size, so the stale entry is never served.
	try {
		const stat = fs.statSync(file);
		const hit = jsonCache.get(file);
		if (hit && hit.mtimeMs === stat.mtimeMs && hit.size === stat.size) return hit.value;
		const value = JSON.parse(fs.readFileSync(file, "utf8"));
		jsonCache.set(file, { mtimeMs: stat.mtimeMs, size: stat.size, value });
		return value;
	} catch {
		notice(render(CODE.ConfigUnreadable, { path: file }));
		return null;
	}
};

// `path → { mtimeMs, size, value }` — see loadJson.
const jsonCache = new Map();

// Both the registry and the catalog are "an explicit file, else a default path
// resolved against the repo root, else nothing". One loader, two callers — the
// resolution rule lives here once.
const loadOptionalJson = (explicit, defaultPath, root) => {
	if (explicit) return loadJson(explicit);
	if (defaultPath) {
		const file = path.isAbsolute(defaultPath) ? defaultPath : path.join(root, defaultPath);
		if (fs.existsSync(file)) return loadJson(file);
	}
	return null;
};

const loadRegistry = (config) => loadOptionalJson(config.registry, config.registryPath, config.root);

const loadCatalog = (config) => loadOptionalJson(config.catalog, config.exportPath, config.root);

export {
	RULE_NAME,
	RULE_SHORT,
	DEFAULT_EXTS,
	DEFAULT_IGNORE_DIRS,
	DEFAULT_ROOT_MARKERS,
	findRepoRoot,
	pickRepoRoot,
	normalizeFolders,
	normalizeOptions,
	inUtilsFolder,
	canSeeCanon,
	inCanonicalDir,
	isIgnored,
	loadRuleOptions,
	loadRegistry,
	loadCatalog,
	loadJson,
};
