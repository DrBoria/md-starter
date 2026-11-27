// The findings-table's sort choices and page size, shared by all three reports
// (utils/entities/component uniqueness). One canonical owner per shared fact:
// the order dial and the pager behave the same everywhere, so a fix here is a
// fix in every report.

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

/**
 * One page of the table at a time — a 3 000-row render is a frozen tab, and the
 * pager (shared report-ui) is how the reader walks the rest.
 */
export const PAGE_SIZE = 100;
