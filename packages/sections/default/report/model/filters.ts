// The findings table's three dials as ONE pure predicate: a kind chip, a text
// query and one floor per comparison signal. Keeping the narrowing rules out of
// React makes them checkable without a renderer, and keeps the screen a layout.

import type { ReportPlace } from "@md-code/sections/default/report/model/types.js";

/** The part of a verdict the filters read. */
export interface FindingDecision {
	signals?: readonly { key: string; score: number }[];
}

/** The fields of a finding the predicate reads — nothing else is required. */
export interface FilterableFinding {
	kind?: string;
	clusterPair?: boolean;
	message?: string;
	left?: ReportPlace | null;
	right?: ReportPlace | null;
	decision?: FindingDecision | null;
}

/** The screen's dial positions: kind chip, text query, one floor per signal. */
export interface FindingFilters {
	/** The selected kind; "all" disables the kind filter. */
	kind: string;
	/** Case-insensitive text over names, paths and the message; "" disables. */
	query: string;
	/** Minimum score per signal key; 0 (or absent) means "do not filter". */
	floors: Readonly<Record<string, number>>;
}

/** One signal's score for a finding: the row with that key, or 0 when absent. */
export const scoreOf = (finding: FilterableFinding, key: string): number =>
	(finding.decision?.signals ?? []).find((signal) => signal.key === key)?.score ?? 0;

/**
 * True when a finding survives every dial — a cluster's pair view is a
 * drill-down of the cluster row, not a finding of its own, and a row with no
 * decision (a cluster) is exempt from the signal floors rather than scored 0.
 */
export const passesFilters = (finding: FilterableFinding, filters: FindingFilters): boolean => {
	if (finding.clusterPair) return false;
	if (filters.kind !== "all" && finding.kind !== filters.kind) return false;
	if (finding.decision) {
		for (const [key, floor] of Object.entries(filters.floors)) {
			if (floor > 0 && scoreOf(finding, key) < floor) return false;
		}
	}
	if (!filters.query) return true;
	const haystack =
		`${finding.left?.name ?? ""} ${finding.left?.path ?? ""} ${finding.right?.name ?? ""} ${finding.right?.path ?? ""} ${finding.message}`.toLowerCase();

	return haystack.includes(filters.query.toLowerCase());
};
