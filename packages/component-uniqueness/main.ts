#!/usr/bin/env node
"use strict";

import * as fs from "node:fs";
import * as path from "node:path";
import { createRequire } from "node:module";

// The overview bundle is loaded lazily so the ESLint rule never touches esbuild;
// `createRequire` keeps it out of the module's import graph.
const lazyRequire = createRequire(__filename);

import {
	findRepoRoot,
	isIgnored,
	inComponentsFolder,
	canSeeCanon,
	DEFAULT_EXTS,
	DEFAULT_IGNORE_DIRS,
	loadRuleOptions,
	normalizeOptions,
	loadRegistry,
	loadCatalog,
} from "./config";
import { walk, writeCatalog } from "./utils";
import {
	parseComponents as parseComponentsViaEntrypoint,
	parseElements as parseElementsViaEntrypoint,
	parseParts as parsePartsViaEntrypoint,
} from "./playgrounds/framework.js";
import { buildCandidate, buildElementCandidate } from "./normalize/candidate.js";
import { tagAffinity } from "./normalize/dom.js";
import { matchSignals } from "./matcher";
import { getFrameworkMatcher } from "./matcher/framework";
import { decide, bestOf } from "./decision-maker";
import * as dropUsages from "./filter/usages";
import * as dropChildElement from "./filter/child-element";
import * as dropNoStructure from "./filter/no-structure";
import * as dropSameImport from "./filter/same-import";
import { findMissingComponents } from "./filter/missing-component";
import { namesSig, pruneFacts, sectionFor, SECTION_NAMES, SECTION_RECORDS } from "./index-facts";
import { canonicalRoot, compactIndex } from "@md-code/utils/node/index-cache";
import type { Json } from "@md-code/utils/node/index-cache";
import { renderComponentReport } from "./report";
import * as log from "./logger";

const FILTERS = [dropUsages, dropChildElement, dropNoStructure, dropSameImport];
const frameworkMatcher = getFrameworkMatcher("react");

const treeSummary = (tree) => {
	if (!tree) return null;
	const walk = (n) => {
		const kids = (n.children || []).map(walk);
		return { tag: n.tag, css: n.css ? Object.keys(n.css).length : 0, children: kids };
	};
	return walk(tree);
};

const candidateSummary = (c, role) => ({
	role,
	name: c.name,
	path: c.path,
	rootTags: c.rootTags,
	tree: treeSummary(c.tree),
	domTree: treeSummary(c.dom && c.dom.tree),
	framework: c.framework
		? { props: c.framework.props, events: c.framework.events, names: c.framework.names, open: c.framework.open }
		: null,
	a11y: c.a11y,
});

const fail = (message) => {
	console.error(`[component-uniqueness] ${message}`);
	process.exit(1);
};

const parseArgs = (argv) => {
	const cfg = {
		roots: null,
		out: null,
		registry: null,
		repoRoot: null,
		check: false,
		indexOnly: false,
		report: null,
		overview: null,
		appRoots: null,
		files: null,
		ignoreDirs: null,
		verbose: false,
		include: null,
		log: null,
		minCluster: 3,
		thresholds: null,
		rawHtml: false,
		parts: false,
		index: null,
		noConfig: false,
		configFile: null,
	};
	for (let i = 0; i < argv.length; i += 1) {
		const a = argv[i];
		if (a === "--check") {
			cfg.check = true;
		} else if (a === "--index-only") {
			// Write this tool's sections of the shared index and its catalog, then stop:
			// no matching, no reports. That is what a warm run is for.
			cfg.indexOnly = true;
		} else if (a === "--report") {
			const next = argv[i + 1];
			if (next && !next.startsWith("--")) {
				cfg.report = argv[++i];
			} else {
				cfg.report = "reports/component-duplicates-components.md";
			}
		} else if (a === "--overview") {
			const next = argv[i + 1];
			cfg.overview = next && !next.startsWith("--") ? argv[++i] : "reports/component-overview.html";
		} else if (a === "--roots") {
			if (!argv[i + 1]) fail("--roots requires a value (colon-separated list of directories)");
			cfg.roots = argv[++i].split(":").filter(Boolean);
		} else if (a === "--out") {
			if (!argv[i + 1]) fail("--out requires a value");
			cfg.out = argv[++i];
		} else if (a === "--registry") {
			if (!argv[i + 1]) fail("--registry requires a value");
			cfg.registry = argv[++i];
		} else if (a === "--repo-root") {
			if (!argv[i + 1]) fail("--repo-root requires a value");
			cfg.repoRoot = argv[++i];
		} else if (a === "--app-roots") {
			if (!argv[i + 1]) fail("--app-roots requires a value (colon-separated list of directories)");
			cfg.appRoots = argv[++i].split(":").filter(Boolean);
		} else if (a === "--files") {
			if (!argv[i + 1]) fail("--files requires a value (colon-separated list of files)");
			cfg.files = argv[++i].split(":").filter(Boolean);
		} else if (a === "--ignore-dirs") {
			if (!argv[i + 1]) fail("--ignore-dirs requires a value (colon-separated list of directory names)");
			cfg.ignoreDirs = argv[++i].split(":").filter(Boolean);
		} else if (a === "--raw-html") {
			cfg.rawHtml = true;
		} else if (a === "--index") {
			if (!argv[i + 1]) fail("--index requires a value (path to the shared file index, or `off` to parse every file)");
			cfg.index = argv[++i];
		} else if (a === "--parts") {
			cfg.parts = true;
		} else if (a === "--verbose") {
			cfg.verbose = true;
		} else if (a === "--include") {
			if (!argv[i + 1]) fail("--include requires a value (colon-separated list of file globs, e.g. a.tsx:b.tsx)");
			cfg.include = argv[++i].split(":").filter(Boolean);
		} else if (a === "--log") {
			if (!argv[i + 1]) fail("--log requires a value (path to the stage log file)");
			cfg.log = argv[++i];
		} else if (a === "--thresholds") {
			if (!argv[i + 1]) fail("--thresholds requires a value (error:warn, e.g. 0.5:0.2)");
			const [err, warnT] = argv[++i].split(":").map((s) => Number.parseFloat(s));
			if (!Number.isFinite(err) || !Number.isFinite(warnT))
				fail("--thresholds must be two numbers separated by a colon (error:warn)");
			cfg.thresholds = { error: err, warn: warnT };
		} else if (a === "--min-cluster") {
			if (!argv[i + 1])
				fail(
					"--min-cluster requires a value (min app components matching one canonical to flag it as a missing component)",
				);
			const n = Number.parseInt(argv[i + 1], 10);
			if (!Number.isFinite(n) || n < 2) fail("--min-cluster must be an integer >= 2");
			cfg.minCluster = n;
			i += 1;
		} else if (a === "--no-config") {
			// Nothing from a config file: the command line describes the whole run.
			cfg.noConfig = true;
		} else if (a === "--config") {
			if (!argv[i + 1]) fail("--config requires a value (path to an eslint.config.js or a standalone options file)");
			cfg.configFile = argv[++i];
		} else if (a === "--help" || a === "-h") {
			console.log(
				"Usage: component-uniqueness [--roots a:b] [--out file] [--registry file] [--repo-root dir] [--check] [--report [file.md]] [--app-roots a:b] [--files a.tsx:b.tsx] [--ignore-dirs a:b] [--include a.tsx:b.tsx] [--thresholds error:warn] [--raw-html] [--parts] [--index file|off] [--index-only] [--config file] [--no-config] [--log file] [--min-cluster N] [--verbose]",
			);
			console.log(
				"Rule options (weights, thresholds, rawHtml, parts, indexPath, include, ignoreDirs) are read from the consumer's eslint.config.js (rule md-code/component-uniqueness) or md-code-component-uniqueness.config.js; --config points to a specific file, --no-config reads none of them. CLI flags override the config.",
			);
			console.log(
				"Two roots, two jobs: the rule root (the `root` option, else the nearest root marker above the config file) anchors the config's own relative paths, --repo-root anchors the flag paths. A --repo-root that disagrees with the config root is an error, and so is a roots entry that does not exist or holds no file.",
			);
			process.exit(0);
		} else {
			fail(`unknown argument: ${a} (see --help)`);
		}
	}
	return cfg;
};

const resolveAgainst = (value, repoRoot) => {
	return path.isAbsolute(value) ? value : path.resolve(repoRoot, value);
};

const relPosix = (repoRoot, abs) => {
	return path.relative(repoRoot, abs).split(path.sep).join("/");
};

const collectFiles = (roots, repoRoot, shouldSkip, skipDirs, exts, ignoreDirs) => {
	const files = [];
	let count = 0;
	for (const relRoot of roots) {
		const rootDir = resolveAgainst(relRoot, repoRoot);
		if (!fs.existsSync(rootDir)) continue;
		for (const file of walk(rootDir, exts, ignoreDirs)) {
			if (shouldSkip(file)) continue;
			if (skipDirs && [...skipDirs].some((d) => file === d || file.startsWith(d + path.sep))) continue;
			const rel = relPosix(repoRoot, file);
			count += 1;
			files.push({ file, rel });
		}
	}
	return { files, count };
};

const parseComponents = (files, canonNames, config, role = "CANONICAL") => {
	const comps = [];
	// The records of an unchanged file are read from the shared index instead of
	// being parsed again. They are the same objects this loop builds — the records
	// the catalog stores — so nothing downstream can tell the difference. Pass 1 of
	// the canonical side (`canonNames === null`) is NOT cacheable this way: its
	// records carry an empty `usesCanonical` that is only good for the names.
	const section =
		canonNames && files.length > 0
			? sectionFor<Json[]>(config, { name: SECTION_RECORDS, sig: namesSig(canonNames), files })
			: null;
	for (const { file, rel } of files) {
		const abs = path.resolve(config.root, file);
		const cached = section ? section.cached.get(abs) : undefined;
		if (cached !== undefined) {
			for (const c of cached) comps.push(c);
			continue;
		}
		let parsed;
		let source;
		const records = [];
		try {
			source = fs.readFileSync(file, "utf8");
			parsed = parseComponentsViaEntrypoint(file, canonNames, config);
		} catch (err) {
			console.warn(`[component-uniqueness] could not parse ${rel}: ${err && err.message ? err.message : err}`);
			continue;
		}
		for (const c of parsed) {
			if (log.enabled()) {
				log.stage("normalizer:before", {
					role,
					file: rel,
					name: c.name,
					tree: treeSummary(c.tree),
					rootTags: c.rootTags,
					a11y: c.a11y,
				});
			}
			const candidate = buildCandidate(c, config);
			const withPath = { ...candidate, path: rel };
			if (log.enabled()) {
				log.stage("normalizer:after", {
					role,
					file: rel,
					name: c.name,
					tree: treeSummary(c.tree),
					domTree: treeSummary(candidate.dom && candidate.dom.tree),
					framework: {
						props: candidate.framework.props,
						events: candidate.framework.events,
						names: candidate.framework.names,
						open: candidate.framework.open,
					},
				});
			}
			records.push(withPath);
			comps.push(withPath);
		}
		if (section) section.put(abs, records);
	}
	if (section) {
		const written = section.finish();
		if (written.warning) console.warn(`[component-uniqueness] ${written.warning}`);
	}
	return comps;
};

// Pass 1 of the canonical side: only the component NAMES are needed, and they are
// independent of the canonical name set, so they get their own section — a run
// over an unchanged tree parses nothing at all.
const canonNamesOf = (files, config): Set<string> => {
	const section = files.length > 0 ? sectionFor<string[]>(config, { name: SECTION_NAMES, files }) : null;
	const names = new Set<string>();
	for (const { file, rel } of files) {
		const abs = path.resolve(config.root, file);
		const cached = section ? section.cached.get(abs) : undefined;
		if (cached !== undefined) {
			for (const name of cached) names.add(name);
			continue;
		}
		let parsed;
		try {
			parsed = parseComponentsViaEntrypoint(file, null, config);
		} catch (err) {
			console.warn(`[component-uniqueness] could not parse ${rel}: ${err && err.message ? err.message : err}`);
			continue;
		}
		const declared = parsed.map((c) => c.name);
		for (const name of declared) names.add(name);
		if (section) section.put(abs, declared);
	}
	if (section) {
		const written = section.finish();
		if (written.warning) console.warn(`[component-uniqueness] ${written.warning}`);
	}
	return names;
};

const matchPairs = (appComponents, canonComponents, config) => {
	const canonNames = [...new Set(canonComponents.map((c) => c.name))];
	const matches = [];
	for (const app of appComponents) {
		for (const canon of canonComponents) {
			if (canon.path === app.path && canon.name === app.name) continue;
			if (!canSeeCanon(app.path, canon.path, config.componentsFolder, config.compareAll)) continue;
			if (log.enabled()) {
				log.stage("matcher:before", {
					app: candidateSummary(app, "candidate"),
					canon: candidateSummary(canon, "canonical"),
				});
			}
			const matched = matchSignals(app, canon, {
				canonNames,
				frameworkMatcher,
				weights: config.weights,
				thresholds: config.thresholds,
			});
			if (log.enabled()) {
				log.stage("matcher:after", {
					app: { name: app.name, path: app.path },
					canon: { name: canon.name, path: canon.path },
					signals: matched.pruned ? null : matched.signals,
					pruned: matched.pruned,
				});
			}
			// Below the reporting floor for every group's best case: `decide` cannot
			// give it a tier, so the expensive structure group never runs.
			if (matched.pruned) continue;
			const signals = matched.signals;
			if (log.enabled()) {
				log.stage("decision:before", {
					app: { name: app.name, path: app.path },
					canon: { name: canon.name, path: canon.path },
					signals,
				});
			}
			const decision = decide(app, canon, { signals, weights: config.weights, thresholds: config.thresholds });
			if (log.enabled()) {
				log.stage("decision:after", {
					app: { name: app.name, path: app.path },
					canon: { name: canon.name, path: canon.path },
					confidence: decision.confidence,
					tier: decision.tier,
					isError: decision.isError,
					weights: decision.weights,
					signals: Object.fromEntries(Object.entries(decision.signals).map(([k, s]: [string, any]) => [k, s.score])),
				});
			}
			if (!decision.tier) continue;
			matches.push({ app, canon, decision, tier: decision.tier, reason: decision.reason });
		}
	}
	return matches;
};

const applyFilters = (matches) => {
	const kept = [];
	const dropped = [];
	for (const match of matches) {
		if (log.enabled()) {
			log.stage("filter:before", {
				app: { name: match.app.name, path: match.app.path },
				canon: { name: match.canon.name, path: match.canon.path },
				confidence: match.decision.confidence,
			});
		}
		let hit = null;
		for (const f of FILTERS) {
			const reason = f.test(match);
			if (reason) {
				hit = { match, filter: f.name, reason };
				break;
			}
		}
		if (hit) {
			dropped.push(hit);
			if (log.enabled())
				log.stage("filter:after", {
					app: { name: match.app.name, path: match.app.path },
					canon: { name: match.canon.name, path: match.canon.path },
					outcome: "dropped",
					filter: hit.filter,
					reason: hit.reason,
				});
		} else {
			kept.push(match);
			if (log.enabled())
				log.stage("filter:after", {
					app: { name: match.app.name, path: match.app.path },
					canon: { name: match.canon.name, path: match.canon.path },
					outcome: "kept",
					confidence: match.decision.confidence,
				});
		}
	}
	return { kept, dropped };
};

const pairKey = (match) => [match.app.name, match.canon.name].sort().join("::");

const dedupPairs = (matches) => {
	const best = new Map();
	for (const match of matches) {
		const key = pairKey(match);
		const prev = best.get(key);
		if (!prev || match.decision.confidence > prev.decision.confidence) best.set(key, match);
	}
	return [...best.values()];
};

const SIMILAR_FANOUT_CAP = 2;

const capSimilarFanout = (matches) => {
	const byApp = new Map();
	for (const m of matches) {
		if (m.decision.tier !== "warn") continue;
		if (!byApp.has(m.app.name)) byApp.set(m.app.name, []);
		byApp.get(m.app.name).push(m);
	}
	const keep = new Set(matches.filter((m) => m.decision.tier !== "warn"));
	for (const group of byApp.values()) {
		group.sort((a, b) => b.decision.confidence - a.decision.confidence || a.canon.name.localeCompare(b.canon.name));
		for (const m of group.slice(0, SIMILAR_FANOUT_CAP)) keep.add(m);
	}
	return [...keep];
};

const collectRawHtml = (appFiles, canonComponents, config, canonNames) => {
	if (!config.rawHtml) return [];
	const rows = [];
	for (const { file, rel } of appFiles) {
		if (inComponentsFolder(rel, config.componentsFolder)) continue;
		let elements;
		try {
			elements = parseElementsViaEntrypoint(file, canonNames, config);
		} catch (err) {
			console.warn(
				`[component-uniqueness] could not parse elements of ${rel}: ${err && err.message ? err.message : err}`,
			);
			continue;
		}
		for (const element of elements) {
			const candidate = buildElementCandidate(element, config);
			if (!candidate) continue;
			const best = bestOf(matchPairs([{ ...candidate, path: rel }], canonComponents, config));
			if (!best) continue;
			rows.push({
				tag: element.name,
				path: rel,
				line: element.line,
				suggestion: { component: best.canon.name, path: best.canon.path },
				confidence: best.decision.confidence,
				reason: best.decision.reason,
			});
		}
	}

	return rows;
};

const SIZE_RATIO = 3;
const MIN_PART_CANON_NODES = 1;
const sizeCache = new WeakMap();

const nodeCount = (tree) => {
	if (!tree) return 0;
	const own = tree.tag === "fragment" || tree.tag === "children" ? 0 : 1;

	return own + (tree.children || []).reduce((sum, child) => sum + nodeCount(child), 0);
};

const sizeOf = (item) => {
	if (!sizeCache.has(item)) sizeCache.set(item, nodeCount(item.tree));

	return sizeCache.get(item);
};

const tagBag = (tree, bag = new Map()) => {
	if (!tree) return bag;
	if (tree.tag !== "fragment" && tree.tag !== "children") bag.set(tree.tag, (bag.get(tree.tag) || 0) + 1);
	for (const child of tree.children || []) tagBag(child, bag);

	return bag;
};

const bagCache = new WeakMap();

const bagOf = (item) => {
	if (!bagCache.has(item)) bagCache.set(item, tagBag(item.tree));

	return bagCache.get(item);
};

const bagDice = (a, b) => {
	let shared = 0;
	let total = 0;
	for (const n of a.values()) total += n;
	for (const n of b.values()) total += n;
	for (const [tag, n] of a) shared += Math.min(n, b.get(tag) || 0);

	return total === 0 ? 0 : (2 * shared) / total;
};

const MIN_TAG_DICE = 0.5;

const rootTagMatches = (partTag, canonTag) => tagAffinity(partTag, canonTag) > 0;

const comparableCanons = (part, canonComponents) => {
	const partSize = sizeOf(part);
	const partBag = bagOf(part);

	return canonComponents.filter((canon) => {
		const size = sizeOf(canon);
		if (size < MIN_PART_CANON_NODES) return false;
		const canonBag = bagOf(canon);
		if (size === 1) {
			const tag = [...canonBag.keys()][0];

			return rootTagMatches(part.rootTag, tag) && partBag.has(tag);
		}

		return size <= partSize * SIZE_RATIO && partSize <= size * SIZE_RATIO && bagDice(partBag, canonBag) >= MIN_TAG_DICE;
	});
};

const largestParts = (found) => {
	const sorted = [...found].sort((a, b) => b.part.endLine - b.part.line - (a.part.endLine - a.part.line));
	const kept = [];
	for (const item of sorted) {
		const inside = kept.some(
			(k) =>
				k.best.canon.name === item.best.canon.name &&
				k.part.line <= item.part.line &&
				k.part.endLine >= item.part.endLine,
		);
		if (!inside) kept.push(item);
	}

	return kept.sort((a, b) => a.part.line - b.part.line);
};

const findParts = (file, rel, canonComponents, config, canonNames) => {
	let parts;
	try {
		parts = parsePartsViaEntrypoint(file, canonNames, config);
	} catch (err) {
		console.warn(`[component-uniqueness] could not parse parts of ${rel}: ${err && err.message ? err.message : err}`);

		return [];
	}
	const found = [];
	for (const part of parts) {
		const pool = comparableCanons(part, canonComponents);
		if (pool.length === 0) continue;
		const candidate = { ...buildCandidate(part, config), path: rel };
		const { kept } = applyFilters(matchPairs([candidate], pool, config));
		const ranked = [...kept].sort((a, b) => b.decision.confidence - a.decision.confidence);
		if (ranked.length === 0) continue;
		found.push({ part, best: ranked[0], alt: ranked[1] || null });
	}

	return largestParts(found);
};

const collectParts = (appFiles, canonComponents, config, canonNames) => {
	if (!config.parts) return { rows: [], candidates: [] };
	const rows = [];
	const candidates = [];
	for (const { file, rel } of appFiles) {
		for (const { part, best, alt } of findParts(file, rel, canonComponents, config, canonNames)) {
			const suggestions = [
				{
					component: best.canon.name,
					path: best.canon.path,
					line: best.canon.line ?? null,
					endLine: best.canon.endLine ?? null,
					confidence: best.decision.confidence,
					reason: best.decision.reason,
				},
			];
			if (alt)
				suggestions.push({
					component: alt.canon.name,
					path: alt.canon.path,
					line: alt.canon.line ?? null,
					endLine: alt.canon.endLine ?? null,
					confidence: alt.decision.confidence,
					reason: alt.decision.reason,
				});
			rows.push({
				owner: part.owner,
				tag: part.rootTag,
				path: rel,
				line: part.line,
				endLine: part.endLine,
				suggestions,
				engine: best.decision,
			});
			// The part IS a candidate: the report draws its snapshot and lanes from
			// the same parsed tree the decision used. It is registered under the
			// finding's left name (`owner › <tag>`) so `path#name` resolves it.
			candidates.push({ ...best.app, name: `${part.owner} › <${part.rootTag}>` });
		}
	}

	return { rows, candidates };
};

const stageLog = (enabled) => {
	const started = Date.now();

	return (label) => {
		if (!enabled) return;
		if (global.gc) global.gc();
		console.log(
			`[component-uniqueness] ${label}: ${((Date.now() - started) / 1000).toFixed(1)}s, heap ${Math.round(process.memoryUsage().heapUsed / 1048576)} MB`,
		);
	};
};

// The interactive overview (`--overview`): the same findings the markdown report
// prints, drawn side-by-side on code-diff. Required lazily so the ESLint rule
// never pulls in esbuild / React.
const writeOverviewFor = (comp, outFlag, repoRoot, config) => {
	const { collectOverviewData, writeOverview } = lazyRequire("./report/user-report");
	const data = collectOverviewData({ comp, repoRoot, config, candidates: comp.candidates ?? [] });
	const outPath = path.isAbsolute(outFlag) ? outFlag : path.resolve(repoRoot, outFlag);
	const written = writeOverview(data, outPath);
	console.log(
		`[component-uniqueness] wrote overview ${path.relative(process.cwd(), written.path)} (${data.findings.length} finding(s), ${Math.round(written.bytes / 1024)} kB)`,
	);
};

// The canonical side of a `--report` run is parsed in two passes (names first,
// then the components the names resolve) and costs ~4 s on the md-starter tree.
// `main()` has ALREADY parsed exactly these files with exactly these names to
// write the catalog, so it hands the result over instead of paying for a second
// parse. The hand-over is guarded by the file list: whenever the report collects
// a different list (another roots order, duplicate files, a partial scan) the
// canon is parsed again, byte for byte as before.
type CanonReuse = {
	files: string[];
	components: ReturnType<typeof parseComponents>;
	names: Set<string>;
};

const buildComponentReport = async (
	args,
	repoRoot,
	roots,
	shouldSkip,
	config,
	registry,
	catalogComponents,
	canonReuse: CanonReuse | null = null,
) => {
	const exts = config.exts || DEFAULT_EXTS;
	const ignoreDirs = config.ignoreDirs;
	const dedupeFiles = (files) => {
		const seen = new Set();
		const out = [];
		for (const f of files) {
			if (seen.has(f.file)) continue;
			seen.add(f.file);
			out.push(f);
		}

		return out;
	};

	const stage = stageLog(args.verbose);

	const shouldSkipCanon = (abs) => isIgnored(relPosix(repoRoot, abs), [], config.exclude);
	const canonFiles = dedupeFiles(collectFiles(roots, repoRoot, shouldSkipCanon, null, exts, ignoreDirs).files);
	const reused =
		canonReuse !== null &&
		canonReuse.files.length === canonFiles.length &&
		canonFiles.every((f, i) => f.file === canonReuse.files[i]);
	const canonNames = reused && canonReuse ? canonReuse.names : canonNamesOf(canonFiles, config);
	const uniqueCanon = reused && canonReuse ? canonReuse.components : parseComponents(canonFiles, canonNames, config);
	stage(`canonical parsed (${uniqueCanon.length})`);

	const appInclude = args.appRoots ? [] : config.include;
	const appShouldSkip = (abs) => {
		const rel = relPosix(repoRoot, abs);

		return isIgnored(rel, appInclude, config.exclude);
	};
	// --files restricts the app-side candidate scan to the given files (agent
	// stop-hooks lint only changed files); the canonical (roots) scan stays folder-based.
	const appFiles = args.files
		? (() => {
				const files = args.files
					.map((rel) => ({ file: resolveAgainst(rel, repoRoot), rel: rel.split(path.sep).join("/") }))
					.filter((f) => fs.existsSync(f.file) && fs.statSync(f.file).isFile());

				return { files, count: files.length };
			})()
		: collectFiles(args.appRoots || ["."], repoRoot, appShouldSkip, null, exts, ignoreDirs);
	const appComponents = parseComponents(appFiles.files, canonNames, config, "CANDIDATE");
	stage(`app parsed (${appComponents.length})`);

	const matches = matchPairs(appComponents, uniqueCanon, config);
	const { kept, dropped } = applyFilters(matches);
	const deduped = dedupPairs(kept);
	stage("components matched");
	const inLayer = (p) => (config.componentsFolder || []).some((d) => p.startsWith(d));
	const layerMatches = capSimilarFanout(deduped.filter((m) => inLayer(m.app.path)));
	const appMatches = deduped.filter((m) => !inLayer(m.app.path));
	const cappedAppMatches = capSimilarFanout(appMatches);
	const { clusters, remaining } = findMissingComponents(cappedAppMatches, { minCluster: args.minCluster });
	if (log.enabled()) {
		log.stage("missing-component", {
			minCluster: args.minCluster,
			clusters: clusters.map((c) => ({ name: c.name, canon: c.canon.name, apps: c.matches.map((m) => m.app.name) })),
			remaining: remaining.length,
		});
	}
	stage("missing-component clustered");
	const rawHtml = collectRawHtml(appFiles.files, uniqueCanon, config, canonNames);
	stage("raw html done");
	const parts = collectParts(appFiles.files, uniqueCanon, config, canonNames);
	stage("parts done");

	return {
		matches: [...remaining, ...layerMatches],
		dropped,
		missingClusters: clusters,
		rawHtml,
		parts: parts.rows,
		layerFolders: config.componentsFolder,
		files: appFiles.count,
		canonCount: uniqueCanon.length,
		appCount: appComponents.length,
		candidates: [...appComponents, ...uniqueCanon, ...parts.candidates],
	};
};

const main = async () => {
	const args = parseArgs(process.argv.slice(2));
	const cwd = process.cwd();

	const loaded = args.noConfig ? null : await loadRuleOptions(cwd, args.configFile);
	const configOptions = loaded ? { ...loaded.options } : {};
	if (loaded) {
		console.log(`[component-uniqueness] config from ${loaded.source}`);
	} else if (!args.configFile && !args.noConfig) {
		console.log(
			"[component-uniqueness] no rule options found in eslint.config.js / md-code-component-uniqueness.config.js; using defaults",
		);
	}
	if (args.ignoreDirs) {
		const base = Array.isArray(configOptions.ignoreDirs) ? configOptions.ignoreDirs : [];
		configOptions.ignoreDirs = [...new Set([...base, ...args.ignoreDirs])];
	}

	// The config file anchors the rule root: its directory is inside the consumer's
	// tree, while the cwd may be anywhere (an editor's ESLint server, a hook).
	const config = normalizeOptions(configOptions, loaded ? loaded.source : null);
	if (args.include) config.include = [...new Set([...(config.include || []), ...args.include])];
	if (args.thresholds) config.thresholds = { ...(config.thresholds || {}), ...args.thresholds };
	if (args.rawHtml) config.rawHtml = true;
	if (args.parts) config.parts = true;
	if (args.index !== null) config.index = args.index;
	if (args.log) log.enable(args.log);
	await lazyRequire("./playgrounds/style.js").whenReady(config);
	// Two roots, one meaning: the repo root is what the run reports in, the config
	// root is what the config's own relative paths were written against. With a
	// config loaded they must agree — a --repo-root that says otherwise silently
	// re-anchors every canon folder, which is how "0 component(s), 0 file(s)" used
	// to come out with exit 0.
	const configRoot = path.resolve(config.root || cwd);
	// Canonicalised for the same reason as `config.root`: the index is keyed by this
	// path, and `--repo-root .` from a symlinked cwd must land on the same repo.
	const repoRoot = canonicalRoot(args.repoRoot ? path.resolve(cwd, args.repoRoot) : configRoot);
	if (args.repoRoot && loaded && configRoot !== repoRoot) {
		fail(
			`--repo-root ${repoRoot} conflicts with the rule root ${configRoot} from ${loaded.source}; pass one of them`,
		);
	}

	const configRoots = (config.componentsFolder || []).map((d) => String(d).replace(/\\/g, "/").replace(/\/+$/, ""));
	const roots = args.roots || configRoots;
	if (loaded) {
		console.log(
			`[component-uniqueness] root ${relPosix(repoRoot, configRoot) || "."}; roots ${roots.join(", ") || "(none)"}; exportPath ${config.exportPath}`,
		);
		if (args.roots && args.roots.join(",") !== configRoots.join(","))
			console.log(`[component-uniqueness] --roots overrides the config roots ${configRoots.join(", ") || "(none)"}`);
	}
	const include = config.include;
	const exclude = config.exclude;
	const shouldSkip = (abs) => isIgnored(relPosix(repoRoot, abs), include, exclude);
	const exts = config.exts;
	const ignoreDirs = config.ignoreDirs;

	// --files is a partial scan (agent stop-hooks) — skip the catalog entirely
	// so a single-file scan does not clobber the folder-based catalog. Roots
	// may be empty (the catalog is only read for the canonical name set).
	if (args.files?.length) {
		const reportPath = args.report
			? path.isAbsolute(args.report)
				? args.report
				: path.resolve(process.cwd(), args.report)
			: null;
		if (reportPath || args.overview) {
			const comp = await buildComponentReport(
				args,
				repoRoot,
				roots,
				shouldSkip,
				config,
				loadRegistry(config),
				(loadCatalog(config) || {}).components || [],
			);
			if (reportPath) {
				fs.mkdirSync(path.dirname(reportPath), { recursive: true });
				fs.writeFileSync(reportPath, renderComponentReport(comp, args.verbose));
				console.log(
					`[component-uniqueness] wrote report ${reportPath} (${comp.matches.length} duplicate component(s), ${comp.files} file(s))`,
				);
			}
			if (args.overview) writeOverviewFor(comp, args.overview, repoRoot, config);
		}
		log.flush();
		return;
	}

	if (!roots || roots.length === 0) {
		fail(
			"no scan roots: pass --roots <dir1>:<dir2> or set componentsFolder in the rule options (eslint.config.js / component-uniqueness.config.js)",
		);
	}
	// A canon folder that is not there is a broken config, not "nothing to do".
	const missingRoots = roots.filter((relRoot) => {
		const abs = resolveAgainst(relRoot, repoRoot);
		return !fs.existsSync(abs) || !fs.statSync(abs).isDirectory();
	});
	if (missingRoots.length > 0)
		fail(`roots not found: ${missingRoots.join(", ")} — check componentsFolder in the rule options or pass --roots`);
	if (!config.componentsFolder || config.componentsFolder.length === 0) {
		config.componentsFolder = roots;
	}

	const outPath = resolveAgainst(args.out || config.exportPath, repoRoot);
	const registry = args.registry
		? loadRegistry({ ...config, registry: null, registryPath: args.registry })
		: loadRegistry(config);
	const catalogComponents = (loadCatalog(config) || {}).components || [];

	const shouldSkipCanon = (abs) => isIgnored(relPosix(repoRoot, abs), [], config.exclude);
	const canonFiles = collectFiles(roots, repoRoot, shouldSkipCanon, null, exts, ignoreDirs).files;
	// Same reasoning one level down: a canon folder that exists but holds no file
	// is a config error, and it is checked before the catalog is written.
	if (canonFiles.length === 0) fail(`no files found under ${roots.join(", ")} (0 file(s) scanned) — check the folder, exts and ignoreDirs`);
	const canonNames = canonNamesOf(canonFiles, config);
	const final = parseComponents(canonFiles, canonNames, config);

	// --index-only: the corpus pass above IS the job — `parseComponents` is what writes
	// this tool's sections of the shared index (both of them: the names, then the
	// records keyed by the name set), and the catalog is the other half of what a cold
	// editor needs. App-side matching, filters and the reports are skipped: a warm run
	// exists to make the next edit cheap. The index is compacted on the way out, since
	// a warm run has just rewritten stale records and the lines they replace are dead
	// weight for every reader.
	if (args.indexOnly) {
		const pruned = pruneFacts(config, canonFiles);
		if (pruned && pruned.warning) console.warn(`[component-uniqueness] ${pruned.warning}`);
		writeCatalog(outPath, final);
		const tagCount = new Set(final.map((c) => (c.rootTags || [])[0]).filter(Boolean)).size;
		console.log(
			`[component-uniqueness] index-only: wrote ${path.relative(repoRoot, outPath)} (${final.length} component(s), ${tagCount} root tag(s), ${canonFiles.length} file(s) scanned)`,
		);
		const compacted = compactIndex({ root: config.root, option: config.index });
		if (compacted && compacted.warning) console.warn(`[component-uniqueness] ${compacted.warning}`);
		else if (compacted && compacted.after < compacted.before) {
			console.log(`[component-uniqueness] index-only: compacted ${compacted.before} → ${compacted.after} bytes`);
		}
		log.flush();

		return;
	}

	if (args.check) {
		let current = null;
		try {
			current = JSON.parse(fs.readFileSync(outPath, "utf8"));
		} catch {}
		const same = current && JSON.stringify(current.components || []) === JSON.stringify(final);
		if (!same) {
			fail(
				`catalog is out of date (${final.length} component(s) expected at ${path.relative(repoRoot, outPath)}); regenerate it (node main.js)`,
			);
		}
		console.log(`[component-uniqueness] catalog up to date (${final.length} component(s))`);
		return;
	}

	// A full run is the only one that knows the whole file list, so it is the only one
	// that can tell the index which of its records describe files that are gone: a
	// moved, renamed or deleted file leaves this tool's sections behind, and the owner
	// of a section is the one that drops them (index-cache, pruneSection). Not on the
	// `--check` path above: a check reads the index, it does not write it.
	const pruned = pruneFacts(config, canonFiles);
	if (pruned && pruned.warning) console.warn(`[component-uniqueness] ${pruned.warning}`);

	writeCatalog(outPath, final);
	const tagCount = new Set(final.map((c) => (c.rootTags || [])[0]).filter(Boolean)).size;
	console.log(
		`[component-uniqueness] wrote ${path.relative(repoRoot, outPath)} (${final.length} component(s), ${tagCount} root tag(s), ${canonFiles.length} file(s) scanned)`,
	);

	if (args.report || args.overview) {
		// `final` above IS this report's canonical list (same files, same names).
		const comp = await buildComponentReport(args, repoRoot, roots, shouldSkip, config, registry, catalogComponents, {
			files: canonFiles.map((f) => f.file),
			components: final,
			names: canonNames,
		});
		if (args.report) {
			const reportPath = path.isAbsolute(args.report) ? args.report : path.resolve(process.cwd(), args.report);
			fs.mkdirSync(path.dirname(reportPath), { recursive: true });
			fs.writeFileSync(reportPath, renderComponentReport(comp, args.verbose));
			console.log(
				`[component-uniqueness] wrote report ${reportPath} (${comp.matches.length} duplicate component(s), ${comp.rawHtml.length} raw-html element(s) across ${comp.files} file(s))`,
			);
		}
		if (args.overview) writeOverviewFor(comp, args.overview, repoRoot, config);
	}
	log.flush();
};

if (require.main === module) {
	main().catch((err) => {
		fail(err && err.message ? err.message : String(err));
	});
}

export {
	buildCandidate,
	parseComponents,
	canonNamesOf,
	matchPairs,
	applyFilters,
	collectRawHtml,
	findParts,
	frameworkMatcher,
	comparableCanons,
	buildComponentReport,
};
