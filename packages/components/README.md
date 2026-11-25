# @md-code/components

React component library for the `@md-code` design system.

Published as ESM. Each public component is exposed as its own subpath, e.g.

```ts
import { Button } from '@md-code/components/button';
import { Input } from '@md-code/components/input';
import { CodeView } from '@md-code/components/code-view';
import { Panel, Title, Badge } from '@md-code/components/report-ui';
```

### Code display

`@md-code/components/code-view` — the framed, optionally titled code surface with
an optional note and mark slot and tinted "matched" line ranges. It reads the
NEAREST `@md` theme (no provider of its own) and takes an optional `highlight`
function, so a consumer that owns its grammar (the FA report keeps highlight.js)
keeps full control of the code markup. `html` wins over `code`, and a missing
highlighter falls back to the bundled Prism one.

### Report vocabulary

`@md-code/components/report-ui` — the small atoms every rule report shares
(`Panel`, `PanelHead`, `Title`, `Subtle`, `Mono`, `Badge`, `Empty`, `SearchBox`,
`Stat`/`Stats`, `Pagination`, `DecisionPanel`). Every value resolves against the
nearest `@md` contract zone theme.

Peer dependencies: `react`, `react-dom` and `styled-components`.
