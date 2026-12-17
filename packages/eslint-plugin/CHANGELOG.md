# Changelog

All notable changes to `@md-code/eslint-plugin` are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.0.1] - 2026-12-07

### Added

- The shared ESLint shell of the md-code rules, in one package:
  - `scope`: the file scope the ESLint config decides (`lintedFiles`,
    `lintedUnder`, `scopeOf`, `statOf`, `canonFilesOf`, `folderEntriesOf`,
    `isInside`, `UnreadableConfigError`) and its synchronous door
    (`lintedFilesSync`) for a rule whose `create` cannot await.
  - `options`: the closed option schema derived from a rule's defaults
    (`schemaFor`), the deep merge (`mergeInto`, `mergeOptions`), the key checks
    (`assertKnownKeys`, `requireOptions`).
  - `rule`: the rule shell (`createRule`) with the one global failure handler,
    the CLI-or-editor branch and the two notices of an index that is not ready.
  - `progress`: the cold build's progress line on stderr (`createProgress`).
