// ── UNIQUE, SORTED ──────────────────────────────────────────────────────────
//
// A list without repeats, in the order the caller's comparison puts it. The
// comparison is the caller's, because what "sorted" means depends on the items.

/**
 * The distinct items of `items`, sorted by `compare`.
 *
 * `compare` is the usual array comparator (`a - b` for numbers,
 * `left.localeCompare(right)` for strings).
 */
const uniqueSorted = <T>(items: readonly T[], compare: (left: T, right: T) => number): T[] =>
	Array.from(new Set(items)).sort(compare);

export { uniqueSorted };
