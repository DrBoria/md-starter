"use strict";

// packages/eslint-plugin/runner/normalize-worker.ts — the Phase 1 worker (§2.3):
// Owner of its own ts-morph Project, receives one batch and calls
// `runSinglePassBatch`. Two Normalize workers of 200 files each with planned
// recreation every 20 batches; the main thread loads it through chain
// (`runSync` from `@md-code/utils/chain/node`) and waits via Atomics.wait().
//
// Taps (NormalizerTap) are functions; they do not cross the worker_threads boundary
// (structural cloning drops functions). Therefore the worker receives
// MODULE SPECIFIERS of the taps and loads them itself (`require`), and the main thread
// passes only data: file ids, keys, paths, configs.
//
// The job format matches `chain.RunOptions.data` (Json-safe) and
// `workerEntry` from `@md-code/utils/chain/node`; the protocol is one Job per call,
// one terminal answer (`done` / `error`), the SAB flag is raised by the worker itself.

import { createRequire } from "node:module";

import { workerEntry } from "@md-code/utils/chain/node";

import { createPathCanonicalizer } from "@md-code/eslint-plugin/paths";
import { runSinglePassBatch } from "./index-runner";
import type { BatchResult } from "./index-runner";
import type { Json } from "@md-code/utils/chain";
import type { NormalizerTap } from "@md-code/eslint-plugin/rule/types";

/** One job: a batch of files + flat data for runSinglePassBatch. */
interface NormalizeTaskJson {
	readonly batchFileIds: readonly number[];
	/** fileId → canonical key (for fileKeyOf). */
	readonly fileKeys: ReadonlyArray<{ readonly fileId: number; readonly fileKey: string }>;
	/** canonical key → OS path (for osPathOf). */
	readonly osPaths: ReadonlyArray<{ readonly key: string; readonly osPath: string }>;
	/** dependency key → .d.ts stub text. */
	readonly dtsStubDeps: ReadonlyArray<{ readonly key: string; readonly stubText: string }>;
	/** Root of the run + aliases + tsconfigs — the canonicalizer is rebuilt here,
	 * because a function cannot cross the worker boundary (§2.3). */
	readonly aliasMaps: ReadonlyArray<Readonly<Record<string, string | readonly string[]>>>;
	readonly tsconfigs: readonly string[];
	readonly rootDir: string;
	readonly activeTaps: ReadonlyArray<{
		readonly namespace: string;
		readonly needsTypeChecker: boolean;
		readonly config: Json;
		/** Module specifier exporting the tap (default or exportName). */
		readonly tapModule: string;
		readonly exportName?: string;
	}>;
}

/** The worker's answer: the same BatchResult that runSinglePassBatch returned. */
export type NormalizeAnswer = { readonly ok: true; readonly result: BatchResult } | { readonly ok: false; readonly message: string };

/** The dynamic `require` of this module: the specifier comes from the job. */
const requireModule = createRequire(__filename);

/**
 * Build a NormalizerTap from the module by specifier: functions are not cloned,
 * so the worker resolves the module itself and takes the tap from it.
 */
const loadTap = (spec: NormalizeTaskJson["activeTaps"][number]): NormalizerTap<unknown> => {
	const mod = requireModule(spec.tapModule) as Record<string, unknown>;
	const tap = spec.exportName === undefined ? (mod["default"] ?? mod) : mod[spec.exportName];
	if (tap === undefined || typeof tap !== "object" || tap === null) {
		throw new Error(`normalize-worker: module ${spec.tapModule} does not export a tap (${spec.exportName ?? "default"})`);
	}

	return tap as NormalizerTap<unknown>;
};

const isRecord = (value: unknown): value is NormalizeTaskJson => typeof value === "object" && value !== null && Array.isArray((value as NormalizeTaskJson).batchFileIds);

// The worker body: reads the job from workerData.data, runs the batch, answers
// with a terminal message. The Sab flag is raised by chain itself — Atomics.wait() in
// the main thread wakes when the worker has finished.
workerEntry((raw: Json) => {
	if (!isRecord(raw)) throw new Error("normalize-worker: workerData.data is not a NormalizeTaskJson");

	const task = raw;
	const keyMap = new Map(task.fileKeys.map((entry) => [entry.fileId, entry.fileKey]));
	const pathMap = new Map(task.osPaths.map((entry) => [entry.key, entry.osPath]));
	const stubs = new Map(task.dtsStubDeps.map((entry) => [entry.key, entry.stubText]));
	const taps = task.activeTaps.map((spec) => ({ tap: loadTap(spec), config: spec.config }));

	// The canonicalizer of the run: aliases and tsconfig come through the job, because a
	// function cannot cross the worker boundary (§2.3). It resolves a specifier exactly the way
	// the main thread does — one resolver for the whole project (§1.3).
	const canonicalizer = createPathCanonicalizer(task.rootDir, task.aliasMaps, task.tsconfigs);
	// A target OUTSIDE the batch has no `file_id` in the worker (no database here), so its
	// `dstFileId` stays null and the session resolves it when it writes the row (§4.3).
	const fileIdOf = (key: string): number | null => {
		for (const entry of task.fileKeys) if (entry.fileKey === key) return entry.fileId;
		return null;
	};

	const result: BatchResult = runSinglePassBatch(
		task.batchFileIds,
		(id) => keyMap.get(id) ?? "",
		(key) => pathMap.get(key) ?? canonicalizer.toOsPath(key),
		stubs,
		taps,
		canonicalizer,
		fileIdOf,
	);

	return { ok: true, result } satisfies NormalizeAnswer;
}, "eslint-plugin:normalize");
