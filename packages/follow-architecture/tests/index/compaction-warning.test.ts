// INDEX-7: a compaction the index DEFERRED is not a failed write. The records of
// the chunk landed; only the blank space they left behind did not get reclaimed,
// so the file keeps its size. The reason therefore travels in its own slot
// (`compactionWarning`) instead of being mixed into `warning` — a reader must not
// be told "could not write" about data that is in the file — and a run says it
// once, however many chunks hit it.
import { describe, expect, it } from "vitest";

import { compactionLine } from "../../fa-store";
import { takeCompactionWarning, type Index } from "../../fa-open";

// Only the two slots the warning lives in: the rest of the index is irrelevant to
// what is being pinned down here.
const emptyIndex = (): Index => ({ compactionWarning: null, compactionWarned: false }) as unknown as Index;

describe("a deferred compaction", () => {
	it("is reported once per run, with the first reason the index gave", () => {
		const index = emptyIndex();
		takeCompactionWarning(index, "under 50 % blank — deferred");
		takeCompactionWarning(index, "a thousand chunks later");

		expect(index.compactionWarning).toBe("under 50 % blank — deferred");
	});

	it("is not a failed write: the line says the file keeps its size", () => {
		const line = compactionLine("/repo/.turbo/md-code/file-index.jsonl", "under 50 % blank — deferred");

		expect(line).toBe(
			"/repo/.turbo/md-code/file-index.jsonl: compaction deferred: under 50 % blank — deferred — the file keeps its size",
		);
		expect(line).not.toMatch(/could not write/i);
	});

	it("says nothing when the write did not defer anything", () => {
		const index = emptyIndex();
		takeCompactionWarning(index, null);

		expect(index.compactionWarning).toBeNull();
	});
});
