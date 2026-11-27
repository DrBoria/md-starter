"use strict";

// The overview file, written BY THE RULE.
//
// A lint run visits every file once, calling the rule's `create()` per file, so
// the rule has no "end of run" hook of its own. Findings are therefore
// ACCUMULATED here — one bucket per (repo root, output path) — and the page is
// written on the way out from a process exit hook: one debounced write while the
// run continues, one final write on exit. That is what lets `pnpm lint:overview`
// name the file in the ESLint config and get it, with no separate step.
//
// The page is the SAME self-contained HTML the CLI's `--overview` writes; the
// CLI stays a manual entry point (the rule is the pipeline one).
//
// The write is atomic (temp file in the same folder, then rename): a reader
// opening the page mid-write — or a second run replacing it — never sees half a
// document.

import * as path from "node:path";
import * as fs from "node:fs";
import { createRequire } from "node:module";

// The report layer (and with it the compiled React bundle it inlines) is loaded
// only when a page is actually written: a plain `pnpm lint` never pays for it.
const lazyRequire = createRequire(__filename);

type Entity = { name?: string; sourceFile?: string; line?: number; kind?: string };

// One matched pair. Entities compares SYMMETRICALLY (`a`/`b`, no canonical
// side), and the rule keeps the pair's own numbers: the confidence the match
// scored, the verdict tier and the reason sentence.
type Match = {
	a: Entity;
	b: Entity;
	confidence?: number;
	tier?: string;
	reason?: string;
};

type Bucket = {
	repoRoot: string;
	outPath: string;
	config: Record<string, unknown>;
	files: Set<string>;
	matches: Map<string, Match>;
	entities: Map<string, Entity>;
	entityCount: number;
	timer: ReturnType<typeof setTimeout> | null;
	dirty: boolean;
};

// The identity of an entity, and of a pair: the report layer looks entities up
// by `path#name`, and a pair is the two of them.
const entityKey = (item: Entity | null | undefined): string => `${item?.sourceFile ?? ""}#${item?.name ?? ""}`;

const buckets = new Map<string, Bucket>();
let exitHookInstalled = false;

const writeBucket = (bucket: Bucket): void => {
	// The report layer collects from `comp` — the ONE payload shape the rule and
	// the CLI share. `describeComp` turns each match into a finding, so every
	// match is handed over with the `decision` the report reads its numbers from:
	// the rule keeps the confidence, the tier and the reason, which is exactly
	// what this page states per pair.
	const { collectOverviewData, writeOverview } = lazyRequire("./report/user-report");
	const matches = [...bucket.matches.values()].map((match) => ({
		...match,
		decision: {
			confidence: match.confidence ?? null,
			tier: match.tier ?? null,
			reason: match.reason ?? null,
			weights: {},
			signals: {},
			contributions: {},
			evidencing: [],
			shared: [],
		},
	}));
	const comp = {
		matches,
		entities: [...bucket.entities.values()],
		files: bucket.files.size,
		entityCount: bucket.entityCount,
		ignoredMembers: bucket.config.ignoredMembers ?? [],
		tuning: bucket.config.tuning ?? {},
	};
	const data = collectOverviewData({
		comp,
		repoRoot: bucket.repoRoot,
		config: bucket.config,
		catalogPath: path.resolve(bucket.repoRoot, String(bucket.config.exportPath ?? "")),
	});
	const temp = `${bucket.outPath}.tmp`;
	writeOverview(data, temp);
	fs.renameSync(temp, bucket.outPath);
	bucket.dirty = false;
};

const flushReports = (): void => {
	for (const bucket of buckets.values()) {
		if (!bucket.dirty) continue;
		try {
			writeBucket(bucket);
		} catch (error) {
			// A page is a convenience — it must not break the lint — but a SILENT
			// failure leaves the previous file in place looking up to date, so the
			// reason is stated.
			const message = error instanceof Error ? error.message : String(error);
			process.stderr.write(`[entities-uniqueness] could not write ${bucket.outPath}: ${message}\n`);
		}
	}
};

const installExitHook = (): void => {
	if (exitHookInstalled) return;
	exitHookInstalled = true;
	// Unconditional: the debounced write may already have run mid-lint, and
	// skipping this one would leave the last files' findings out of the page.
	process.once("exit", () => {
		for (const bucket of buckets.values()) bucket.dirty = true;
		flushReports();
	});
};

const newBucket = (config: Bucket["config"], outPath: string): Bucket => {
	const bucket: Bucket = {
		repoRoot: String(config.root ?? ""),
		outPath,
		config,
		files: new Set(),
		matches: new Map(),
		entities: new Map(),
		entityCount: 0,
		timer: null,
		dirty: false,
	};
	buckets.set(`${bucket.repoRoot}\u0000${outPath}`, bucket);
	installExitHook();

	return bucket;
};

// The bucket for this run's output path, or null when the run did not ask for a
// page (`overviewPath` unset — the plain `pnpm lint` case).
const overviewFor = (config: { root?: string; overviewPath?: string | null }): Bucket | null => {
	if (!config || !config.overviewPath) return null;
	const repoRoot = String(config.root ?? "");
	const outPath = path.resolve(repoRoot, config.overviewPath);

	return buckets.get(`${repoRoot}\u0000${outPath}`) ?? newBucket(config, outPath);
};

// One linted file, whether or not it found anything: "files scanned" and the
// catalog size are the run's numbers, not one file's, and the page states them
// in its header.
const recordFile = (bucket: Bucket | null, relPath: string, entities: number): void => {
	if (!bucket) return;
	bucket.files.add(relPath);
	if (entities > bucket.entityCount) bucket.entityCount = entities;
	bucket.dirty = true;
};

// One matched pair. The same pair can be reached from both of its sides (each
// file is linted in turn), so matches are keyed by the two entities they name: a
// repeat replaces instead of piling up.
const recordMatch = (bucket: Bucket | null, match: Match): void => {
	if (!bucket) return;
	bucket.matches.set(`${entityKey(match.a)}=>${entityKey(match.b)}`, match);
	if (match.a) bucket.entities.set(entityKey(match.a), match.a);
	if (match.b) bucket.entities.set(entityKey(match.b), match.b);
	bucket.dirty = true;
	if (bucket.timer) clearTimeout(bucket.timer);
	bucket.timer = setTimeout(() => {
		bucket.timer = null;
		flushReports();
	}, 1000);
	// The debounced write must never keep a finished lint run alive.
	if (typeof bucket.timer.unref === "function") bucket.timer.unref();
};

export { overviewFor, recordFile, recordMatch };
