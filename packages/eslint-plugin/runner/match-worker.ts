"use strict";

// packages/eslint-plugin/runner/match-worker.ts — the Phase 2 worker (§2.3):
// light Match workers WITHOUT ts-morph and with their own { readonly: true }
// SQLite WAL connection. The job is data: a chunk carries the pair's record ids
// and the small per-record facts, never the decoded forms. The worker reads
// each pair's Stream 1 records through its own `readBlob(recordId)` (§2.6 step
// 6), attaches the two forms for ONE chunk, calls the pure matcher entry on that
// one chunk and releases them before the next chunk.
//
// The matcher itself is loaded by the worker through its module specifier
// (`require`), because a function cannot cross the worker_threads boundary; the
// results come back in the chunk order.

import { createRequire } from "node:module";
import { DatabaseSync } from "node:sqlite";

import { workerEntry } from "@md-code/utils/chain/node";
import { decodeBlobZstd } from "@md-code/utils/csr";
import type { Json } from "@md-code/utils/chain";

/** The dynamic `require` of this module: the specifier comes from the job. */
const requireModule = createRequire(__filename);

/** The entry a matcher module exports: a function of a chunk slice and the config. */
type MatcherEntry = (chunks: readonly Json[], config: Json) => Json;

/** One Phase 2 job: chunks + a matcher specifier + the config + the read-only DB path. */
interface MatchTaskJson {
	readonly chunks: readonly Json[];
	/** Module specifier exporting the matcher (default or exportName). */
	readonly matcherModule: string;
	readonly exportName?: string;
	/** The config for the matcher (weights, thresholds). */
	readonly config: Json;
	/** Read-only SQLite path for the worker's own Stream 1 reader (§2.3 Phase 2). */
	readonly dbPath?: string;
}

/** The answer: an array of results per chunk or a single error string. */
export type MatchAnswer = { readonly ok: true; readonly results: readonly Json[] } | { readonly ok: false; readonly message: string };

/**
 * Load the matcher from the module: the function is not cloned — the worker
 * requires it itself. The entry the products export takes the SLICE of chunks and
 * the shared config, and answers one result per chunk (the pool stitches the
 * answers back into the chunk order, `runner/worker-pool.ts`).
 */
const loadMatcher = (task: MatchTaskJson): MatcherEntry => {
	const mod = requireModule(task.matcherModule) as Record<string, unknown>;
	const entry = task.exportName === undefined ? (mod["default"] ?? mod) : mod[task.exportName];
	if (typeof entry !== "function") {
		throw new Error(`match-worker: module ${task.matcherModule} does not export a matcher (${task.exportName ?? "default"})`);
	}

	return entry as MatcherEntry;
};

const isRecord = (value: unknown): value is MatchTaskJson =>
	typeof value === "object" && value !== null && Array.isArray((value as MatchTaskJson).chunks);

/** The worker's read-only Stream 1 reader: one record decoded per call. */
interface FormReader {
	readonly read: (recordId: number) => Json | null;
	readonly close: () => void;
}

const formReaderOf = (dbPath: string | undefined): FormReader => {
	if (dbPath === undefined) {
		return { read: () => null, close: () => {} };
	}
	const db = new DatabaseSync(dbPath, { readOnly: true });
	const statement = db.prepare("SELECT form_blob FROM record_blobs WHERE record_id = ?");
	return {
		read: (recordId: number): Json | null => {
			const row = statement.get(recordId) as { readonly form_blob?: unknown } | undefined;
			const blob = row?.form_blob;
			if (!(blob instanceof Uint8Array)) return null;
			return decodeBlobZstd(blob) as Json;
		},
		close: () => {
			db.close();
		},
	};
};

/**
 * Attach the two Stream 1 forms to ONE chunk (a pair): if the chunk already
 * carries forms, use them; otherwise decode `recordA`/`recordB` through the
 * worker's own reader. Returns `null` when a record cannot be read.
 */
const pairChunkWithForms = (chunk: Json, readForm: (recordId: number) => Json | null): Json | null => {
	if (typeof chunk !== "object" || chunk === null || Array.isArray(chunk)) return chunk;
	const record = chunk as Record<string, unknown>;
	if ("formA" in record || "formB" in record) return chunk;
	const recordA = record["recordA"];
	const recordB = record["recordB"];
	if (typeof recordA !== "number" || typeof recordB !== "number") return chunk;
	const formA = readForm(recordA);
	const formB = readForm(recordB);
	if (formA === null || formB === null) return null;
	return { ...record, formA, formB } as Json;
};

// The worker body: reads the job and handles ONE chunk at a time — the pair's
// Stream 1 forms live for the matcher call of that chunk only and are released
// before the next chunk is decoded. The matcher is pure (no weights, no
// thresholds, §4): (chunks, config) -> results.
workerEntry((raw: Json) => {
	if (!isRecord(raw)) throw new Error("match-worker: workerData.data is not a MatchTaskJson");

	const task = raw;
	const match = loadMatcher(task);
	const reader = formReaderOf(task.dbPath);
	try {
		const results: Json[] = [];
		for (const chunk of task.chunks) {
			const withForms = pairChunkWithForms(chunk, reader.read);
			if (withForms === null) {
				results.push(null as Json);
				continue;
			}
			const answer = match([withForms], task.config);
			const list = Array.isArray(answer) ? (answer as readonly Json[]) : [answer as Json];
			results.push(list[0] ?? (null as Json));
		}
		return { ok: true, results } satisfies MatchAnswer;
	} finally {
		reader.close();
	}
}, "eslint-plugin:match");
