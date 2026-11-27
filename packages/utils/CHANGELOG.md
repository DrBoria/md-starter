# Changelog

All notable changes to `@md-code/utils` are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- `./math` (`clamp01`, `saturate`, `ratio`, `atLeast`), `./format` (`percent`,
  `shareLabel`), `./function` (`debounce`) — the primitives the removed
  policy-laden helpers were standing in for.
- `./evidence` now takes the decay of a repeated observation as a required
  argument; `./collection` gains typed `page` and `uniqueSorted`; `./text` gains
  `splitWords`, `titleCase` and `offsetAfterKey`.

### Changed

- The package is a catalogue of independent generic primitives: one folder per
  kind of work, one subpath per folder, no folder importing a neighbour, no
  threshold, weight, decay default or product word inside. The policy those
  helpers used to carry now lives in the consumers that own it.

### Removed

- `transformToReadableFormat`, `transformPathToReadableFormat` — route naming
  policy of one admin application; both moved to
  `apps/_template-keystone/admin/sections/common/utils/readable-label.ts`, built
  on `splitWords` / `titleCase`.
- `useIsMobile` and the `./hooks` subpath — the hook moved next to the component
  that uses it (`@md-code/components/molecules/Carousel/useIsMobile.ts`); the
  package has no React peer dependency.
- `uniqueSortedLines`, `pctLabel`, `MIN_CORRESPONDENCE`, the `./evidence/display`
  and `./evidence/accumulate` modules and the `DEFAULT_RUN_DECAY` default — the
  arithmetic stayed, the policy went to the consumers.

## [0.0.1] - 2026-11-24

### Added

- Initial public release under the `@md-code` scope.
