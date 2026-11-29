// ── ALGORITHMS — SMALL, PURE, DOMAIN-BLIND BUILDING BLOCKS ──────────────────
//
// Index handles, co-occurrence walks, containment and classes: the machinery a
// blocking
// step needs, with no vocabulary of any particular corpus in it. Everything here
// is deterministic, allocation-light and free of `node:` imports, so the same
// code runs in a browser bundle, in a test and in a scan.
//
//   hash32              string → stable 32-bit handle (FNV-1a)
//   createInvertedIndex feature → ids, and the co-occurrence walk over it
//   containmentJoin     every (subset, superset) group, prefix-filtered
//   createUnionFind     dense-id equivalence classes
//   createPairTable     "are these two labels the same?" as one lookup
//   createStagedBound   cheapest-first upper bound on a weighted average
//
// What is deliberately NOT here: any similarity threshold, any scoring, any
// probabilistic sketch. A caller that has to reproduce an exact answer keeps its
// exactness; a MinHash/LSH shortlist would quietly change it.

export { hash32 } from "./hash";
export { createInvertedIndex } from "./inverted-index";
export type { InvertedIndex, CooccurrenceVisitor } from "./inverted-index";
export { containmentJoin } from "./containment-join";
export type { ElementSet, ContainmentPair, ContainmentOptions } from "./containment-join";
export { createUnionFind } from "./union-find";
export { createPairTable } from "./pair-table";
export type { PairTable } from "./pair-table";
export { createStagedBound } from "./staged-bound";
export type { BoundOutcome, StagedBound, StagedBoundConfig } from "./staged-bound";
