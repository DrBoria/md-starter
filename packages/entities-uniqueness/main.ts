#!/usr/bin/env node
"use strict";

import * as fs from "node:fs";
import * as path from "node:path";
import { createRequire } from "node:module";

// The overview bundle is loaded lazily so the ESLint rule never touches esbuild;
// `createRequire` keeps it out of the module's import graph.
const lazyRequire = createRequire(__filename);

import { findRepoRoot, isIgnored, DEFAULT_EXTS, DEFAULT_IGNORE_DIRS, loadRuleOptions, loadCatalog } from "./config";
import { walk, relPosix, writeJson } from "./utils";
import { parseAndExtract, setTsConfig } from "./normalizer";
import { normalizeEntities } from "./frameworks/entrypoint";
import { matchSignals, createComparisonCache } from "./matcher";
import { createHeritageContext } from "./matcher/heritage";
import {
	blocksFor,
	pairCounts,
	aliasPairs,
	identityBound,
	needsExactLook,
	blendBound,
	nameUpperBound,
	WARN_CUT,
} from "./matcher/blocking";
import * as nameSignal from "./matcher/name";
import { findCandidates } from "./matcher/candidates";
import { clusterMatches } from "./matcher/cluster";
import { resolveTuning } from "./tuning";
import { decide, decideFacts } from "./decision-maker";
import { buildTrees } from "./tree-builder";
import { applyFilters } from "./filter";
import { sameSymbol } from "./filter/same-symbol";
import { TIER, verdictRank, severityOfTier } from "./constants";
import { suggest } from "./suggester";
import { renderEntityReport } from "./report";
import { buildCatalogEnvelope } from "./catalog-record";
import { absPathOf, pruneFacts, sectionFor } from "./index-facts";
import { canonicalRoot, compactIndex } from "@md-code/utils/node/index-cache";
import type { Json } from "@md-code/utils/node/index-cache";
import * as log from "./logger";

const fail = (message) => {
	console.error(`[entities-uniqueness] ${message}`);
	process.exit(1);
};

const parseArgs = (argv) => {
	const cfg = {
		roots: null,
		out: null,
		repoRoot: null,
		check: false,
		indexOnly: false,
		report: null,
		overview: null,
		include: null,
		files: null,
		log: null,
		thresholds: null,
		verbose: false,
		noConfig: false,
		configFile: null,
		requireExported: false,
		index: null,
	};
	for (let i = 0; i < argv.length; i += 1) {
		const a = argv[i];
		if (a === "--check") {
			cfg.check = true;
		} else if (a === "--index-only") {
			// Fill this tool's section of the shared index and its catalog, then stop:
			// no reports, no overview. What a warm run is for.
			cfg.indexOnly = true;
		} else if (a === "--report") {
			const next = argv[i + 1];
			cfg.report = next && !next.startsWith("--") ? argv[++i] : "reports/entities-similarity.md";
		} else if (a === "--overview") {
			const next = argv[i + 1];
			cfg.overview = next && !next.startsWith("--") ? argv[++i] : "reports/entities-overview.html";
		} else if (a === "--roots") {
			if (!argv[i + 1]) fail("--roots requires a value (colon-separated list of directories)");
			cfg.roots = argv[++i].split(":").filter(Boolean);
		} else if (a === "--out") {
			if (!argv[i + 1]) fail("--out requires a value");
			cfg.out = argv[++i];
		} else if (a === "--repo-root") {
			if (!argv[i + 1]) fail("--repo-root requires a value");
			cfg.repoRoot = argv[++i];
		} else if (a === "--files") {
			if (!argv[i + 1]) fail("--files requires a value (colon-separated list of files)");
			cfg.files = argv[++i].split(":").filter(Boolean);
		} else if (a === "--include") {
			if (!argv[i + 1]) fail("--include requires a value (colon-separated list of file globs, e.g. a.ts:b.ts)");
			cfg.include = argv[++i].split(":").filter(Boolean);
		} else if (a === "--log") {
			if (!argv[i + 1]) fail("--log requires a value (path to the stage log file)");
			cfg.log = argv[++i];
		} else if (a === "--thresholds") {
			if (!argv[i + 1]) fail("--thresholds requires a value (error:extract:warn, e.g. 0.85:0.55:0.35)");
			const parts = argv[++i].split(":").map((s) => Number.parseFloat(s));
			if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n)))
				fail("--thresholds must be three numbers separated by colons (error:extract:warn)");
			cfg.thresholds = { error: parts[0], extract: parts[1], warn: parts[2] };
		} else if (a === "--index") {
			if (!argv[i + 1]) fail("--index requires a value (path to the shared file index, or `off` to parse every file)");
			cfg.index = argv[++i];
		} else if (a === "--require-exported") {
			cfg.requireExported = true;
		} else if (a === "--verbose") {
			cfg.verbose = true;
		} else if (a === "--no-config") {
			// Nothing from a config file: the command line describes the whole run.
			cfg.noConfig = true;
		} else if (a === "--config") {
			if (!argv[i + 1]) fail("--config requires a value (path to an eslint.config.js or a standalone options file)");
			cfg.configFile = argv[++i];
		} else if (a === "--help" || a === "-h") {
			console.log(
				"Usage: entities-uniqueness [--roots a:b] [--out file] [--repo-root dir] [--check] [--report [file.md]] [--files a.ts:b.ts] [--include a.ts:b.ts] [--thresholds error:extract:warn] [--require-exported] [--index file|off] [--index-only] [--config file] [--no-config] [--log file] [--verbose]",
			);
			console.log(
				"Rule options (roots, weights, thresholds, ignoredProperties, indexPath, include, exts) are read from the consumer's eslint.config.js (rule md-code/entities-uniqueness) or md-code-entities-uniqueness.config.js; --config points to a specific file, --no-config reads none of them. CLI flags override the config.",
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

const resolveAgainst = (value, repoRoot) => (path.isAbsolute(value) ? value : path.resolve(repoRoot, value));

// Assemble the effective config: rule options (from eslint/standalone config)
// as the base, CLI flags overriding. Roots are plain directory paths.
const buildConfig = (root, ruleOptions, args) => {
	const ro = (ruleOptions && ruleOptions.options) || {};
	const weights = { ...(ro.weights || {}), ...(args.weights || {}) };
	const thresholds = { ...(ro.thresholds || {}), ...(args.thresholds || {}) };
	// Central tuning: rule options first, weights/thresholds overrides on top.
	const tuning = resolveTuning({ ...(ro.tuning || {}), weights, thresholds });
	const exts = Array.isArray(ro.exts) && ro.exts.length ? ro.exts.map(String) : DEFAULT_EXTS;
	const ignoreDirs = ro.ignoreDirs
		? [...new Set([...DEFAULT_IGNORE_DIRS, ...ro.ignoreDirs.map(String)])]
		: DEFAULT_IGNORE_DIRS;
	const include = args.include ? args.include.map(String) : Array.isArray(ro.include) ? ro.include.map(String) : [];
	const exclude = Array.isArray(ro.exclude) && ro.exclude.length ? ro.exclude.map(String) : [];
	// Noise members are config-supplied only — the framework never invents a
	// default list. Rule options accept `ignoredProperties` (the consumer-facing
	// name) or `ignoredMembers`; CLI `ignoredMembers` still wins.
	const ignoredMembers = Array.isArray(args.ignoredMembers)
		? args.ignoredMembers.map(String)
		: Array.isArray(ro.ignoredProperties)
			? ro.ignoredProperties.map(String)
			: Array.isArray(ro.ignoredMembers)
				? ro.ignoredMembers.map(String)
				: [];

	return {
		root,
		weights,
		thresholds,
		tuning,
		ignoredMembers,
		roots: (args.roots || (Array.isArray(ro.roots) ? ro.roots : [])).map(String),
		files: args.files ? args.files.map(String) : null,
		include,
		exclude,
		requireExported: args.requireExported || ro.requireExported === true,
		// `--index` wins, then the rule option; `ro.index` is the same value already
		// normalized (the self-catalog passes a normalized config back in).
		index:
			args.index !== null && args.index !== undefined
				? args.index
				: ro.indexPath !== undefined
					? ro.indexPath
					: ro.index !== undefined
						? ro.index
						: null,
		exts,
		ignoreDirs,
		verbose: args.verbose,
		out: args.out,
	};
};

// A `.d.ts` that sits beside a same-basename source file is an EMITTED
// declaration: it restates the source's own interfaces, so scanning both would
// report every interface as a duplicate of itself. Hand-written declaration
// files (no sibling source) are real code and stay in scope.
const isEmittedDeclaration = (file) => {
	if (!file.endsWith(".d.ts")) return false;
	const base = file.slice(0, -".d.ts".length);

	return [".ts", ".tsx"].some((ext) => fs.existsSync(base + ext));
};

const collectFiles = (roots, repoRoot, config) => {
	// --files restricts the scan to the given files (agent stop-hooks lint only
	// changed files); missing files are skipped.
	if (config.files && config.files.length) {
		const files = config.files
			.map((rel) => ({ file: resolveAgainst(rel, repoRoot), rel: rel.split(path.sep).join("/") }))
			.filter((f) => fs.existsSync(f.file) && fs.statSync(f.file).isFile());
		return { files, count: files.length };
	}
	const out = [];
	let count = 0;
	for (const relRoot of roots) {
		const rootDir = resolveAgainst(relRoot, repoRoot);
		if (!fs.existsSync(rootDir)) continue;
		for (const file of walk(rootDir, config.exts, config.ignoreDirs)) {
			if (isEmittedDeclaration(file)) continue;
			const rel = relPosix(repoRoot, file);
			if (isIgnored(rel, config.include, config.exclude)) continue;
			count += 1;
			out.push({ file, rel });
		}
	}

	return { files: out, count };
};

// Extract + framework-normalize entities from a set of files.
const extractEntities = (files, config, texts?) => {
	const entities = [];
	// The program every type comes from: explicit `tsconfig`, else the nearest one.
	setTsConfig(config.tsconfig);
	// Unchanged files are read from the shared file index instead of being parsed
	// again; what it stores is the finished per-file entity list, so nothing
	// downstream can tell the difference. Any `texts` means "live editor buffer":
	// that file must not come from the index and its live facts must not overwrite
	// the record of the file on disk, so the whole call parses as before.
	const section = !texts && config.root && files.length > 0 ? sectionFor<Json[]>(config, { files }) : null;
	for (const { file, rel } of files) {
		const abs = section ? absPathOf(config, file) : null;
		const cached = abs !== null ? section.cached.get(abs) : undefined;
		if (cached !== undefined) {
			for (const e of cached) entities.push(e);
			continue;
		}
		let ctx;
		try {
			const text = texts && Object.prototype.hasOwnProperty.call(texts, rel) ? texts[rel] : undefined;
			ctx = parseAndExtract(file, { requireExported: config.requireExported, text });
		} catch (err) {
			console.warn(`[entities-uniqueness] could not parse ${rel}: ${err && err.message ? err.message : err}`);
			continue;
		}
		const base = ctx.entities;
		if (log.enabled() && config.verbose)
			log.stage("normalizer:before", { file: rel, entities: base.map((e) => ({ name: e.name, kind: e.kind })) });
		const normalized = normalizeEntities(base, ctx);
		const records = [];
		for (const e of normalized) {
			const withPath = { ...e, sourceFile: rel };
			if (log.enabled() && config.verbose)
				log.stage("normalizer:after", {
					file: rel,
					name: e.name,
					kind: e.kind,
					framework: e.framework,
					props: e.properties.length,
					methods: e.methods.length,
					exported: e.exported,
				});
			entities.push(withPath);
			records.push(withPath);
		}
		if (section && abs !== null) section.put(abs, records);
	}
	if (section) {
		const written = section.finish();
		if (written.warning) console.warn(`[entities-uniqueness] ${written.warning}`);
	}

	return entities;
};

// Match every unordered pair of entities (the whole included set, not vs a
// reference folder) — the BRUTE FORCE reference. It is O(n²) by construction and
// is kept as the oracle the blocked scan is tested against on small inputs; the
// production path is `matchPairs` below.
const matchPairsReference = (entities, config) => {
	const matches = [];
	// The heritage index and every entity's transitive closure are pair-independent:
	// build them ONCE for the whole run instead of per pair (was O(n³)).
	const opts = {
		ignoredMembers: config.ignoredMembers,
		tuning: config.tuning,
		entities,
		heritageContext: createHeritageContext(entities),
		// One comparison cache per run, shared by every matcher call the run makes
		// (see `run`): the same comparison (same content on both sides, whatever
		// paths it came from) is never computed twice.
		comparisonCache: config.comparisonCache ?? createComparisonCache(),
	};
	for (let i = 0; i < entities.length; i += 1) {
		for (let j = i + 1; j < entities.length; j += 1) {
			const a = entities[i];
			const b = entities[j];
			if (a.sourceFile === b.sourceFile && a.name === b.name) continue;
			// Two references to the SAME declaration are one type under two names —
			// usage, never a duplicate. Rejected before any scoring.
			if (sameSymbol(a, b)) continue;
			if (log.enabled() && config.verbose)
				log.stage("matcher:before", {
					a: {
						name: a.name,
						path: a.sourceFile,
						kind: a.kind,
						props: (a.properties || []).length,
						methods: (a.methods || []).length,
					},
					b: {
						name: b.name,
						path: b.sourceFile,
						kind: b.kind,
						props: (b.properties || []).length,
						methods: (b.methods || []).length,
					},
				});
			const signals = matchSignals(a, b, opts);
			if (log.enabled() && config.verbose)
				log.stage("matcher:after", {
					a: { name: a.name, path: a.sourceFile },
					b: { name: b.name, path: b.sourceFile },
					signals: Object.fromEntries(
						Object.entries(signals).map(([k, s]) => [
							k,
							{ score: s.score, hasEvidence: s.hasEvidence !== false, evidence: s.evidence },
						]),
					),
				});
			const decision = decide(a, b, { signals, weights: config.weights, thresholds: config.thresholds });
			if (log.enabled() && config.verbose)
				log.stage("decision:after", {
					a: { name: a.name, path: a.sourceFile },
					b: { name: b.name, path: b.sourceFile },
					confidence: decision.confidence,
					tier: decision.tier,
					contributions: decision.contributions,
					evidencing: decision.evidencing,
				});
			if (!decision.tier) continue;
			matches.push({ a, b, decision, tier: decision.tier, reason: decision.reason });
		}
	}

	return matches;
};

// The blocked scan: the same verdicts as `matchPairsReference`, without the
// blind double loop. Every pair that shares at least one feature is enumerated
// by a join over per-signal features, and only a pair whose UPPER BOUND of the
// confidence can still reach the lowest reported tier survives to the real
// `matchSignals` + `decide` call (see ./matcher/blocking.ts for the bound and
// its proof). The survivors are processed in (i, j) order because that order
// leaks into clusters, suggestions and the report through stable sorts.
const matchPairs = (entities, config) => {
	const matches = [];
	const n = entities.length;
	if (n < 2) return matches;
	const opts = {
		ignoredMembers: config.ignoredMembers,
		tuning: config.tuning,
		entities,
		heritageContext: createHeritageContext(entities),
		// One comparison cache per run, shared by every matcher call the run makes
		// (see `run`): the same comparison (same content on both sides, whatever
		// paths it came from) is never computed twice.
		comparisonCache: config.comparisonCache ?? createComparisonCache(),
	};
	const { blocks } = blocksFor(entities, config.ignoredMembers);
	const counts = pairCounts(entities, blocks);
	const forced = aliasPairs(entities, n);
	const sameFileAndName = (i, j) =>
		entities[i].sourceFile === entities[j].sourceFile && entities[i].name === entities[j].name;

	// Stage 1 — the proven cut. A pair is kept when an off-blend branch could
	// still fire, or when the blend bound of (★) reaches the warn cut.
	const survivors = [];
	counts.forEach((entry, key) => {
		const i = Math.floor(key / n);
		const j = key % n;
		if (sameFileAndName(i, j)) return;
		const a = blocks[i];
		const b = blocks[j];
		if (needsExactLook(a, b, entry)) {
			survivors.push(key);

			return;
		}
		const identity = identityBound(a, b, entry);
		// 0.15·1 is the most the (always-on) name bonus can add.
		if (blendBound(1, identity) < WARN_CUT) return;
		if (blendBound(nameUpperBound(a.name, b.name), identity) < WARN_CUT) return;
		const nameScore = nameSignal.score(entities[i], entities[j], { tuning: config.tuning }).score;
		if (blendBound(nameScore, identity) < WARN_CUT) return;
		survivors.push(key);
	});
	// The alias fast path bypasses the blend, so its pairs are looked up directly.
	forced.forEach((key) => {
		if (!counts.has(key) && !sameFileAndName(Math.floor(key / n), key % n)) survivors.push(key);
	});
	survivors.sort((x, y) => x - y);

	// Stage 2 — the real comparison, in the legacy order.
	for (const key of survivors) {
		const i = Math.floor(key / n);
		const j = key % n;
		const a = entities[i];
		const b = entities[j];
		// Two references to the SAME declaration are one type under two names —
		// usage, never a duplicate. Rejected before any scoring.
		if (sameSymbol(a, b)) continue;
		if (log.enabled() && config.verbose)
			log.stage("matcher:before", {
				a: {
					name: a.name,
					path: a.sourceFile,
					kind: a.kind,
					props: (a.properties || []).length,
					methods: (a.methods || []).length,
				},
				b: {
					name: b.name,
					path: b.sourceFile,
					kind: b.kind,
					props: (b.properties || []).length,
					methods: (b.methods || []).length,
				},
			});
		const signals = matchSignals(a, b, opts);
		if (log.enabled() && config.verbose)
			log.stage("matcher:after", {
				a: { name: a.name, path: a.sourceFile },
				b: { name: b.name, path: b.sourceFile },
				signals: Object.fromEntries(
					Object.entries(signals).map(([k, s]) => [
						k,
						{ score: s.score, hasEvidence: s.hasEvidence !== false, evidence: s.evidence },
					]),
				),
			});
		const decision = decide(a, b, { signals, weights: config.weights, thresholds: config.thresholds });
		if (log.enabled() && config.verbose)
			log.stage("decision:after", {
				a: { name: a.name, path: a.sourceFile },
				b: { name: b.name, path: b.sourceFile },
				confidence: decision.confidence,
				tier: decision.tier,
				contributions: decision.contributions,
				evidencing: decision.evidencing,
			});
		if (!decision.tier) continue;
		matches.push({ a, b, decision, tier: decision.tier, reason: decision.reason });
	}

	return matches;
};

// Match one entity against a set of others (O(n) instead of the full O(n^2)
// matchPairs — used by the eslint rule, which only needs pairs involving the
// live file's entities).
const matchEntityAgainst = (entity, others, config) => {
	const matches = [];
	const all = [entity, ...others];
	const opts = {
		ignoredMembers: config.ignoredMembers,
		tuning: config.tuning,
		entities: all,
		heritageContext: createHeritageContext(all),
		// Per-run, like matchPairs: never shared between runs.
		comparisonCache: config.comparisonCache ?? createComparisonCache(),
	};
	for (const b of others) {
		if (b.sourceFile === entity.sourceFile && b.name === entity.name) continue;
		const signals = matchSignals(entity, b, opts);
		const decision = decide(entity, b, { signals, weights: config.weights, thresholds: config.thresholds });
		if (!decision.tier) continue;
		matches.push({ a: entity, b, decision, tier: decision.tier, reason: decision.reason });
	}

	return matches;
};

const dedupPairs = (matches) => {
	const best = new Map();
	for (const m of matches) {
		const key = [m.a.id, m.b.id].sort().join("::");
		const prev = best.get(key);
		if (!prev || m.decision.confidence > prev.decision.confidence) best.set(key, m);
	}

	return [...best.values()];
};

// ── One pair, one verdict ────────────────────────────────────────────────────
// Owner's rule (verbatim): one pair — one verdict; extract outranks duplicate
// outranks similar.
//
//   extract — unchanged (it is already the shared-entity verdict).
//   error   — promoted to extract when the pair is an extraction FACT: extract
//             says what to pull out, a bare duplicate does not, so the owner
//             prefers it even for an identical copy.
//   warn    — weak similarity only; promoted to extract on the same fact.
//   alias   — reuse, not a verdict: never touched here.
//
// The pair is matched by IDENTITY: `file#name@line` on BOTH sides. A fact that
// carries no location (a name-only fact, e.g. one read back from the catalog)
// falls back to the name key, and only then: two DIFFERENT pairs that share
// names are never collapsed into one verdict.
const sideIdentity = (entity) => {
	if (!entity) return "";

	return entity.sourceFile ? `${entity.sourceFile}#${entity.name ?? ""}@${entity.line ?? ""}` : "";
};

const identityKey = (left, right) => {
	const a = sideIdentity(left);
	const b = sideIdentity(right);

	return a && b ? [a, b].sort().join("\u0000") : null;
};

const nameKey = (left, right) => [left?.name ?? "", right?.name ?? ""].sort().join("\u0000");

const collectPairKeys = (pairs) => {
	const identities = new Set();
	const names = new Set();
	for (const [left, right] of pairs) {
		const identity = identityKey(left, right);
		if (identity) identities.add(identity);
		else names.add(nameKey(left, right));
	}

	return { identities, names };
};

const isListedPair = (keys, left, right) => {
	const identity = identityKey(left, right);

	return (identity !== null && keys.identities.has(identity)) || keys.names.has(nameKey(left, right));
};

const extractCandidateKeys = (facts) =>
	collectPairKeys((facts || []).filter((fact) => fact.type === "extract").map((fact) => [fact.left, fact.right]));

const retierPairs = (matches, facts) => {
	const candidates = extractCandidateKeys(facts);
	if (candidates.identities.size === 0 && candidates.names.size === 0) return matches;

	return matches.map((match) => {
		// one pair — one verdict; extract outranks duplicate outranks similar
		// (owner's rule). Only an OUTRANKED verdict moves: an extract is already
		// there, and an alias is reuse, not a verdict.
		if (verdictRank(match.tier) <= verdictRank(TIER.Extract)) return match;
		if (!isListedPair(candidates, match.a, match.b)) return match;

		return { ...match, tier: TIER.Extract, decision: { ...match.decision, tier: TIER.Extract } };
	});
};

// Runs the full pipeline and returns the result object (also used by tests).
const runPipeline = (config) => {
	if (log.enabled())
		log.stage("pipeline:start", {
			roots: config.roots,
			weights: config.weights,
			thresholds: config.thresholds,
			requireExported: config.requireExported,
			ignoredMembers: config.ignoredMembers,
		});
	const { files, count } = collectFiles(config.roots, config.root, config);
	if (log.enabled()) log.stage("collector:after", { fileCount: count, files: files.map((f) => f.rel) });
	const entities = extractEntities(files, config);
	// The full pipeline is the only run that knows every file of the tree, so it is the
	// only one that can tell the index which of its records describe files that are
	// gone: a moved, renamed or deleted file leaves this tool's facts behind, and the
	// owner of a section is the one that drops them (index-cache, pruneSection).
	const pruned = pruneFacts(config, files);
	if (pruned && pruned.warning) console.warn(`[entities-uniqueness] ${pruned.warning}`);
	const rawMatches = matchPairs(entities, config);
	const { kept, dropped } = applyFilters(rawMatches, { tuning: config.tuning.filters });

	// New architecture: raw candidates -> one decision pass -> tree assembly.
	const candidates = findCandidates(entities, { ignoredMembers: config.ignoredMembers, tuning: config.tuning });
	const facts = decideFacts(candidates, {
		weights: config.weights,
		thresholds: config.thresholds,
		tuning: config.tuning,
		ignoredMembers: config.ignoredMembers,
	});
	// One pair — one verdict; extract outranks duplicate outranks similar
	// (owner's rule). Retiered before clustering, so the clusters, the
	// suggestions, the facts and the report are built from the same
	// single-verdict pair list.
	const matches = retierPairs(dedupPairs(kept), facts);
	const clusters = clusterMatches(matches, { clusterFloor: config.tuning.cluster.linkFloor });
	const suggestions = suggest(clusters, { tuning: config.tuning.suggester });
	const trees = buildTrees(facts, entities);

	if (log.enabled()) {
		const tierCounts = { error: 0, extract: 0, warn: 0 };
		for (const m of matches) tierCounts[m.tier] = (tierCounts[m.tier] || 0) + 1;
		const factCounts = { inclusion: 0, extract: 0 };
		for (const f of facts) factCounts[f.type] = (factCounts[f.type] || 0) + 1;
		log.stage("pipeline:done", {
			files: count,
			entities: entities.length,
			rawMatches: rawMatches.length,
			kept: kept.length,
			dropped: dropped.length,
			finalMatches: matches.length,
			clusters: clusters.length,
			suggestions: suggestions.length,
			tierCounts,
			candidates: candidates.length,
			facts: facts.length,
			factCounts,
			trees: trees.trees.length,
			extracts: trees.extracts.length,
		});
	}

	return {
		files: count,
		entityCount: entities.length,
		entities,
		matches,
		dropped,
		clusters,
		suggestions,
		candidates,
		facts,
		trees,
		weights: config.weights,
		thresholds: config.thresholds,
		// The reporting layer needs the SAME ignore list the matcher scored with;
		// carrying it here keeps the decision and every report model in sync.
		ignoredMembers: config.ignoredMembers,
		tuning: config.tuning,
		verbose: config.verbose,
	};
};

// One comparison cache for the WHOLE run: `matchPairs` and every
// `matchEntityAgainst` called inside it share the same memo, so a comparison
// reached through two paths is computed once. The cache dies with the run —
// `clear()` in `finally`, and it is never module-global.
const run = (config) => {
	const comparisonCache = createComparisonCache();
	try {
		return runPipeline({ ...config, comparisonCache });
	} finally {
		comparisonCache.clear();
	}
};

const writeCatalog = (config, result) => {
	const catalog = {
		...buildCatalogEnvelope({
			root: config.root,
			weights: config.weights,
			thresholds: config.thresholds,
			files: result.files,
			entities: result.entities,
		}),
		matches: result.matches.map((m) => ({
			a: { name: m.a.name, sourceFile: m.a.sourceFile, line: m.a.line, kind: m.a.kind, framework: m.a.framework },
			b: { name: m.b.name, sourceFile: m.b.sourceFile, line: m.b.line, kind: m.b.kind, framework: m.b.framework },
			confidence: m.decision.confidence,
			tier: m.tier,
			reason: m.reason,
			signals: Object.fromEntries(
				Object.entries(m.decision.signals).map(([k, s]: [string, any]) => [
					k,
					s && s.hasEvidence !== false ? s.score : null,
				]),
			),
		})),
		clusters: result.clusters.map((c) => ({ members: c.members.map((m) => m.name) })),
		suggestions: result.suggestions,
		candidates: (result.candidates || []).map((c) => ({
			a: { name: c.a.name, sourceFile: c.a.sourceFile, line: c.a.line },
			b: { name: c.b.name, sourceFile: c.b.sourceFile, line: c.b.line },
			kind: c.kind,
			rawMetrics: c.rawMetrics,
		})),
		facts: (result.facts || []).map((f) =>
			f.type === "inclusion"
				? { type: f.type, parent: f.parent.name, child: f.child.name, score: f.score, rawMetrics: f.rawMetrics }
				: {
						type: f.type,
						left: f.left.name,
						right: f.right.name,
						shared: f.shared,
						score: f.score,
						suggest: f.suggest,
						rawMetrics: f.rawMetrics,
					},
		),
		trees: {
			trees: (result.trees && result.trees.trees ? result.trees.trees : []).map((t) => ({
				name: t.entity.name,
				sourceFile: t.entity.sourceFile,
				line: t.entity.line,
				children: t.children.map((c) => ({
					name: c.entity.name,
					sourceFile: c.entity.sourceFile,
					line: c.entity.line,
					children: c.children.map((g) => ({
						name: g.entity.name,
						sourceFile: g.entity.sourceFile,
						line: g.entity.line,
					})),
				})),
			})),
			extracts: (result.trees && result.trees.extracts ? result.trees.extracts : []).map((x) => ({
				left: x.left.name,
				right: x.right.name,
				shared: x.shared,
				score: x.score,
				suggest: x.suggest,
			})),
		},
	};
	const outPath = config.out
		? resolveAgainst(config.out, config.root)
		: path.join(config.root, "reports/entities-catalog.json");
	writeJson(outPath, catalog);

	return outPath;
};

const main = async (argv) => {
	const args = parseArgs(argv);
	if (args.log) log.enable(args.log);
	const cwd = process.cwd();
	const explicitRoot = args.repoRoot ? resolveAgainst(args.repoRoot, cwd) : null;
	const seedRoot = explicitRoot || findRepoRoot(cwd);
	if (!seedRoot) fail("could not locate a repository root (no package.json with a root marker)");
	const ruleOptions = args.noConfig ? null : await loadRuleOptions(seedRoot, args.configFile);
	// The config file anchors the rule root; --repo-root anchors the flag paths.
	// When both are given and disagree, every relative `roots` entry of the config
	// would silently point somewhere else — that is an error, not an override.
	const configSource = ruleOptions && ruleOptions.source ? String(ruleOptions.source) : null;
	const declaredRoot =
		ruleOptions && ruleOptions.options && ruleOptions.options.root ? String(ruleOptions.options.root) : null;
	const configRoot = declaredRoot
		? path.isAbsolute(declaredRoot)
			? declaredRoot
			: path.resolve(configSource ? path.dirname(configSource) : cwd, declaredRoot)
		: configSource
			? findRepoRoot(path.dirname(configSource))
			: null;
	// Canonicalised: the index is keyed by this path, and `--repo-root .` from a
	// symlinked cwd must land on the same repo the rules see (canonicalRoot).
	const root = canonicalRoot(explicitRoot || configRoot || seedRoot);
	if (explicitRoot && configSource && configRoot && path.resolve(configRoot) !== path.resolve(root))
		fail(
			`--repo-root ${root} conflicts with the rule root ${configRoot} from ${configSource}; pass one of them`,
		);
	const config = buildConfig(root, ruleOptions, args);
	if (configSource)
		console.error(
			`[entities-uniqueness] config from ${configSource} (root ${path.relative(cwd, config.root) || "."}; roots ${config.roots.join(", ") || "(none)"})${args.roots ? "; --roots overrides the config roots" : ""}`,
		);
	if (!config.files?.length && (!config.roots || config.roots.length === 0))
		fail("--roots is required (colon-separated list of directories), or pass --files <a.ts:b.ts>");
	if (!config.files?.length) {
		// A roots entry that is not there, or that holds no file, is a broken
		// config: without this the run is green and the catalog is empty.
		const missing = config.roots.filter((rel) => {
			const abs = resolveAgainst(rel, config.root);
			return !fs.existsSync(abs) || !fs.statSync(abs).isDirectory();
		});
		if (missing.length) fail(`roots not found: ${missing.join(", ")} — check roots in the rule options or pass --roots`);
	}

	const result = run(config);
	if (!config.files?.length && result.files === 0)
		fail(`no files found under ${config.roots.join(", ")} (0 file(s) scanned) — check the folder, exts and ignoreDirs`);

	// --index-only: the pass above IS the job — `extractEntities` inside the pipeline
	// is what writes this tool's section of the shared index, and the catalog is the
	// other half of what a cold editor needs. The full pipeline runs (not a cut-down
	// one) so the catalog a warm writes is the catalog a full run would: same file
	// count, same entities, same pairs. Only the reports below are skipped. The index
	// is compacted on the way out, because a warm run has just rewritten stale records
	// and the lines they replace are dead weight for every reader.
	if (args.indexOnly) {
		const warmPath = config.files?.length ? null : writeCatalog(config, result);
		console.error(
			`[entities-uniqueness] index-only: wrote ${warmPath ? path.relative(process.cwd(), warmPath) : "(no catalog: --files run)"} (${result.entityCount} entit${result.entityCount === 1 ? "y" : "ies"}, ${result.files} file(s) scanned)`,
		);
		const compacted = compactIndex({ root: config.root, option: config.index });
		if (compacted && compacted.warning) console.error(`[entities-uniqueness] ${compacted.warning}`);
		else if (compacted && compacted.after < compacted.before) {
			console.error(`[entities-uniqueness] index-only: compacted ${compacted.before} → ${compacted.after} bytes`);
		}
		log.flush();

		return result;
	}
	// --files is a partial scan (agent stop-hooks) — do not clobber the
	// folder-based catalog with a single-file one.
	const exportPath = config.files?.length ? null : writeCatalog(config, result);

	if (args.report) {
		const reportPath = resolveAgainst(args.report, config.root);
		fs.mkdirSync(path.dirname(reportPath), { recursive: true });
		fs.writeFileSync(reportPath, renderEntityReport(result, config.verbose), "utf8");
	}

	if (args.overview) {
		const { collectOverviewData, writeOverview } = lazyRequire("./report/user-report");
		const comp = { ...result, ignoredMembers: config.ignoredMembers, tuning: config.tuning };
		const data = collectOverviewData({ comp, repoRoot: config.root, config, catalogPath: exportPath });
		const written = writeOverview(data, resolveAgainst(args.overview, config.root));
		console.error(
			`[entities-uniqueness] wrote overview ${path.relative(process.cwd(), written.path)} (${data.findings.length} finding(s), ${Math.round(written.bytes / 1024)} kB)`,
		);
	}

	// One verdict per pair, counted by SEVERITY (the single map in constants.ts):
	// an extract is a TYPE ERROR in the CLI too — it adds to the error counter,
	// is rendered as an error and fails `--check` — so the CLI and the ESLint
	// rule never disagree about how loud the same verdict is.
	const dupCount = result.matches.filter((m) => m.tier === TIER.Error).length;
	const extractCount = result.matches.filter((m) => m.tier === TIER.Extract).length;
	const errorCount = result.matches.filter((m) => severityOfTier(m.tier) === TIER.Error).length;
	console.error(
		`[entities-uniqueness] scanned ${result.files} file(s), ${result.entityCount} entit${result.entityCount === 1 ? "y" : "ies"}; ${errorCount} error pair(s) (${dupCount} duplicate, ${extractCount} extraction candidate)${exportPath ? `; export → ${path.relative(process.cwd(), exportPath)}` : ""}`,
	);

	if (args.check && errorCount > 0) {
		console.error(`[entities-uniqueness] --check: found ${errorCount} error pair(s)`);
		process.exitCode = 1;
	}

	return result;
};

if (require.main === module) {
	main(process.argv.slice(2)).catch((err) => {
		console.error(`[entities-uniqueness] ${err && err.message ? err.message : err}`);
		process.exit(1);
	});
}

export {
	run,
	main,
	parseArgs,
	buildConfig,
	collectFiles,
	extractEntities,
	matchPairs,
	matchPairsReference,
	matchEntityAgainst,
	dedupPairs,
	retierPairs,
	writeCatalog,
	applyFilters,
	decide,
	matchSignals,
	clusterMatches,
	suggest,
	renderEntityReport,
	loadCatalog,
	loadRuleOptions,
	findRepoRoot,
};
