"use strict";

import * as path from "node:path";

import { canonicalRoot } from "@md-code/utils/node/index-cache";

import {
	normalizeOptions,
	inComponentsFolder,
	canSeeCanon,
	isIgnored,
	loadCatalog,
	RULE_NAME,
	RULE_SHORT,
} from "./config";
import { catalogGate, refreshCatalog, requestWarmFor } from "./self-catalog";
import { overviewFor, recordFile, recordMatch } from "./overview";
import { parseComponents, parseElements, setLiveSource } from "./playgrounds/framework.js";
import { buildCandidate, buildElementCandidate } from "./normalize/candidate.js";
import { matchSignals } from "./matcher";
import { getFrameworkMatcher } from "./matcher/framework";
import { decide, bestOf } from "./decision-maker";
import { matchPairs, applyFilters, findParts } from "./main";
import { buildLibRegistry, fileImportSpecifiers, suggestFromLib } from "./lib-registry";

const frameworkMatcher = getFrameworkMatcher("react");

// The one sentence a cold workspace gets, in every rule of the family, with the one
// command that fixes it. English only, and it says what happens to the file: nothing,
// until the warm lands.
const INDEX_NOT_BUILT =
	"uniqueness index is not built or is out of date for this workspace; run `pnpm index:warm` — this file is not checked until then";

const isComponentBinding = (node) => {
	if (!node || node.type !== "Identifier") return false;
	if (!/^[A-Z]/.test(node.name)) return false;
	let parent = node.parent;
	while (parent) {
		if (parent.type === "TSInterfaceDeclaration") return false;
		if (parent.type === "TSTypeAliasDeclaration") return false;
		if (parent.type === "TSModuleDeclaration") return false;
		if (parent.type === "ExportNamedDeclaration" || parent.type === "ExportDefaultDeclaration") break;
		parent = parent.parent;
	}
	return true;
};

const normalizedCanons = new WeakMap();

const normalizeCanon = (canon, config) => {
	if (!normalizedCanons.has(canon)) normalizedCanons.set(canon, buildCandidate(canon, config));

	return normalizedCanons.get(canon);
};

const createRule = (severityTarget) => {
	return {
		meta: {
			type: "problem",
			docs: {
				description:
					"Flag components that duplicate a canonical component, and raw HTML elements that should use the canonical packages.",
			},
			messages: {
				duplicateComponent: 'Component "{{name}}" duplicates the canonical "{{canonName}}" ({{reason}}).{{libHint}}',
				rawHtml:
					"Raw <{{tag}}> outside the canonical packages → replace with `{{component}}` from {{path}} ({{reason}}).",
				partOfComponent: "This <{{tag}}> block in {{owner}} duplicates `{{component}}` from {{path}} ({{reason}}).",
				indexNotBuilt: INDEX_NOT_BUILT,
			},
			schema: [
				{
					type: "object",
					properties: {
						registry: { type: "string" },
						registryPath: { type: "string" },
						catalog: { type: "array" },
						exportPath: {
							type: "string",
							description:
								"Where the catalog is written, relative to `root`. Default `reports/component-catalog.json`.",
						},
						catalogPath: { type: "string", description: "Deprecated alias of `exportPath`." },
						includeDynamic: { type: "boolean" },
						dynamicCatalog: { type: "array" },
						dynamicCatalogPath: { type: "string" },
						rawHtml: { type: "boolean" },
						parts: { type: "boolean" },
						indexPath: {
							type: "string",
							description:
								"The shared file index the per-file facts are read from and written to, relative to `root` (or absolute). Default `.turbo/md-code/file-index.jsonl`. `off` disables it and parses every file on every run.",
						},
						tsconfig: { type: "string" },
						weights: { type: "object" },
						thresholds: { type: "object" },
						componentsFolder: { type: "array" },
						compareAll: { type: "boolean" },
						proposeFromLib: {
							type: "boolean",
							description:
								"When a duplicate is found, also check the project's installed dependencies (read dynamically from package.json) for an export with the same name and suggest it in the message. Skipped for libs the file already imports (the local component is likely extending the lib, not duplicating it). Default false.",
						},
						include: { type: "array" },
						exclude: { type: "array" },
						exts: { type: "array" },
						ignoreDirs: { type: "array" },
						rootMarkers: { type: "array" },
						cache: { type: "boolean" },
						root: { type: "string" },
						warmIndex: {
							type: "boolean",
							description:
								"When the shared index is cold, start ONE detached background warm (`pnpm index:warm`) instead of building it inside the editor. The file is not checked until that warm lands. Default true.",
						},
						overviewPath: {
							type: ["string", "boolean"],
							description:
								"When a path is given, the rule writes the interactive HTML overview there (relative to `root`) on the way out of the lint run. Used by `pnpm lint:overview`; unset for a console-only run.",
						},
					},
					additionalProperties: false,
				},
			],
		},
		create(context) {
			const options = context.options && context.options[0] ? context.options[0] : {};
			// The same spelling the root was canonicalised to, or every path this rule
			// computes from the two would be nonsense (index-cache, canonicalRoot).
			const filename = canonicalRoot(context.filename || (context.getFilename ? context.getFilename() : ""));
			// The canon root is discovered from the linted file, so the rule means
			// the same thing in an editor (cwd = the server's) and in a plain CLI run.
			const config = normalizeOptions(options, filename);
			const relPath = path.relative(config.root, filename).split(path.sep).join("/");
			// The page is written by the rule, once per run (`pnpm lint:overview`);
			// `null` for a console-only run, and then every recording call below is
			// a no-op.
			const overview = overviewFor(config);

			const isInComponentsFolder = inComponentsFolder(relPath, config.componentsFolder);
			if (isIgnored(relPath, isInComponentsFolder ? [] : config.include, config.exclude)) return {};

			// A COLD INDEX IS NOBODY'S SYNCHRONOUS PROBLEM. The shared index is the only
			// reason this rule is fast, and building it belongs to `pnpm index:warm`, not
			// to the editor: on a cold workspace the answer is one diagnostic, and the
			// background warm is started once per process. The corpus walk, the parse and
			// the catalog write are all skipped, so the first pull after opening costs
			// about as much as loading this module.
			const notBuilt = () => ({
				loc: { start: { line: 1, column: 0 }, end: { line: 1, column: 0 } },
				messageId: "indexNotBuilt",
			});
			const gate = catalogGate(config);
			if (gate.state === "cold") {
				requestWarmFor(config);

				return { "Program:exit": () => context.report(notBuilt()) };
			}

			// The component registry (`reports/component-registry.json`) is a CLI
			// artifact: the duplicate check below compares the live file against the
			// catalog of the configured roots and never consults it, so a repo
			// without a registry is not a degraded run — there is nothing to load
			// and nothing to warn about.
			// Self-maintain the on-disk catalog (per-file mtime+size cache in
			// os.tmpdir(), one refresh per process while the sources are unchanged).
			// Fast path (~0ms) when nothing changed.
			if (config.cache !== false) refreshCatalog(config);
			// A READY INDEX WITHOUT A CATALOG IS STILL "NOT BUILT": the index can hold every
			// fact this rule needs while the catalog file the verdicts are drawn from is
			// absent (a warm that wrote the index, then a failed write, or a different
			// exportPath). `|| []` here used to answer "no duplicates" to that, which reads
			// exactly like a clean workspace. Said once, as the same message.
			const catalog = loadCatalog(config);
			if (!catalog) {
				requestWarmFor(config);

				return { "Program:exit": () => context.report(notBuilt()) };
			}
			const catalogComponents = catalog.components || [];
			const canonNames = [...new Set(catalogComponents.map((c) => c.name))];
			// proposeFromLib: inventory of the project's installed dependency
			// exports, so a duplicate report can suggest "use `Accordion` from
			// `radix-ui`". Built lazily once per lint; cached in os.tmpdir()
			// and invalidated when package.json changes.
			let libRegistry = null;
			const libHint = (name, sourceText) => {
				if (!config.proposeFromLib) return "";
				if (!libRegistry) libRegistry = buildLibRegistry(config.root);
				if (libRegistry.size === 0) return "";
				const imports = fileImportSpecifiers(sourceText);
				const suggestions = suggestFromLib(name, libRegistry, imports);
				if (suggestions.length === 0) return "";
				const list = suggestions.map((s) => `\`${s.name}\` from \`${s.lib}\``).join(", ");
				return ` Consider using ${list} instead of a local implementation.`;
			};

			const checkDuplicates = () => {
				let parsed;
				let liveText = null;
				try {
					// Parse the LIVE source (the editor buffer), not the disk
					// state: on save the ESLint extension lints the buffer via
					// lintText, and the file on disk may not match it yet.
					const sourceCode = context.sourceCode || (context.getSourceCode ? context.getSourceCode() : null);
					liveText =
						sourceCode === null
							? null
							: typeof sourceCode === "string"
								? sourceCode
								: typeof sourceCode.text === "string"
									? sourceCode.text
									: null;
					if (liveText !== null) setLiveSource(filename, liveText, config);
					parsed = parseComponents(filename, canonNames, config);
				} catch {
					return;
				}
				const normalizeComp = (comp) => buildCandidate(comp, config);
				recordFile(overview, relPath, catalogComponents.length, parsed.length);

				for (const comp of parsed) {
					if (!comp.isExported) continue;
					const candidate = normalizeComp({ ...comp, path: relPath });
					const pairs = [];
					for (const canon of catalogComponents) {
						if (canon.name === candidate.name) continue;
						if (!canSeeCanon(relPath, canon.path, config.componentsFolder, config.compareAll)) continue;
						const normCanon = normalizeCanon(canon, config);
						const matched = matchSignals(candidate, normCanon, {
							canonNames,
							frameworkMatcher,
							weights: config.weights,
							thresholds: config.thresholds,
						});
						if (matched.pruned) continue;
						const signals = matched.signals;
						const decision = decide(candidate, normCanon, {
							signals,
							weights: config.weights,
							thresholds: config.thresholds,
						});
						pairs.push({ canon: normCanon, signals, decision });
					}
					pairs.sort((a, b) => b.decision.confidence - a.decision.confidence);
					for (const p of pairs) {
						if (p.decision.tier !== severityTarget) continue;
						const { kept } = applyFilters([
							{
								app: candidate,
								canon: p.canon,
								decision: p.decision,
								tier: p.decision.tier,
								reason: p.decision.reason,
							},
						]);
						if (kept.length === 0) continue;
						recordMatch(overview, { app: candidate, canon: p.canon, decision: p.decision, reason: p.decision.reason });
						const line = comp.line || 1;
						context.report({
							loc: { start: { line, column: 0 }, end: { line, column: 0 } },
							messageId: "duplicateComponent",
							data: {
								name: candidate.name,
								canonName: p.canon.name,
								reason: p.decision.reason,
								libHint: libHint(candidate.name, liveText),
							},
						});
					}
				}
				if (config.rawHtml && !isInComponentsFolder && severityTarget === "warn") {
					const canons = catalogComponents.map((canon) => normalizeCanon(canon, config));
					let elements = [];
					try {
						elements = parseElements(filename, canonNames, config);
					} catch {
						elements = [];
					}
					for (const element of elements) {
						const candidate = buildElementCandidate(element, config);
						if (!candidate) continue;
						const best = bestOf(matchPairs([{ ...candidate, path: relPath }], canons, config));
						if (!best) continue;
						context.report({
							loc: {
								start: { line: element.line, column: element.column },
								end: { line: element.line, column: element.column },
							},
							messageId: "rawHtml",
							data: {
								tag: element.name,
								component: best.canon.name,
								path: best.canon.path,
								reason: best.decision.reason,
							},
						});
					}
				}
				if (config.parts && severityTarget === "error") {
					const canons = catalogComponents.map((canon) => normalizeCanon(canon, config));
					for (const { part, best } of findParts(filename, relPath, canons, config, new Set(canonNames))) {
						if (best.decision.tier !== "error") continue;
						context.report({
							loc: { start: { line: part.line, column: part.column }, end: { line: part.endLine, column: 0 } },
							messageId: "partOfComponent",
							data: {
								owner: part.owner,
								tag: part.rootTag,
								component: best.canon.name,
								path: best.canon.path,
								reason: best.decision.reason,
							},
						});
					}
				}
			};

			return {
				"Program:exit": checkDuplicates,
			};
		},
	};
};

const rule = createRule("error");
const warnRule = createRule("warn");
import * as pkg from "@md-code/component-uniqueness/package.json";

export const meta = {
	name: pkg.name,
	version: pkg.version,
};
export const rules = {
	"component-uniqueness": rule,
	"component-uniqueness-warn": warnRule,
};
export { RULE_NAME };
export { RULE_SHORT };
