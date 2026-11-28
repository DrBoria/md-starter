// ── THE LENSES ENGINE ───────────────────────────────────────────────────────
//
// What a report whose pairs are compared by CORRESPONDENCE RANGES brings: the
// signature/structure/AST/control-flow board of two util columns. The four modes
// and their payload shapes are this report's; the section draws them.
//
// Importing `@md-code/sections/report` alone leaves every byte of this folder out
// of the bundle.

import type { PairEngine } from "@md-code/sections/default/report/PairBrowser/view.js";
import { lanesOf } from "./board.js";

/** The pair engine of a report whose modes are correspondence lenses. */
export const lensesEngine: PairEngine = { lanes: lanesOf };
