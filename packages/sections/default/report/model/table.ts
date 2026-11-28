// The findings table's order dial and its page size, plus the one sort that
// applies them. The screen owns the drawer state; the ordering is data.

import type { ReportFinding } from "./types.js";

/**
 * The order a reader can put the table in — the sort key the screen switches on
 * first, then its human caption. The best evidence goes first, so
 * `confidence-desc` is the default.
 */
export const SORTS = [
	["confidence-desc", "confidence ↓"],
	["confidence-asc", "confidence ↑"],
	["name", "local name A→Z"],
	["path", "path A→Z"],
	["kind", "kind"],
] as const;

/** One page of the table at a time — a 3 000-row render is a frozen tab. */
export const PAGE_SIZE = 100;

/** The confidence a row prints: a cluster's own number is its weakest link. */
export const confidenceOf = (finding: ReportFinding): number => finding.clusterConfidence ?? finding.confidence ?? 0;

const byConfidence = (a: ReportFinding, b: ReportFinding): number => confidenceOf(b) - confidenceOf(a);

/** Order a filtered list by one of `SORTS`; unknown keys fall back to the default. */
export const sortFindings = (rows: readonly ReportFinding[], sort: string): ReportFinding[] => {
	const sorted = [...rows];
	if (sort === "confidence-asc") sorted.sort((a, b) => byConfidence(b, a));
	else if (sort === "name")
		sorted.sort((a, b) => String(a.left?.name ?? "").localeCompare(String(b.left?.name ?? "")));
	else if (sort === "path")
		sorted.sort(
			(a, b) => String(a.left?.path ?? "").localeCompare(String(b.left?.path ?? "")) || byConfidence(a, b),
		);
	else if (sort === "kind")
		sorted.sort((a, b) => String(a.kind).localeCompare(String(b.kind)) || byConfidence(a, b));
	else sorted.sort(byConfidence);

	return sorted;
};
