// ── PAGE ────────────────────────────────────────────────────────────────────
//
// One page of a list: the items between two page boundaries. Pages are counted
// from 0, so page 0 holds the first `perPage` items.

/**
 * The items of page `pageIndex` when `perPage` items fit on a page.
 *
 * A page past the end is empty; a negative `pageIndex` is read from the start.
 */
const page = <T>(items: readonly T[], perPage: number, pageIndex: number): T[] =>
	items.slice(pageIndex * perPage, (pageIndex + 1) * perPage);

/** The former name of `page`. */
const withPagination = page;

export { page, withPagination };
