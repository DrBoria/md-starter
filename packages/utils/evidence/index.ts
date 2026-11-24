// Generic evidence arithmetic — the maths any pair comparison runs on.
//
// This module knows NOTHING about a particular domain or about thresholds: it
// turns matched observations into confidence and into evidence MASS. Domain
// packages keep their own reliability tables, gate limits and wording.

export type { Observation, RunOptions, MassOptions, WeightedRow } from "./types.js";
export { clamp01, saturate, combine, coverageScore, meanOf, weighed } from "./accumulate.js";
export { DEFAULT_RUN_DECAY, runDiscount, runPieces } from "./runs.js";
export { effectiveMass, hasEnoughEvidence } from "./mass.js";
export { percentOf, correspondence, MIN_CORRESPONDENCE, pieceWord } from "./display.js";
