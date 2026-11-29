"use strict";

// WHAT THE SCAN SAW, aggregated: every judged relation, folded into one row per
// (kind, from entity, to entity) with the number of places, the number the
// architecture refuses, and the FIRST place as the example. The Graph screen
// draws these numbers — an arrow the config never mentions still appears when the
// code does it.
//
// One run reads one file at a time, and a file's capture REPLACES its previous
// answer: the report flushes more than once, so reading the store must not drain
// it and a second collect sees exactly the same numbers.

import type { ObservedEdge, ObservedPlace } from "@md-code/follow-architecture/entities/overview/graph";

// One aggregated pair inside a file's capture.
type Row = { kind: string; from: string; to: string; count: number; broken: number; sample: ObservedPlace };

// file key → its rows. A file that produced no relation keeps an EMPTY answer, so a
// scan that stops seeing an edge drops it instead of remembering it.
const files = new Map<string, { repo: string; rows: Row[] }>();

// The file being scanned right now. Runs are sequential, so one entry is open.
const open = new Map<string, { repo: string; rows: Map<string, Row> }>();

const keyOf = (kind: string, from: string, to: string): string => `${kind}|${from}|${to}`;

// The place that comes first in the report: the earlier file, then the earlier line.
const before = (a: ObservedPlace, b: ObservedPlace): boolean =>
	a.file < b.file || (a.file === b.file && a.line < b.line);

// Start recording for one file of one repository.
const beginObserved = (file: string, repo: string): void => {
	open.set(file, { repo, rows: new Map<string, Row>() });
};

// One judged place: a relation of `kind` from one entity to another, allowed or
// refused, at the place the fact named.
const recordObserved = (
	kind: string,
	from: string,
	to: string,
	verdict: { broken: boolean; place: ObservedPlace },
): void => {
	const { broken, place } = verdict;
	const at = open.get(place.file);
	if (!at) return;
	const rows = at.rows;
	const key = keyOf(kind, from, to);
	const row = rows.get(key);
	if (!row) {
		rows.set(key, { kind, from, to, count: 1, broken: broken ? 1 : 0, sample: place });
		return;
	}
	row.count += 1;
	if (broken) row.broken += 1;
	if (before(place, row.sample)) row.sample = place;
};

// One judged edge: every (source entity, target entity) pair it resolved, at the
// place the fact named. Allowed and refused alike — the judgment keeps only the
// refused ones for the findings, the graph wants both.
const recordJudged = (
	at: { kind: string; file: string; line: number; sentence: string },
	sources: readonly string[],
	pairs: readonly { targetSlug: string; violation: boolean }[],
): void => {
	const place = { file: at.file, line: at.line, sentence: at.sentence };
	for (const pair of pairs) {
		for (const from of sources) recordObserved(at.kind, from, pair.targetSlug, { broken: pair.violation, place });
	}
};

// Commit the file's answer (empty when the file had no judged relation).
const endObserved = (file: string): void => {
	const at = open.get(file);
	open.delete(file);
	if (!at) return;
	const rows = [...at.rows.values()].sort(
		(a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to) || a.kind.localeCompare(b.kind),
	);
	files.set(`${at.repo}::${file}`, { repo: at.repo, rows });
};

// Every pair the scan observed in this repository, merged across files. Stable
// order (from, to, kind) so the payload — and every test over it — is deterministic.
const observedFor = (repo: string): ObservedEdge[] => {
	const merged = new Map<string, Row>();
	for (const entry of files.values()) {
		if (entry.repo !== repo) continue;
		for (const row of entry.rows) {
			const key = keyOf(row.kind, row.from, row.to);
			const at = merged.get(key);
			if (!at) {
				merged.set(key, { ...row, sample: { ...row.sample } });
				continue;
			}
			at.count += row.count;
			at.broken += row.broken;
			if (before(row.sample, at.sample)) at.sample = { ...row.sample };
		}
	}
	return [...merged.values()].sort(
		(a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to) || a.kind.localeCompare(b.kind),
	);
};

// Forget everything: a test's own sandbox, and the start of an explicit re-run.
const resetObserved = (): void => {
	files.clear();
	open.clear();
};

export { beginObserved, recordObserved, recordJudged, endObserved, observedFor, resetObserved };
