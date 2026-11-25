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
| `@md-code/report-shared/fact-links` | the generic fact-link splitter: one ribbon per SCORED fact (name, type) with exact `{ line, from, to }` anchors — name = the identifier, type = the text after the key's colon — plus the shared key-colon locator |

The visual facts stay in `@md/styles` (the contract); this package only maps a
report application's palette and vocabulary onto that contract, which is why it
is private and not published.

It is consumed as TypeScript source (no build step): `main`/`exports` point at
`src/*.ts`.
