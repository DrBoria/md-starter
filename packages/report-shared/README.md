# @md-code/report-shared

Private helpers shared by the three rule reports (`utils-uniqueness`,
`entities-uniqueness`, `component-uniqueness`). One canonical owner per fact the
reports agree on; the apps import it instead of keeping byte-identical copies.

| subpath | what it owns |
| --- | --- |
| `@md-code/report-shared/theme` | the report palette, the global style block and the shared row/mark tints |
| `@md-code/report-shared/report-theme` | the page-level `@md` contract zone theme built from that palette |
| `@md-code/report-shared/pair-theme` | the pair-screen zone theme |
| `@md-code/report-shared/syntax` | the code-diff syntax colours |
| `@md-code/report-shared/tones` | the code-diff tone constants |
| `@md-code/report-shared/findings-filter` | the findings-table dial model (`kind` chip, text query, one floor per signal) as ONE pure predicate, `passesFilters`/`scoreOf` |

The visual facts stay in `@md/styles` (the contract); this package only maps a
report application's palette and vocabulary onto that contract, which is why it
is private and not published.

The domain-blind runtime helpers a published package also needs are owned by the
public packages instead: `@md-code/utils/node/logger` (the stage log) and
`@md-code/utils/collection` (`countBy`, `uniqueSortedLines`), while everything
that carries board vocabulary lives with the section that draws it —
`@md-code/sections/code-diff/model` (lane segments/ends, the fact splitter).
They used to live here, which made the published rules require this private,
TypeScript-source package.

It is consumed as TypeScript source (no build step): `main`/`exports` point at
`src/*.ts`.
