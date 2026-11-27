"use strict";

// Splitting a string into its parts — the ONE mechanism behind every "cut this
// into segments and read the head / the tail / the last" question. A path is cut
// by `/`, a class token by `:`; the split is the same, only the separator and what
// the parts MEAN differ. So the split lives here once, and each reader visits the
// parts its own way (a path's leaf names, a class's variants/utility).

type Parts = { all: string[]; head: string[]; last: string };

// The same handful of paths is cut over and over — every finding names a file,
// every rule names a folder — so the split is memoised per separator. The parts
// are read-only: a reader that needs a derived array (filtered segments) makes
// one, and nothing here is ever mutated.
// Module-wide, keyed by separator + text: it grows to the paths split in one run
// (bounded by the working tree — a CLI run dies with it).
const memo = new Map<string, Parts>();

const partsOf = (text: string | null | undefined, separator: string): Parts => {
	const key = `${separator}\u0000${text ?? ""}`;
	const cached = memo.get(key);
	if (cached) return cached;

	const all = String(text ?? "").split(separator);
	const parts: Parts = { all, head: all.slice(0, -1), last: all[all.length - 1] ?? "" };
	memo.set(key, parts);

	return parts;
};

export { partsOf };
export type { Parts };
