import type { ReportFinding } from "@md-code/sections/default/report/model/types.js";

// ── WHICH FINDINGS THIS SCREEN CAN OPEN ─────────────────────────────────────
//
// The pair screen lists every finding that has something to show: a diff of its
// own, the representative pair of its cluster, its members, two sides, or a body.
// A cluster row is left out — it opens its representative's pair, and the pairs
// of its members are reachable from that pair — so the list does not flood with
// the same diff a dozen times.
//
// The filter is the reader's: an id, or one of the two names.

/** Whether the report can open this finding on the pair screen at all. */
export const viewable = (finding: ReportFinding): boolean =>
	Boolean(finding.hasPair || finding.pairId || finding.members?.length || finding.left || finding.right || finding.body);

/** Whether a finding matches the query: its id or one of its two names. */
export const matches = (finding: ReportFinding, query: string): boolean => {
	if (query === "") return true;

	return (
		finding.id.toLowerCase().includes(query.toLowerCase()) ||
		(finding.left?.name ?? "").includes(query) ||
		(finding.right?.name ?? "").includes(query)
	);
};
