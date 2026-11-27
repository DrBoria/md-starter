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

import { candidateKey } from "./normalize/candidate.js";

// The report layer (and with it the compiled React bundle it inlines) is loaded
// only when a page is actually written: a plain `pnpm lint` never pays for it.
const lazyRequire = createRequire(__filename);

type Match = {
	app: { path?: string; name?: string; line?: number; column?: number };
	canon: { path?: string; name?: string; line?: number; column?: number };
	decision: { tier?: string };
	reason?: string;
};

type Bucket = {
	repoRoot: string;
	outPath: string;
	config: Record<string, unknown> & { utilsFolder?: string[]; exportPath?: string };
	files: Set<string>;
	matches: Map<string, Match>;
	apps: Map<string, unknown>;
	canons: Map<string, unknown>;
	appCount: number;
	canonCount: number;
	timer: ReturnType<typeof setTimeout> | null;
	dirty: boolean;
};

const buckets = new Map<string, Bucket>();
let exitHookInstalled = false;

// `@md-code/sections` is an OPTIONAL peer of this package: the report layer needs
// it (the page inlines the section components), nothing else does, and dragging a
// React tree into every consumer of a lint rule is not a fair trade. The require
// below is the only place that misses it, so the sentence lives here.
export const loadReportLayer = () => {
	try {
		return lazyRequire("./report/user-report");
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);

		if (!message.includes("@md-code/sections")) throw error;
		// Only the first line: the rest of a Node resolution failure is a require
		// stack from THIS package, which says nothing to the person reading it.
		throw new Error(
			`the overview page needs the optional peer dependency @md-code/sections (${message.split("\n")[0]}); ` +
				"install it, or drop overviewPath / --overview to run without a page",
		);
	}
};

const writeBucket = (bucket: Bucket): void => {
	// The report layer collects from `comp` — the ONE payload shape the rule and
	// the CLI share.
	const { collectOverviewData, writeOverview } = loadReportLayer();
	const comp = {
		matches: [...bucket.matches.values()],
		appUtils: [...bucket.apps.values()],
		canonUtils: [...bucket.canons.values()],
		layerFolders: bucket.config.utilsFolder ?? [],
		files: bucket.files.size,
		appCount: bucket.appCount,
		canonCount: bucket.canonCount,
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
			process.stderr.write(`[utils-uniqueness] could not write ${bucket.outPath}: ${message}\n`);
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
		apps: new Map(),
		canons: new Map(),
		appCount: 0,
		canonCount: 0,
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

// One linted file, whether or not it found anything: "files scanned", the
// candidates examined and the catalog size are the run's numbers, not one
// file's, and the page states them in its header.
const recordFile = (bucket: Bucket | null, relPath: string, canons: number, candidates: number): void => {
	if (!bucket) return;
	bucket.files.add(relPath);
	if (canons > bucket.canonCount) bucket.canonCount = canons;
	bucket.appCount += candidates;
	bucket.dirty = true;
};

// One reported duplicate. The same finding can arrive twice (an ancestor folder
// and its parent both enabling the rule), so matches are keyed by the pair they
// name: a repeat replaces instead of piling up.
const recordMatch = (bucket: Bucket | null, match: Match): void => {
	if (!bucket) return;
	bucket.matches.set(`${candidateKey(match.app)}=>${candidateKey(match.canon)}`, match);
	bucket.apps.set(candidateKey(match.app), match.app);
	bucket.canons.set(candidateKey(match.canon), match.canon);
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
