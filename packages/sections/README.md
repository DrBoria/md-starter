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

- `@md-code/sections/code-diff` — themed section (depends on `@md/styles` at build time).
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

Peer dependencies: `react`, `react-dom` and `styled-components`.
