"use strict";

// packages/eslint-plugin/rule/record-stream.ts — domain-blind streaming reader
// of Stream 1 (§2.6 step 6): one record is decoded, handed to the callback and
// released when the callback returns. No stage accumulates decoded forms.

import type { SagaStreamContext } from "./types";

/**
 * Decode each record of `recordIds` one at a time and hand it to `visit`.
 *
 * The form lives only for the duration of `visit`: the helper keeps no map and
 * no reference after the call, so a stage that needs the same record twice
 * reads it twice (§2.6 step 6 — `readBlob` is a cheap zstd+msgpack decode).
 */
export const forEachRecord = <TConfig, TForm>(
	stream: Pick<SagaStreamContext<TConfig>, "readBlob">,
	recordIds: Iterable<number>,
	visit: (recordId: number, form: TForm) => void,
): void => {
	for (const recordId of recordIds) {
		const form = stream.readBlob<TForm>(recordId);
		if (form === null || form === undefined) continue;
		visit(recordId, form);
	}
};
