// The findings-table filter as ONE pure predicate, so the screen is a layout
// and the narrowing rules are unit-testable without React.
//
// ONE home for all three reports (utils/entities/component uniqueness): the
// dial model — a kind chip, a text query and one signal floor — is the same
// verdict language in every one of them, so a fix here is a fix everywhere.
//
// Two facts the first version got wrong, kept fixed here:
//   * `decision.signals` is an ARRAY of rows ({ key, score, … }) built by the
//     report's explain() — indexing it by string key always yielded undefined,
//     so every slider floor above 0 rejected every finding;
//   * a cluster row carries NO decision of its own (its number is the weakest
//     member link), so signal floors must not judge it — absent decision means
//     exempt, never score 0.

/** One scoring group's row in a decision, as explain() writes it. */
export interface SignalRow {
	key: string;
	score: number;
}

/** The part of a verdict the filters read. */
export interface FindingDecision {
	signals?: SignalRow[];
}

/** A named place (left/right side of a finding) the text query searches. */
export interface FindingPlace {
	name?: string;
	path?: string;
}

/** The fields of a finding the predicate reads — nothing else is required. */
export interface FilterableFinding {
	kind?: string;
	clusterPair?: boolean;
	message?: string;
	left?: FindingPlace | null;
	right?: FindingPlace | null;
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

/** True when a finding survives every dial. Pure: same inputs, same answer. */
export const passesFilters = (finding: FilterableFinding, filters: FindingFilters): boolean => {
	// A cluster's pair view is a drill-down of the cluster row, not a finding.
	if (finding.clusterPair) return false;
	if (filters.kind !== "all" && finding.kind !== filters.kind) return false;
	// No decision (a cluster row) → the signal floors do not apply to it.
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
