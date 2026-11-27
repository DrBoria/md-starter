// ── WHICH SET IS CONTAINED IN WHICH ─────────────────────────────────────────
//
// Given id-labelled sets of integer handles, report every (subset, superset)
// group — the containment half of a set-similarity join, with no similarity
// threshold to tune.
//
// The naive version compares every group against every other. The version here
// uses the classic
// prefix filter:
//
//   Sort the sets by size, largest first. Index the PREFIX of every set it has
//   already seen — the first |set| - minSize + 1 elements — and probe with the
//   FULL set of the record being processed.
//
//   Correctness: if u ⊆ v and |u| >= minSize, then the prefix of v of length
//   |v| - minSize + 1 must intersect u. Otherwise u would live entirely in the
//   non-prefix part of v, of which there are |v| - (|v| - minSize + 1) =
//   minSize - 1 elements, i.e. |u| <= minSize - 1. So no containment is missed.
//
// Every candidate the prefix filter lets through is verified element by element
// before it is reported: the filter only decides what is worth checking.
//
// `strict` (the default) keeps the ordinary meaning of "contained in": a set is
// not a proper subset of itself, so equal sets are not reported. With
// `strict: false` an equal group is still reported exactly once.

type ElementSet = {
	/** Caller-chosen handle, returned verbatim in the results. */
	id: number;
	/** The members. Repeated elements are ignored; order is not significant. */
	elements: readonly number[];
};

type ContainmentPair = {
	subset: number;
	superset: number;
};

type ContainmentOptions = {
	/** Smallest set that may be reported as the `subset` side. Integer >= 1. Default 1. */
	minSize?: number;
	/** Report equal groups too. Default false. */
	strict?: boolean;
};

const ascending = (x: number, y: number) => x - y;

const containmentJoin = (sets: readonly ElementSet[], options: ContainmentOptions = {}): ContainmentPair[] => {
	const minSize = options.minSize === undefined ? 1 : options.minSize;
	const strict = options.strict !== false;
	// The prefix length is `size - minSize + 1`: below 1 it walks past the last
	// element (indexing under `undefined` and indexing garbage), and NaN makes it
	// NaN, so the index is never filled and the answer is silently empty.
	if (!Number.isInteger(minSize) || minSize < 1) {
		throw new RangeError(`containmentJoin: minSize must be an integer >= 1, got ${String(minSize)}`);
	}

	const records = sets.map((set) => {
		const members = Array.from(new Set(set.elements)).sort(ascending);

		return { id: set.id, members, lookup: new Set(members), size: members.length };
	});

	// Largest first: a set can only contain a smaller (or equal) one, so by the
	// time a record is probed every possible superset of it is already indexed.
	records.sort((x, y) => y.size - x.size || x.id - y.id);

	const index = new Map<number, number[]>();
	const seenAt = new Map<number, number>();
	const out: ContainmentPair[] = [];

	records.forEach((probe, probeAt) => {
		// A set smaller than `minSize` is never a reportable `subset` side, and it
		// cannot contain one either — so it neither probes nor enters the index.
		if (probe.size < minSize) return;
		for (const element of probe.members) {
			const bucket = index.get(element);
			if (!bucket) continue;
			for (const at of bucket) {
				if (seenAt.get(at) === probeAt) continue;
				seenAt.set(at, probeAt);
				const candidate = records[at];
				if (strict && candidate.size <= probe.size) continue;
				if (!probe.members.every((member) => candidate.lookup.has(member))) continue;
				out.push({ subset: probe.id, superset: candidate.id });
			}
		}

		const prefixLength = probe.size - minSize + 1;
		for (let at = 0; at < prefixLength; at += 1) {
			const element = probe.members[at];
			const bucket = index.get(element);
			if (bucket) bucket.push(probeAt);
			else index.set(element, [probeAt]);
		}
	});

	return out;
};

export { containmentJoin };
export type { ElementSet, ContainmentPair, ContainmentOptions };
