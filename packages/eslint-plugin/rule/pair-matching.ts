"use strict";

// packages/eslint-plugin/rule/pair-matching.ts — domain-blind streaming match
// of record pairs (§2.6 step 6, §2.3 Phase 2). A product hands its surviving
// pairs, the matcher module specifier and the export name; this helper checks
// the L3 match cache per pair, sends the uncached pairs to the Match workers in
// bounded batches carrying ONLY record ids (the worker reads each pair's Stream
// 1 records through its own read-only reader), encodes each batch's
// observations to match blobs and releases the decoded results immediately.

import type { SelectedPair } from "@md-code/utils/csr";
import type { Observation } from "@md-code/utils/evidence/scoring";
import { encodeMatchBlob } from "@md-code/utils/match/blob";

import type { SagaOutput, SagaStreamContext } from "./types";

/** One pair chunk sent to the Match worker: the record ids, never the forms. */
export interface PairMatchChunk {
	readonly recordA: number;
	readonly recordB: number;
}

/** One pair result returned by the Match worker. */
export interface PairMatchResult {
	readonly recordA: number;
	readonly recordB: number;
	readonly observations: readonly Observation[];
}

/** The fresh matches of one matcher stage: the delta and the payload lookup. */
export interface PairMatchStageResult {
	readonly matchesDelta: NonNullable<SagaOutput["matchesDelta"]>;
	readonly freshMatches: ReadonlyMap<string, Uint8Array>;
}

/**
 * Pairs per worker call. One call carries a bounded slice of pair ids and
 * returns its results; the forms live in the worker one pair at a time and the
 * observations are released right after the batch's blobs are encoded.
 */
const PAIR_BATCH_SIZE = 8192;

/**
 * Match every pair whose match is not cached under the current L3 hash.
 *
 * - the cache is asked per pair (`stream.readCachedMatches`); a cached pair is
 *   not a delta and is left for the decision-maker to read when its verdict is
 *   not cached;
 * - uncached pairs travel to the Match worker in batches of record ids only;
 * - every result's observations are encoded once into the match blob and the
 *   batch is dropped before the next batch is built.
 */
export const matchPairsInBatches = <TConfig>(
	stream: SagaStreamContext<TConfig>,
	pairs: readonly SelectedPair[],
	matcherModule: string,
	exportName: string,
): PairMatchStageResult => {
	const slots = new Array<NonNullable<SagaOutput["matchesDelta"]>[number] | undefined>(pairs.length);
	const freshMatches = new Map<string, Uint8Array>();
	let batch: Array<{
		readonly index: number;
		readonly recordA: number;
		readonly recordB: number;
	}> = [];

	const flush = (): void => {
		if (batch.length === 0) return;
		const chunks: PairMatchChunk[] = batch.map(({ recordA, recordB }) => ({ recordA, recordB }));
		const results = stream.runInMatchWorkers<PairMatchChunk, PairMatchResult | null>(
			matcherModule,
			chunks,
			{ exportName },
		);
		for (let position = 0; position < batch.length; position += 1) {
			const item = batch[position];
			const result = results[position];
			if (item === undefined || result === undefined || result === null) continue;
			const metaA = stream.recordMeta(item.recordA);
			const metaB = stream.recordMeta(item.recordB);
			if (metaA === null || metaB === null) continue;
			const payload = encodeMatchBlob(result.observations);
			freshMatches.set(`${item.recordA}:${item.recordB}`, payload);
			slots[item.index] = {
				recordA: item.recordA,
				recordB: item.recordB,
				formHashA: metaA.formHash,
				formHashB: metaB.formHash,
				payload,
			};
		}
		batch = [];
	};

	for (let index = 0; index < pairs.length; index += 1) {
		const pair = pairs[index];
		if (pair === undefined) continue;
		// A cached match only holds when BOTH records' form hashes are current
		// (§3.2 rule 2): a row kept from an older form of either record is
		// recomputed, and the fresh match overwrites it on the way out.
		const metaA = stream.recordMeta(pair.a);
		const metaB = stream.recordMeta(pair.b);
		if (metaA !== null && metaB !== null && stream.readCachedMatches(pair.a, pair.b, metaA.formHash, metaB.formHash) !== null) {
			continue;
		}
		batch.push({ index, recordA: pair.a, recordB: pair.b });
		if (batch.length >= PAIR_BATCH_SIZE) flush();
	}
	flush();

	const matchesDelta = slots.filter(
		(entry): entry is NonNullable<SagaOutput["matchesDelta"]>[number] => entry !== undefined,
	);
	return { matchesDelta, freshMatches };
};
