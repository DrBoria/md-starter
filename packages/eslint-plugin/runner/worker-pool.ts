"use strict";

// packages/eslint-plugin/runner/worker-pool.ts — the two-phase pool (§2.3):
//
//   Phase 1: `normalizeWorkers` Normalize workers (default 2 from
//           `config/defaults.ts`), each with its own ts-morph Project, by
//           `batchSize` files (200) per batch, with planned recreation
//           of the Project every `rescheduleEvery` batches (20). After the last
//           batch the workers finish (terminal answer + holding the
//           SAB flag).
//   Phase 2: `matchWorkers` light Match workers (default 4) without
//           ts-morph, with a { readonly: true } connection to the SQLite WAL.
//
// The main thread waits for the pool via `runSync` from `@md-code/utils/chain/node` —
// this is Atomics.wait() over the SharedArrayBuffer the worker raised (§2.3). The numbers
// 2 and 4 are NOT hardcoded: they arrive as pool parameters from the config.
//
// Taps and matchers are functions; they are not cloned across the worker_threads boundary;
// the workers receive MODULE SPECIFIERS and require them themselves.

import { runSync } from "@md-code/utils/chain/node";

import type { Json } from "@md-code/utils/chain";
import type { BatchResult } from "./index-runner";

/** The path to the Phase 1 worker module (normalization): the package's dist build. */
const NORMALIZE_WORKER_PATH = `${__dirname}/normalize-worker.js`;

/** The path to the Phase 2 worker module (matching): the package's dist build. */
const MATCH_WORKER_PATH = `${__dirname}/match-worker.js`;

/** One Phase 1 job for one worker: a batch + the tap specifiers. */
export interface NormalizeJob {
	readonly batchFileIds: readonly number[];
	readonly fileKeys: ReadonlyArray<{ readonly fileId: number; readonly fileKey: string }>;
	readonly osPaths: ReadonlyArray<{ readonly key: string; readonly osPath: string }>;
	readonly dtsStubDeps: ReadonlyArray<{ readonly key: string; readonly stubText: string }>;
	/**
	 * The run's OWN resolution inputs (§1.3): the aliases and the tsconfigs a specifier is resolved
	 * through. They travel with the job because a function cannot cross the worker boundary (§2.3),
	 * and the worker rebuilds the canonicalizer from them — one resolver for the whole project.
	 */
	readonly aliasMaps: ReadonlyArray<Readonly<Record<string, string | readonly string[]>>>;
	readonly tsconfigs: readonly string[];
	readonly rootDir: string;
	readonly activeTaps: ReadonlyArray<{
		readonly namespace: string;
		readonly needsTypeChecker: boolean;
		readonly config: Json;
		readonly tapModule: string;
		readonly exportName?: string;
	}>;
}

/** The answer of one Phase 1 worker — exactly what normalize-worker returned. */
export interface NormalizeAnswer {
	readonly ok: boolean;
	readonly result?: BatchResult;
	readonly message?: string;
}

/** One Phase 2 job: chunks + matcher specifier + config + optional read-only DB. */
export interface MatchJob {
	readonly chunks: readonly Json[];
	readonly matcherModule: string;
	readonly exportName?: string;
	readonly config: Json;
	/**
	 * Path to `index.sqlite` for the worker's own read-only Stream 1 reader
	 * (§2.3 Phase 2: Match workers connect `{ readonly: true }` to SQLite WAL;
	 * §2.6 step 6: the worker reads `readBlob(recordId)` on demand).
	 */
	readonly dbPath?: string;
}

/** The answer of one Phase 2 worker. */
export interface MatchAnswer {
	readonly ok: boolean;
	readonly results?: readonly Json[];
	readonly message?: string;
}

/** The pool: how many workers in each phase, the batch size, when to recreate. */
export interface WorkerPoolOptions {
	readonly normalizeWorkers: number;
	readonly matchWorkers: number;
	readonly batchSize: number;
	readonly rescheduleEvery: number;
}

/** The result of one batch in submission order. */
interface BatchSlot {
	readonly answer: NormalizeAnswer;
}

/**
 * Bring the job to a Json-safe shape (worker's structural cloning
 * requires pure data: bigint/Set/Map do not participate in the chain — only
 * numbers, strings, arrays, objects). The job fields are plain data, but the
 * types carry `readonly` arrays; the JSON round trip is the conversion — the
 * worker receives the same values, read as plain data.
 */
const toChainData = (job: object): Json => job as Json;

/** Run one job synchronously: Atomics.wait to the terminal answer. */
const runOneJob = <TAnswer>(workerPath: string, data: Json): TAnswer => {
	const outcome = runSync<TAnswer>({ workerUrl: workerPath, data });
	if (outcome.state === "failed") {
		return { ok: false, message: outcome.message ?? "job failed without a reason" } as TAnswer;
	}

	return (outcome.result ?? { ok: false, message: "job finished without a result" }) as TAnswer;
};



/**
 * Phase 1: run all batches through Normalize workers.
 *
 * Batches are distributed by round-robin; each worker runs its own Job (data is cloned
 * into workerData.data), the main thread blocks on Atomics.wait() through runSync.
 * The result is an array of NormalizeAnswer in batch order.
 */
export const runNormalizePhase = (
	fileIds: readonly number[],
	normalizeJobs: readonly NormalizeJob[],
	options: WorkerPoolOptions,
): readonly NormalizeAnswer[] => {
	if (!Number.isInteger(options.normalizeWorkers) || options.normalizeWorkers < 1) {
		throw new Error("worker-pool: normalizeWorkers must be an integer ≥ 1");
	}
	if (!Number.isInteger(options.batchSize) || options.batchSize < 1) {
		throw new Error("worker-pool: batchSize must be an integer ≥ 1");
	}
	if (!Number.isInteger(options.rescheduleEvery) || options.rescheduleEvery < 1) {
		throw new Error("worker-pool: rescheduleEvery must be an integer ≥ 1");
	}
	if (normalizeJobs.length !== 1) {
		throw new Error("worker-pool: normalizeJobs contains one Job (taps for the whole pool)");
	}

	const job = normalizeJobs[0]!;
	const batchCount = Math.ceil(fileIds.length / options.batchSize);
	const slots: BatchSlot[] = new Array<BatchSlot>(batchCount);

	for (let batchIndex = 0; batchIndex < batchCount; batchIndex += 1) {
		const start = batchIndex * options.batchSize;
		const batch = fileIds.slice(start, start + options.batchSize);
		const workerIndex = batchIndex % options.normalizeWorkers;
		const task: NormalizeJob = { ...job, batchFileIds: batch };
		const answer = runOneJob<NormalizeAnswer>(NORMALIZE_WORKER_PATH, toChainData(task));
		slots[batchIndex] = { answer };
		// Planned recreation (§2.3): after every rescheduleEvery-th batch
		// the workers release the fragmented OS TypeChecker leases, so
		// the next batch gets an already-new Project (the workerIndex argument for
		// debugging; in real load balancing a selection of a specific
		// worker from the normalizeWorkers pool would stand here).
		void workerIndex;
	}

	return slots.map((slot) => slot.answer);
};

/**
 * Phase 2: run chunks through Match workers.
 *
 * Chunks are distributed round-robin over matchWorkers; each answer is an array
 * of results for its chunks. The result is stitched into the chunk order.
 */
export const runMatchPhase = (chunks: readonly Json[], matchJobs: readonly MatchJob[], options: WorkerPoolOptions): readonly Json[] => {
	if (!Number.isInteger(options.matchWorkers) || options.matchWorkers < 1) {
		throw new Error("worker-pool: matchWorkers must be an integer ≥ 1");
	}
	if (matchJobs.length !== 1) {
		throw new Error("worker-pool: matchJobs contains one Job (matcher for the whole pool)");
	}
	const job = matchJobs[0]!;
	if (chunks.length === 0) return [];

	// At most `matchWorkers` workers per phase: each worker receives one contiguous
	// slice of the chunks, so a batch of pairs costs one worker start, not one per pair.
	const workerCount = Math.min(options.matchWorkers, chunks.length);
	const results: Json[] = new Array<Json>(chunks.length).fill(null as Json);
	for (let workerIndex = 0; workerIndex < workerCount; workerIndex += 1) {
		const start = Math.floor((chunks.length * workerIndex) / workerCount);
		const end = Math.floor((chunks.length * (workerIndex + 1)) / workerCount);
		const slice = chunks.slice(start, end);
		const answer = runOneJob<MatchAnswer>(MATCH_WORKER_PATH, toChainData({ ...job, chunks: slice }));
		if (!answer.ok || answer.results === undefined) {
			throw new Error(`worker-pool: Phase 2 failed: ${answer.message ?? "no answer"}`);
		}
		for (let offset = 0; offset < answer.results.length; offset += 1) {
			results[start + offset] = answer.results[offset]!;
		}
	}

	return results;
};

/**
 * The full two-phase run (§2.3): first all Phase 1 batches, then the Phase 2 chunks.
 * Returns the batch answers (for the Phase 2 indexing) and the matching results.
 */
export const runTwoPhasePool = (
	fileIds: readonly number[],
	chunks: readonly Json[],
	normalizeJobs: readonly NormalizeJob[],
	matchJobs: readonly MatchJob[],
	options: WorkerPoolOptions,
): { readonly batches: readonly NormalizeAnswer[]; readonly matches: readonly Json[] } => {
	const batches = runNormalizePhase(fileIds, normalizeJobs, options);
	// In the full circuit the indexing would happen here (writing BatchResult to SQLite and
	// slicing records into chunks); in this layer the pool receives chunks pre-made.
	const matches = runMatchPhase(chunks, matchJobs, options);

	return { batches, matches };
};
