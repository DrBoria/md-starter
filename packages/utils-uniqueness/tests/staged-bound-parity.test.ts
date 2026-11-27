import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);

const main = require("../dist/main.js");
const plugin = require("../dist/index.js");
const matcher = require("../dist/matcher/index.js");
const { normalizeOptions } = require("../dist/config.js");
const { whenReady, parseFunctions } = require("../dist/playgrounds/typescript.js");
const { buildCandidate } = require("../dist/normalize/candidate.js");
const { GROUPS, applicableOf, decide, resolveThresholds, resolveWeights } = require("../dist/decision-maker.js");
const { SIGNAL, TIER } = require("../dist/constants.js");
const { createStagedBound } = require("@md-code/utils/algos");

// ── THE STAGED BOUND vs THE FULL FOUR-GROUP MATCH ───────────────────────────
//
// `matchSignals` computes the four groups cheapest-first and stops as soon as
// the pair provably cannot reach the reporting floor (`decide`'s smaller
// threshold). `matchSignalsReference` is the same four groups computed
// unconditionally — the oracle.
//
// Every test here swaps the two through the module's own export, so the code
// under test is the REAL pipeline (CLI `matchPairs`, app↔app pairs, parts, the
// full report, the ESLint rule), not a re-implementation of it. The invariant is
// always the same:
//
//   reference tier === null            ⇒ the staged run may prune it
//   reference tier !== null            ⇒ the staged run MUST compute it, and
//                                        `decide` must return the same verdict
//
// Why that is enough: `matchPairs` and the rule only ever RECORD pairs that
// carry a tier (main.ts:278 `if (!decision.tier) continue;`), so a pair that
// cannot reach a tier cannot change a finding, a dropped entry, a cluster, a
// report row or an editor diagnostic.

const pluginDir = path.resolve(__dirname, "..");
const CANON_ROOTS = ["tests/NOT_duplicates"];
const APP_ROOTS = ["tests/duplicates", "tests/NOT_duplicates"];
const canonDir = path.join(pluginDir, "tests", "NOT_duplicates");
const tmpDirs: string[] = [];

const buildConfig = (extra = {}) =>
	normalizeOptions({ root: pluginDir, utilsFolder: CANON_ROOTS, parts: true, ...extra });

let config = buildConfig();
let canonUtils: any[] = [];
let appUtils: any[] = [];

afterAll(() => {
	for (const dir of tmpDirs) fs.rmSync(dir, { recursive: true, force: true });
});

beforeAll(async () => {
	config = buildConfig();
	await whenReady(config);
	const load = (roots: string[]) =>
		main.parseUtils(main.collectFiles(roots, pluginDir, () => false, undefined, undefined).files, config, "CANDIDATE");
	canonUtils = load(CANON_ROOTS);
	appUtils = load(APP_ROOTS);
});

// ── RUNNING THE REAL CODE WITH EITHER MATCHER ───────────────────────────────
// `main.js` / `index.js` call `matcher_1.matchSignals(...)` — the property is
// read at call time, so swapping the export swaps the whole pipeline.
// The oracle adapter: every group computed, nothing pruned. Same return shape as
// the production path, so the pipeline cannot tell the two apart.
const referenceMatcher = (candidate: any, canon: any, opts: any) => ({
	pruned: false,
	signals: matcher.matchSignalsReference(candidate, canon, opts),
});

const withMatcher = async (fn: () => any, useReference: boolean) => {
	const original = matcher.matchSignals;
	if (useReference) matcher.matchSignals = referenceMatcher;
	try {
		return await fn();
	} finally {
		matcher.matchSignals = original;
	}
};

// The comparison deliberately drops the candidate objects (identical inputs) and
// keeps only what a consumer can see: which pair, which tier, which confidence,
// which reason. Confidence is compared EXACTLY — a computed pair takes the same
// arithmetic path in both runs.
const fix = (x: number) => (typeof x === "number" ? Number(x.toFixed(12)) : x);
const nameOf = (c: any) => (c ? `${c.path}#${c.name}` : null);
const pairRow = (m: any) => ({
	left: nameOf(m.app),
	right: nameOf(m.canon ?? m.peer),
	tier: m.tier ?? m.decision?.tier ?? null,
	confidence: fix(m.decision?.confidence),
	reason: m.reason ?? m.decision?.reason ?? null,
	isError: m.decision?.isError ?? null,
	vetoes: m.decision?.vetoes ?? null,
});
const rows = (list: any[]) => list.map(pairRow);
const partRows = (list: any[]) =>
	list.map((f) => ({
		owner: f.part.owner,
		line: f.part.line,
		best: pairRow(f.best),
		alt: f.alt ? pairRow(f.alt) : null,
	}));

const parity = async (label: string, fn: () => any, summarize: (v: any) => any) => {
	const reference = summarize(await withMatcher(fn, true));
	const staged = summarize(await withMatcher(fn, false));
	expect(staged, label).toEqual(reference);

	return { reference, staged };
};

// ── THE BRANCHES BY WHICH A PAIR CAN REACH A REPORT ─────────────────────────

describe("staged bound — no reported pair is lost on any reporting branch", () => {
	it("branch A/B: CLI app↔canon matches — error and warn tiers are identical", async () => {
		const { staged } = await parity("matchPairs (defaults)", () => main.matchPairs(appUtils, canonUtils, config), rows);
		expect(staged.length).toBeGreaterThan(0);
		expect(staged.some((r: any) => r.tier === TIER.Error)).toBe(true);
		expect(staged.some((r: any) => r.tier === TIER.Warn)).toBe(true);
	});

	it("branch A/B again with a moved floor: custom thresholds", async () => {
		// A tighter floor prunes MORE pairs; a looser one prunes fewer. Both must
		// agree with the unconditional run — the floor is read through the same
		// resolver `decide` uses.
		for (const thresholds of [
			{ error: 0.5, warn: 0.35 },
			{ error: 0.85, warn: 0.8 },
		]) {
			const scoped = buildConfig({ thresholds });
			await parity(
				`matchPairs (thresholds ${JSON.stringify(thresholds)})`,
				() => main.matchPairs(appUtils, canonUtils, scoped),
				rows,
			);
		}
	});

	it("branch A/B with a decisive single group: custom weights", async () => {
		// With every weight on one group the bound is exact after that group: the
		// remaining groups cannot move the average at all. Still no finding lost.
		for (const weights of [
			{ signature: 1, structure: 0, ast: 0, controlFlow: 0 },
			{ signature: 0.05, structure: 0.05, ast: 0.05, controlFlow: 0.85 },
		]) {
			const scoped = buildConfig({ weights });
			await parity(
				`matchPairs (weights ${JSON.stringify(weights)})`,
				() => main.matchPairs(appUtils, canonUtils, scoped),
				rows,
			);
		}
	});

	it("branch C: partial candidates — parts (findParts) keep their best and alternate", async () => {
		const canon = canonUtils;
		const { staged } = await parity(
			"findParts",
			() => {
				const out: any[] = [];
				for (const { file, rel } of main.collectFiles(
					["tests/duplicates"],
					pluginDir,
					() => false,
					undefined,
					undefined,
				).files) {
					out.push(...main.findParts(file, rel, canon, config));
				}

				return out;
			},
			partRows,
		);
		expect(staged.length).toBeGreaterThan(0);
	});

	it("branch D: app↔app pairs (matchAppPairs) are identical", async () => {
		const slice = appUtils.slice(0, 120);
		await parity("matchAppPairs", () => main.matchAppPairs(slice, config), rows);
	});

	it("branch E: the ESLint rule reports the same diagnostics", async () => {
		// The rule reads a catalog from disk and reports the single best tiered
		// match per function; a pruned pair must not change WHICH match that is.
		const utils: any[] = [];
		for (const name of fs
			.readdirSync(canonDir)
			.filter((f) => f.endsWith(".ts"))
			.sort()) {
			const abs = path.join(canonDir, name);
			for (const d of parseFunctions(abs))
				utils.push({ ...buildCandidate(d, {}), path: path.relative(pluginDir, abs).split(path.sep).join("/") });
		}
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uu-staged-"));
		const catalogPath = path.join(dir, "utils-catalog.json");
		fs.writeFileSync(catalogPath, JSON.stringify({ generatedAt: "test", utils }), "utf8");
		tmpDirs.push(dir);

		const rule = plugin.rules["utils-uniqueness"];
		const runRule = (fileRel: string) => {
			const filename = path.join(pluginDir, fileRel);
			const messages: any[] = [];
			const handlers = rule.create({
				filename,
				cwd: pluginDir,
				options: [
					{
						catalogPath,
						utilsFolder: [path.relative(pluginDir, canonDir).split(path.sep).join("/")],
						thresholds: { error: 0.7, warn: 0.6 },
					},
				],
				getFilename: () => filename,
				report: (desc: any) => messages.push({ line: desc.loc?.start?.line ?? null, message: desc.message }),
			});
			handlers["Program:exit"]();

			return messages;
		};

		for (const file of [
			"tests/duplicates/numberDups.ts",
			"tests/duplicates/stringDups.ts",
			"tests/duplicates/nestedAnonDups.ts",
		]) {
			const { staged } = await parity(
				`rule ${file}`,
				() => runRule(file),
				(v) => v,
			);
			if (file === "tests/duplicates/numberDups.ts") expect(staged.length).toBeGreaterThan(0);
		}
	});
});

// ── THE INVARIANT ITSELF, PAIR BY PAIR ──────────────────────────────────────
// Seeded sampling of app×canon (and app×app) pairs, three configurations. For
// every pair: pruned ⇒ the unconditional run has no tier AND the confidence is a
// full epsilon below the floor; not pruned ⇒ the verdict is identical.
const seeded = (seed: number) => () => {
	seed = (seed * 1664525 + 1013904223) % 4294967296;

	return seed / 4294967296;
};
const sample = <T>(items: T[], count: number, rand: () => number): T[] => {
	const copy = [...items];
	for (let i = copy.length - 1; i > 0; i -= 1) {
		const j = Math.floor(rand() * (i + 1));
		[copy[i], copy[j]] = [copy[j], copy[i]];
	}

	return copy.slice(0, count);
};

describe("staged bound — the prune is a proof, not a shortcut", () => {
	const sweepConfigs = () => [
		{ label: "defaults", opts: config },
		{ label: "loose", opts: buildConfig({ thresholds: { error: 0.5, warn: 0.3 } }) },
		{
			label: "ast-heavy",
			opts: buildConfig({ weights: { signature: 0.05, structure: 0.05, ast: 0.85, controlFlow: 0.05 } }),
		},
	];

	it("every pruned pair is below the floor; every other verdict is unchanged", async () => {
		const rand = seeded(20260101);
		const pairs: Array<[any, any]> = [];
		for (const app of sample(appUtils, 90, rand)) {
			for (const canon of sample(canonUtils, 8, rand)) pairs.push([app, canon]);
		}
		expect(pairs.length).toBeGreaterThan(200);

		let pruned = 0;
		let computed = 0;
		let reported = 0;
		const stages = new Map<string, number>();

		for (const { label, opts } of sweepConfigs()) {
			const o = {
				weights: opts.weights,
				thresholds: opts.thresholds,
				limits: opts.limits,
				reliability: opts.weights?.evidence,
			};
			const floor = Math.min(...(Object.values(resolveThresholds(o)) as number[]));
			for (const [app, canon] of pairs) {
				const reference = matcher.matchSignalsReference(app, canon, o);
				const referenceDecision = decide(app, canon, {
					signals: reference,
					weights: o.weights,
					thresholds: o.thresholds,
				});
				const staged = matcher.matchSignals(app, canon, o);
				const at = `${label}: ${app.path}#${app.name} ↔ ${canon.path}#${canon.name}`;
				if (staged.pruned) {
					pruned += 1;
					// the tier the pair would have had: none
					expect(referenceDecision.tier, at).toBe(null);
					// …and not by a hair: the bound has to be strictly below the floor
					expect(floor - referenceDecision.confidence > 1e-9, at).toBe(true);
					// WHERE it was pruned — replayed from the ORACLE's own scores so the
					// test does not trust the code it is checking.
					const stage = stageOfPrune(app, reference, o);
					expect(stage, at).not.toBe(null);
					stages.set(stage as string, (stages.get(stage as string) ?? 0) + 1);
				} else {
					computed += 1;
					const decision = decide(app, canon, {
						signals: staged.signals,
						weights: o.weights,
						thresholds: o.thresholds,
					});
					expect({ ...decision, signals: null }, at).toEqual({ ...referenceDecision, signals: null });
					if (decision.tier) reported += 1;
				}
			}
		}

		// The sweep has to actually exercise both outcomes, or it proves nothing.
		expect(reported).toBeGreaterThan(0);
		expect(computed).toBeGreaterThan(reported);
		expect(pruned).toBeGreaterThan(0);
		// Every prune lands BEFORE control flow — the O(n·m) group is the one the
		// bound exists to skip.
		expect([...stages.keys()].sort()).not.toContain(SIGNAL.ControlFlow);
	});

	it("a pair that cannot even match a signature is pruned after one group", () => {
		// A one-liner against a long unrelated body: signature and structure are
		// far below anything a floor of 0.65 could recover from.
		const tiny = appUtils.find((c: any) => c.nodes <= 8) ?? appUtils[0];
		const big = appUtils.reduce((a: any, b: any) => (b.nodes > a.nodes ? b : a), appUtils[0]);
		const o = { weights: undefined, thresholds: undefined };
		const reference = matcher.matchSignalsReference(tiny, big, o);
		const referenceDecision = decide(tiny, big, { signals: reference, weights: o.weights, thresholds: o.thresholds });
		const staged = matcher.matchSignals(tiny, big, o);
		expect(referenceDecision.tier).toBe(null);
		expect(staged.pruned).toBe(true);
	});
});

// Replays the production fold order on the ORACLE's scores: the first group after
// which the bound falls below the floor. Mirrors matcher/index.ts exactly, and is
// only as trusted as the generic bound it drives (which has its own tests in
// packages/utils/tests/algos.test.ts).
const stageOfPrune = (candidate: any, signals: any, opts: any): string | null => {
	const thresholds = resolveThresholds(opts);
	const bound = createStagedBound({
		weights: resolveWeights(opts),
		floor: Math.min(thresholds[TIER.Error], thresholds[TIER.Warn]),
		inapplicable: candidate.partial ? GROUPS.filter((key: string) => applicableOf(candidate)[key] === false) : [],
	});
	if (!bound.fold(SIGNAL.Signature, { score: signals.signature.score })) return SIGNAL.Signature;
	if (
		!bound.fold(SIGNAL.Structure, { score: signals.structure.score, applicable: signals.structure.evidence.applicable })
	)
		return SIGNAL.Structure;
	if (!bound.fold(SIGNAL.Ast, { score: signals.ast.score })) return SIGNAL.Ast;

	return null;
};
