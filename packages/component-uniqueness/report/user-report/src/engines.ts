// The two things this report's pair screen cannot get from the section: the
// snapshot ENGINE (five columns, a rendered tree and its CSS) and the comparator
// the engine compares CSS with.
//
// `compareCss` is a matcher rule — which properties matter for which element
// role — and the section may depend on `@md-code/components` only, so the report
// hands its own in. Same for the string similarity the style board captions use.

import { compareCss } from "@md-code/component-uniqueness/matcher/css-matching.js";
import { buildPairBoard } from "@md-code/sections/report";
import type { PairEngine } from "@md-code/sections/report";
import { snapshotEngine } from "@md-code/sections/report/pair-snapshot";
import type { SnapshotDeps } from "@md-code/sections/report/pair-snapshot";
import { stringSimilarity } from "@md-code/utils/similarity/type-similarity";

/**
 * The pair engine: the section's snapshot board wired to this report's comparator,
 * plus the two-column board for the signals that compare a LINK TABLE (behavior,
 * framework, name) — this report's pairs carry `links`, not correspondence lines.
 */
export const engine: PairEngine = {
	...snapshotEngine,
	board: buildPairBoard,
};

/** The matcher rules the snapshot board cannot own. */
export const snapshotDeps: SnapshotDeps = { compareCss, similarity: stringSimilarity };

/** What this report calls the console block: its pairs are components, not functions. */
export const CLI_NOTE = "what the terminal prints for this pair";
