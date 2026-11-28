```tsx
import { FindingsTable } from "@md-code/sections/default/report/FindingsTable/index.js";

<FindingsTable
	data={data}
	kinds={report.kinds}
	statusOf={statusOf}
	localLabel="Local util"
	note="136 findings · 12 pairs"
/>;
```

Every finding of a report in one flat, filterable, sortable table: the kind
chips, the two names with their paths, the confidence, the per-group signal
pills and the way into the pair. It is a screen — it holds the filter state and
the page, and it paints nothing: every cell is a `ContentCell` of
`molecules/Table`, every control a component of the design system.

## Props

| prop         | type                              | meaning                                                       |
| ------------ | --------------------------------- | ------------------------------------------------------------- |
| `data`       | `ReportData`                      | the whole report document                                     |
| `statusOf`   | `(key: string) => string \| void` | a finding kind or signal key → a key of the zone's status map |
| `kinds`      | `readonly string[]`               | the kinds the filter offers, in reading order                 |
| `localLabel` | `string`                          | how this report names the local side ("Local util")           |
| `note`       | `ReactNode`                       | the sentence beside the title: counts and a hint              |
| `clusters`   | `boolean`                         | true when the run also emits cluster rows                     |

## Columns

The six columns are one proportional template,
`minmax(0, 6fr) minmax(0, 18fr) minmax(0, 20fr) minmax(0, 5fr) minmax(0, 18fr) minmax(0, 6fr)`,
passed to the table's `colsTemplate`. The proportions follow the pixel widths
this screen had before it moved onto the design system (132 / 315 / 410 / 84 /
284 / 92 px at 1440): the two names get the room, `canonical / peer` the most of
it, the kind and the way in the least. The signals column is the one that had to
be read from the rendering rather than from the pixel list — four pills on one
line need the column's content to clear their own width, and at the old 12fr the
fourth pill dropped onto a second line and every row grew by a line. Every
column is `minmax(0, …)`, so a long path wraps inside its cell instead of
widening the panel, and the table needs no typed minimum width.

The header rides the page scroll (`stickyHeader`), and the table is NOT in
`scroll` mode: a report screen is as wide as its panel, and a second scroll box
inside a surface would trap the header. The table is `size="small"`: a finding
list is read row after row, so the cells take the zone's regular step while the
rows keep the table's own element padding — the row pitch that comes out is the
one the screen had before (53 px against 45–53 px for a two-line name and path).

## Composition

- `Toolbar/index.tsx` — `FindingsToolbar`: a `FilterBar` with one line per dial
  (kind chips as `Chip as="button"`, one `SliderField` per signal, the order as
  `Select` plus the reset `Button`).
- `Row/index.tsx` — `FindingsRow`: the six `ContentCell`s of one finding. It is
  a fragment, not a box: the table's grid places the cells. Both names are a
  `Column` (`atoms/Containers`) — the zero-gap column — so the path sits
  directly under the name; `Stack` would have put the zone's `betweenElements`
  step between them and doubled the height of every row. The name is a bold
  line, the path a `MonoText $tone="faint" $size="small"` (the zone's quietest ink, as the old screen drew it).
- The search box (`Input`), the toolbar, the table and `atoms/Pagination` are
  stacked with `atoms/Stack`, so the screen owns no CSS at all.

## Tokens read

None — the section declares no styled block. Every colour, size and rhythm comes
from the components it arranges, each reading the nearest zone theme.
