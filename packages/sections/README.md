# @md-code/sections

Composite React sections for the `@md-code` design system (code diff, folder
structure, connections graph, navigation and feedback blocks).

Published as ESM. Each section is exposed as its own subpath, e.g.

```ts
import { CodeDiff } from '@md-code/sections/code-diff';
import { FolderStructure } from '@md-code/sections/folder-structure';
```

### `@md-code/sections/code-diff` entries

- `@md-code/sections/code-diff` — themed section (depends on `@md/styles` at build time).
- `@md-code/sections/code-diff-board` — raw board with an explicit `theme` prop.
- `@md-code/sections/code-diff-model` — pure model helpers (no React runtime).
- `@md-code/sections/code-diff-interface` — types-only interface.

Peer dependencies: `react`, `react-dom` and `styled-components`.
