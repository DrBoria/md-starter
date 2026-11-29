# @md-code/sections

Composite React sections for the `@md-code` design system (code diff, folder
structure, connections graph, navigation and feedback blocks).

Published as ESM. Each section is exposed as its own subpath, e.g.

```ts
import { CodeDiff } from '@md-code/sections/code-diff';
import { FolderStructure } from '@md-code/sections/folder-structure';
import { ConnectionsGraph } from '@md-code/sections/connections-graph';
```

### `@md-code/sections/code-diff` entries

- `@md-code/sections/code-diff` — themed section (depends on `@md-code/styles` at build time).
- `@md-code/sections/code-diff-board` — raw board with an explicit `theme` prop.
- `@md-code/sections/code-diff-model` — pure model helpers (no React runtime).
- `@md-code/sections/code-diff-interface` — types-only interface.

### `@md-code/sections/connections-graph` entries

- `@md-code/sections/connections-graph` — the drawing: nodes, arrows, zoom/pan,
  fullscreen preview and the hover line. It reads the NEAREST `@md` theme and
  knows no application vocabulary: `edgeKinds` maps each kind key to a
  `colors.status` tone, and the application's own decoration arrives through
  slots (`renderNodeExtra(node, box)`, `renderEdgeDetail(edge)`,
  `renderPlaces(node, close)`).
- `@md-code/sections/connections-graph/model` — the pure layout (columns, lanes,
  routing, label placement, readability) plus the data types. A consumer adds a
  dataset by constructing more `GraphNode`/`GraphEdge`/`EdgeKind` values; there is
  nothing to edit here. `GraphNode.tone` lets a caller paint one box (a verdict),
  and `GraphEdge.fromLabel`/`toLabel` name the hover line's endpoints.

### `@md-code/sections/folder-structure`

- `@md-code/sections/folder-structure` — the by-folder tree with the caller's own
  row/detail slots and count vocabulary.

### `@md-code/sections/report`

- `@md-code/sections/report` — the six surfaces of a scanner report
  (`ReportShell`, `SummaryBoard`, `FindingsTable`, `GroupBrowser`,
  `FolderBrowser`, `PairBrowser`) and the internal `Panel` card they are made of
  (`default/report/Panel`, not a package subpath). It knows no product
  vocabulary: `statusOf(key)` maps the caller's kind/severity/signal keys onto
  the report zone's `colors.status`, and the counters, filters, tiles, links and
  notes arrive as props (see `default/report/index.md`).
- `@md-code/sections/report/pair-lenses` — the board engine for a pair compared
  by correspondence ranges: the signature/structure/AST/control-flow lanes.
  Loaded only when the pair screen is opened.
- `@md-code/sections/report/pair-snapshot` — the board engine for a pair compared
  by what a framework BUILDS: the html tree, the screen reader's reading and the
  resolved CSS, with the CSS comparator handed in as `SnapshotDeps`. Also
  exported: `snapshotEngine`, `buildSnapshotBoard`, `matchRows`/`rowSim` (the
  engine's own layout rules, so a report can test the board it gets).

Peer dependencies: `react`, `react-dom` and `styled-components`.

### Building

`npm run build` in this package runs `vite build && tsc -p tsconfig.build.json`,
in that order and not the other way round: `vite build` empties `dist/`, so a
`tsc` that ran first would have its `.d.ts` tree deleted. A product that bundles
these sections (`packages/*-uniqueness`) reads the emitted `dist/types` through
the package's `typesVersions`, so a stale `dist` fails its typecheck with
`error TS2307: Cannot find module '@md-code/sections/...'`.
