// ── COUNT BY KEY ───────────────────────────────────────────────────────────
//
// `groupBy` without the arrays: how many items share each value of one key, in
// first-seen order. Domain-blind — it reads a property off whatever it is given
// and never assumes what that property means.

/** One bucket: the key value seen and how many items carried it. */
export interface CountedValue<T> {
	readonly value: T;
	readonly count: number;
}

/** Count array items by a key: `countBy(items, "kind")` → `[{ value, count }]`. */
export const countBy = <T, K extends keyof T & string>(items: readonly T[], key: K): CountedValue<T[K]>[] => {
	const map = new Map<T[K], number>();
	for (const item of items) {
		const value = item[key];
		map.set(value, (map.get(value) ?? 0) + 1);
	}

	return Array.from(map.entries()).map(([value, count]) => ({ value, count }));
};
