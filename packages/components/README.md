# @md-code/components

React component library for the `@md-code` design system.

Published as ESM. Each public component is exposed as its own subpath, e.g.

```ts
import { Button } from '@md-code/components/button';
import { Input } from '@md-code/components/input';
import { CodeView } from '@md-code/components/code-view';
import { Panel, Title, Badge } from '@md-code/components/report-ui';
```

### Catalogue

One folder per subpath, each folder a flat `index.tsx` + `styles.ts` + `index.md`
(README §6 of `@md-code/styles`): markup and semantics in the component, every value read
from the nearest zone theme, usage in the `.md`.

| subpath | what it is |
| --- | --- |
| `./stack` | a vertical stack: the page's standard gap between blocks (`offsets.betweenElements`); pure layout, paints nothing |
| `./row` | a horizontal row of labels, badges or small facts on one baseline, wrapping when it narrows; pure layout |
| `./surface` | a raised card, one step above the page: `heading` and `actions` on one baseline, `$status` paints the left stripe; the zone theme passed as `theme` is nested around its own box |
| `./empty` | the placeholder a list or a filtered table shows instead of rows: one quiet line in the faint ink |
| `./mono-text` | a path, an id or a fragment printed so it reads as source (the zone's monospace text role) |
| `./subtle-text` | a quiet aside beside a heading or under a number |
| `./text-link` | a link that is just text on a surface: a plain anchor the browser follows (`$status` picks the ink) — the Next-bound `Link` is the other one |
| `./caption` | the uppercase caption under a number or above a group |
| `./stat` | one labelled number: caption, value, optionally in a status ink |
| `./status-text` | a word painted by meaning: the title weight over the ink of a `colors.status` key, so a name and the mark it explains agree |
| `./stat-grid` | the auto-fitting strip of `Stat` cells — columns on a wide page, two on a narrow one, no media query |
| `./chip` | a small tinted label read from the zone's status map (`$status`: tint, ink, ring) |
| `./score-pills` | a row of `Chip`s, one per part of a score: a short label and the value |
| `./score-panel` | the panel that explains a score: the value and its caption, the parts with their weights and contributions, the thresholds, the notes and an action |
| `./page-header` | the title line at the top of a page: the title and the facts beside it on one baseline over a hairline |
| `./nav-tabs` | the strip of page links under a header (navigation by URL, not the stateful in-page `Tabs` atom) |
| `./diff-legend` | the legend of a diff: one square per status, with the caller's counts as the opening line |
| `./code-view` | the framed, optionally titled code surface |
| `./code-view/tokenizer` | Prism TOKENS (not HTML) for callers that paint their own code surface per theme |

`score-panel` takes two optional captions from its consumer — `valueLabel` (what
the number is a reading of, e.g. `confidence`) and `action.mark` (the mark the
suggested action opens with, e.g. `Fix.`). The component draws the number, the
marks and the rows; the words belong to the caller.

### Code display

`@md-code/components/code-view` — the framed, optionally titled code surface with
an optional note and mark slot and tinted "matched" line ranges. It reads the
NEAREST `@md` theme (no provider of its own) and takes an optional `highlight`
function, so a consumer that owns its grammar (the FA report keeps highlight.js)
keeps full control of the code markup. `html` wins over `code`, and a missing
highlighter falls back to the bundled Prism one.

### Report vocabulary

`@md-code/components/report-ui` — the small atoms the rule reports shared before
the zone themes above existed (`Panel`, `PanelHead`, `Title`, `Subtle`, `Mono`,
`Badge`, `Empty`, `SearchBox`, `Stat`/`Stats`, `Pagination`, `DecisionPanel`). It
is kept while the last consumer moves off it; new screens use the catalogue above.
Every value resolves against the nearest `@md` contract zone theme.

Peer dependencies: `react`, `react-dom` and `styled-components`.
