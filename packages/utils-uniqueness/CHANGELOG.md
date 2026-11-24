# Changelog

All notable changes to `@md-code/utils-uniqueness` are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.16.0] - 2026-11-24

### Changed

- Rebalanced the default signal weights to signature `0.2`, structure `0.3`,
  AST `0.35` and control flow `0.25` (normalised over `Σ = 1.1`).
- Replaced the per-matcher kind vocabularies, fact walks and pairing rules with a
  single `INTERCHANGEABLE_KINDS` vocabulary, one fact walk and one pairing rule.
- Unified the control-flow walk across signals.
- AST scoring now pairs nodes of the same form regardless of subtree similarity;
  `IDENTITY_FLOOR` gates cross-kind pairing only.
- Report: segments glue by visible adjacency (fold-aware); return marks attach to
  the head line only; captions no longer dump types; the legend reflects the
  signals actually used.

### Added

- `oneSidedPieces` — structural members present on only one side are reported as
  one-sided pieces instead of being dropped.
