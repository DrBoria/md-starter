// ── THE SNAPSHOT ENGINE ─────────────────────────────────────────────────────
//
// A report that compares what a framework BUILDS from a component — the html
// tree, the screen-reader reading, the resolved CSS — brings this engine: five
// columns, the middle one a match, and the CSS comparison a matcher rule the
// section cannot own, so the report hands its own comparator in (`SnapshotDeps`).
//
// Importing `@md-code/sections/report` alone leaves every byte in
// `model/pair/snapshot/` out of the bundle.

import type { PairEngine } from "@md-code/sections/default/report/PairBrowser/view";
import { buildSnapshotBoard } from "@md-code/sections/default/report/model/pair/snapshot/board";
import type { SnapshotSignal } from "@md-code/sections/default/report/model/pair/snapshot/match";

export type { SnapshotDeps } from "@md-code/sections/default/report/model/pair/snapshot/board";
export { buildSnapshotBoard } from "@md-code/sections/default/report/model/pair/snapshot/board";
// The engine's own rules, so a report can test the board it gets: the row
// similarity a signal scores with, and the LCS match that laid the rows out.
export { matchRows, rowSim } from "@md-code/sections/default/report/model/pair/snapshot/match";

/** The pair engine of a report whose modes are snapshot kinds. */
export const snapshotEngine: PairEngine = {
	snapshot: (pair, mode, deps) => buildSnapshotBoard(pair, mode as SnapshotSignal, deps),
};
