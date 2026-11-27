// ── FEATURE → IDS, AND THE CO-OCCURRENCES THEY IMPLY ────────────────────────
//
// An inverted index over integer handles: every id is registered under the
// features it carries, and the index answers the only question a blocking step
// asks — "which ids share a feature with this one, and how many features do they
// share?"
//
//   add(feature, id)          register an id under a feature (idempotent)
//   remove(feature, id)       unregister it again (the index stays usable in a
//                             long-lived process that re-registers changed rows)
//   postings(feature)         the ids carrying a feature, ascending
//   forEachCooccurrence(cb)   every unordered group of two ids that shares at
//                             least one feature, once PER SHARED FEATURE
//
// The co-occurrence walk is the join. It deliberately reports a combination as
// many times as it has features in common: the caller accumulates a per-signal
// count from the repetitions, and a combination whose every count is 0 never
// appears at all. That is
// what makes a similarity bound computable without comparing anything.
//
// Handles are read in ascending order and features in ascending order, so the
// walk is deterministic — a caller that derives a report from it gets the same
// report on every run.

type CooccurrenceVisitor = (a: number, b: number, feature: number) => void;

type InvertedIndex = {
	add: (feature: number, id: number) => void;
	addAll: (features: Iterable<number>, id: number) => void;
	remove: (feature: number, id: number) => void;
	postings: (feature: number) => number[];
	features: () => number[];
	featureCount: () => number;
	/** Visits `forEachCooccurrence` will make — the join's own cost, before any
	 *  caller-side work. Useful for budgeting a cut on a large corpus. */
	pairCount: () => number;
	forEachCooccurrence: (visit: CooccurrenceVisitor) => void;
};

const ascending = (x: number, y: number) => x - y;

const createInvertedIndex = (): InvertedIndex => {
	const buckets = new Map<number, Set<number>>();

	const add = (feature: number, id: number): void => {
		const bucket = buckets.get(feature);
		if (bucket) bucket.add(id);
		else buckets.set(feature, new Set<number>([id]));
	};

	const addAll = (features: Iterable<number>, id: number): void => {
		Array.from(features).forEach((feature) => add(feature, id));
	};

	const remove = (feature: number, id: number): void => {
		const bucket = buckets.get(feature);
		if (!bucket) return;
		bucket.delete(id);
		if (bucket.size === 0) buckets.delete(feature);
	};

	const postings = (feature: number): number[] => {
		const bucket = buckets.get(feature);

		return bucket ? Array.from(bucket).sort(ascending) : [];
	};

	const features = (): number[] => Array.from(buckets.keys()).sort(ascending);

	const pairCount = (): number => {
		let total = 0;
		buckets.forEach((bucket) => {
			total += (bucket.size * (bucket.size - 1)) / 2;
		});

		return total;
	};

	const forEachCooccurrence = (visit: CooccurrenceVisitor): void => {
		for (const feature of features()) {
			const ids = postings(feature);
			for (let i = 0; i < ids.length; i += 1) {
				for (let j = i + 1; j < ids.length; j += 1) visit(ids[i], ids[j], feature);
			}
		}
	};

	return { add, addAll, remove, postings, features, featureCount: () => buckets.size, pairCount, forEachCooccurrence };
};

export { createInvertedIndex };
export type { InvertedIndex, CooccurrenceVisitor };
