// Evidence arithmetic — what any sequence of observed items can be reduced to.
//
// This module knows NOTHING about a particular domain and carries NO default:
// every decay comes from the caller. What is left here is the shape of one
// observation plus the arithmetic that turns a list of them into a number.

export type { Observation } from "./types.js";
export { combine } from "./combine.js";
export { weigh } from "./weigh.js";
export { runIndices, runDiscount, runPieces } from "./runs.js";
export { effectiveMass } from "./mass.js";
