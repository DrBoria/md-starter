import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

// PARITY — the blocked scan against the brute force.
//
// `matchPairs` / `findCandidates` enumerate only the pairs that share a feature
// and cut the rest on a proven upper bound (see matcher/blocking.ts). Their
// reference implementations (`matchPairsReference` / `findCandidatesReference`)
// are the O(n²) originals, kept as the oracle: every test here asserts that the
// two agree EXACTLY — same pairs, same order, same tiers, same confidences, same
// candidate kinds — so a lost reportable pair shows up as a diff, not as a
// silently thinner report.
const require = createRequire(import.meta.url);
const main = require("../dist/main.js");
const candidates = require("../dist/matcher/candidates.js");
const { decideFacts } = require("../dist/decision-maker.js");
const { resolveTuning } = require("../dist/tuning.js");
const { ensureCorpus } = await import("../../utils-uniqueness/scripts/corpus.mjs");

const pluginDir = process.cwd();

const configFor = (root: string, roots: string[]) => {
	const tuning = resolveTuning({});

	return {
		root,
		roots,
		files: null,
		weights: tuning.weights,
		thresholds: tuning.thresholds,
		tuning,
		ignoredMembers: [],
		include: [],
		exclude: [],
		requireExported: false,
		exts: [".ts", ".tsx"],
		ignoreDirs: [],
		verbose: false,
		out: null,
	};
};

/** A stable, order-insensitive description of a match list — plus its order. */
const describeMatches = (matches) =>
	matches.map((m) => ({
		pair: [m.a.sourceFile + "#" + m.a.name, m.b.sourceFile + "#" + m.b.name].join(" :: "),
		tier: m.tier,
		confidence: m.decision.confidence,
		isError: m.decision.isError,
	}));

const describeCandidates = (list) =>
	list.map((c) => ({
		pair: [c.a.sourceFile + "#" + c.a.name, c.b.sourceFile + "#" + c.b.name].join(" :: "),
		kind: c.kind,
		rawMetrics: c.rawMetrics,
	}));

const candidatesOf = (entities, config) =>
	candidates.findCandidates(entities, { ignoredMembers: config.ignoredMembers, tuning: config.tuning });
const candidatesReferenceOf = (entities, config) =>
	candidates.findCandidatesReference(entities, { ignoredMembers: config.ignoredMembers, tuning: config.tuning });

/** Write a set of sources to a temp dir and extract their entities. */
const extractFrom = (dir: string, sources: Record<string, string>) => {
	fs.mkdirSync(dir, { recursive: true });
	const files = Object.keys(sources).map((rel) => {
		const file = path.join(dir, rel);
		fs.mkdirSync(path.dirname(file), { recursive: true });
		fs.writeFileSync(file, sources[rel] ?? "");

		return { file, rel };
	});
	const config = configFor(dir, ["."]);

	return { entities: main.extractEntities(files, config, {}), config };
};

/** The facts the candidate list produces — the shape the report consumes. */
const describeFacts = (list, config) =>
	decideFacts(list, {
		weights: config.weights,
		thresholds: config.thresholds,
		tuning: config.tuning,
		ignoredMembers: config.ignoredMembers,
	}).map((f: any) => ({
		type: f.type,
		left: (f.parent ?? f.left).id,
		right: (f.child ?? f.right).id,
		score: f.score,
		rawMetrics: f.rawMetrics,
		suggest: f.suggest ?? null,
		shared: f.shared ?? null,
	}));

/** Both implementations on one entity set, asserted to agree exactly. */
const expectParity = (entities, config) => {
	const reference = main.matchPairsReference(entities, config);
	const blocked = main.matchPairs(entities, config);
	expect(describeMatches(blocked)).toEqual(describeMatches(reference));
	const blockedCandidates = candidatesOf(entities, config);
	const referenceCandidates = candidatesReferenceOf(entities, config);
	expect(describeCandidates(blockedCandidates)).toEqual(describeCandidates(referenceCandidates));
	// Two candidates ⇒ two facts: the fact set has to match too.
	expect(describeFacts(blockedCandidates, config)).toEqual(describeFacts(referenceCandidates, config));

	return reference;
};

describe("blocking — the blocked scan matches the brute force", () => {
	it("reproduces every fixture pair, tier and confidence", { timeout: 180_000 }, () => {
		const config = main.buildConfig(pluginDir, null, {
			roots: ["tests/duplicates", "tests/NOT_duplicates"],
			thresholds: null,
			weights: null,
			verbose: false,
			out: null,
			requireExported: false,
			include: null,
		});
		const entities = main.extractEntities(main.collectFiles(config.roots, config.root, config).files, config, {});
		expect(entities.length).toBeGreaterThan(100);

		const reference = expectParity(entities, config);
		// The fixtures are known to report a real list: a broken (over-pruning)
		// scan would make both sides empty and pass vacuously otherwise.
		expect(reference.length).toBeGreaterThan(100);
	});

	it("reproduces every pair of the perf corpus at full size 200", { timeout: 300_000 }, () => {
		const root = path.join(os.tmpdir(), "eu-blocking-parity");
		const corpus = ensureCorpus(root, 200);
		const config = configFor(corpus, ["src/gen"]);
		const files = main.collectFiles(config.roots, config.root, config).files;
		const entities = main.extractEntities(files, config, {});
		expect(entities.length).toBeGreaterThan(500);

		const reference = expectParity(entities, config);
		expect(reference.length).toBeGreaterThan(200);
	});

	it("reproduces every pair of three random subsets of a larger corpus", { timeout: 300_000 }, () => {
		const root = path.join(os.tmpdir(), "eu-blocking-parity-subsets");
		const corpus = ensureCorpus(root, 320);
		const config = configFor(corpus, ["src/gen"]);
		const files = main.collectFiles(config.roots, config.root, config).files;
		const entities = main.extractEntities(files, config, {});
		expect(entities.length).toBeGreaterThan(250);

		// A fixed LCG: the subsets are random in shape but identical on every run,
		// so a failure is reproducible.
		let seed = 0x5eed;
		const random = () => {
			seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;

			return seed / 0x100000000;
		};
		for (let round = 0; round < 3; round += 1) {
			const subset = entities.filter(() => random() < 0.25);
			expect(subset.length).toBeGreaterThan(50);
			expectParity(subset, config);
		}
	});
});

describe("blocking — every off-blend verdict survives the cut", () => {
	// `decide` has fast paths that bypass the weighted blend entirely; each one is
	// a way for a pair with a LOW blend bound to be reportable all the same. The
	// pruner must keep every one of them.
	it("A1 alias — the alias pair bypasses the blend", async () => {
		const dir = path.join(os.tmpdir(), "eu-blocking-a1");
		const { entities, config } = extractFrom(dir, {
			"a.ts": "export type DocumentId = string;\nexport interface Doc { id: DocumentId; }\n",
			"b.ts": "import type { DocumentId } from './a';\nexport type DocId = DocumentId;\nexport type Handle = DocId;\n",
		});
		const reference = expectParity(entities, config);
		expect(reference.some((m) => m.tier === "alias")).toBe(true);
	});

	it("A2 sameValueSet — equal literal sets", async () => {
		const dir = path.join(os.tmpdir(), "eu-blocking-a2");
		const { entities, config } = extractFrom(dir, {
			"a.ts": 'export type Status = "idle" | "busy" | "done";\n',
			"b.ts": 'export type Phase = "idle" | "busy" | "done";\n',
		});
		const reference = expectParity(entities, config);
		expect(reference.some((m) => m.decision.confidence === 0.95)).toBe(true);
	});

	it("A3 store model copy — a store holds a copy of a type with >= 3 fields", async () => {
		const dir = path.join(os.tmpdir(), "eu-blocking-a3");
		const { entities, config } = extractFrom(dir, {
			"a.ts": [
				"export interface UserRecord { id: string; name: string; email: string; role: string; }",
				"export class UserStore {",
				"  current: { id: string; name: string; email: string; role: string } = { id: '', name: '', email: '', role: '' };",
				"}",
				"",
			].join("\n"),
			"b.ts": "export interface AccountRecord { id: string; name: string; email: string; role: string; }\n",
		});
		const reference = expectParity(entities, config);
		expect(reference.length).toBeGreaterThan(0);
	});

	it("A4 identical value trees — a renamed copy", async () => {
		const dir = path.join(os.tmpdir(), "eu-blocking-a4");
		const { entities, config } = extractFrom(dir, {
			"a.ts": 'export const defaultsLong = { host: "localhost", port: 8080, secure: true, retries: [1, 2, 3] };\n',
			"b.ts": 'export const fallbacksLong = { host: "localhost", port: 8080, secure: true, retries: [1, 2, 3] };\n',
		});
		const reference = expectParity(entities, config);
		expect(reference.some((m) => m.decision.confidence === 0.93)).toBe(true);
	});

	it("A5 values only — a partly matching value tree and no structure", async () => {
		const dir = path.join(os.tmpdir(), "eu-blocking-a5");
		const { entities, config } = extractFrom(dir, {
			"a.ts": 'export const serverConfigLong = { host: "localhost", port: 8080, secure: true, retries: [1, 2, 3] };\n',
			"b.ts": 'export const clientConfigLong = { host: "localhost", port: 8080, secure: false, retries: [1, 2, 3] };\n',
		});
		const reference = expectParity(entities, config);
		expect(reference.length).toBeGreaterThan(0);
	});

	it("A6 identical shape — same fields and types, different values", async () => {
		const dir = path.join(os.tmpdir(), "eu-blocking-a6");
		const { entities, config } = extractFrom(dir, {
			"a.ts": "export interface userProfileData { id: string; name: string; email: string; }\n",
			"b.ts": "export interface userProfileInfo { id: string; name: string; email: string; }\n",
		});
		const reference = expectParity(entities, config);
		expect(reference.length).toBeGreaterThan(0);
	});

	it("A7 blend — the common case still reports", async () => {
		const dir = path.join(os.tmpdir(), "eu-blocking-a7");
		const { entities, config } = extractFrom(dir, {
			"a.ts":
				"export interface UserShape { id: string; name: string; createdAt: string; }\nexport interface Twin { id: string; name: string; createdAt: string; }\n",
		});
		const reference = expectParity(entities, config);
		expect(reference.some((m) => m.decision.confidence >= 0.6)).toBe(true);
	});
});

describe("blocking — no reportable pair is lost on a mixed corpus", () => {
	it("keeps every pair the brute force reports when entities are dense and repetitive", { timeout: 120_000 }, () => {
		const dir = path.join(os.tmpdir(), "eu-blocking-dense");
		const sources: Record<string, string> = {};
		// Dense, repetitive module set: shared property names, ceremony-prefixed
		// methods, shared heritage and near-identical value trees — the features
		// that are "hot" enough to dominate a real scan.
		for (let i = 0; i < 40; i += 1) {
			sources[`m${i}.ts`] = [
				`export interface Payload${i} { id: string; name: string; kind: string; tag: string; }`,
				`export interface Envelope${i} { id: string; name: string; kind: string; body: Payload${i}; }`,
				`export class Service${i} { fetch(id: string) { return id; } save(v: Payload${i}) { return v; } list() { return []; } }`,
				`export class Service${i}Adapter extends Service${i} { flush() {} close() {} }`,
				`export const options${i} = { retry: 3, timeout: 100, label: "shared", nested: { a: 1, b: 2 } };`,
				`export interface Handler${i} { id: string; name: string; kind: string; }\n`,
			].join("\n");
		}
		for (let i = 0; i < 20; i += 1) {
			sources[`shared${i}.ts`] = [
				"export interface Payload { id: string; name: string; kind: string; tag: string; }",
				"export class Service { fetch(id: string) { return id; } save(v: Payload) { return v; } list() { return []; } }",
				`export const options = { retry: 3, timeout: 100, label: "shared", nested: { a: 1, b: 2 } };\n`,
			].join("\n");
		}
		const { entities, config } = extractFrom(dir, sources);
		expect(entities.length).toBeGreaterThan(250);
		const reference = expectParity(entities, config);
		expect(reference.length).toBeGreaterThan(500);
	});
});
