# report

The report section: the six surfaces a scanner report is made of, drawn once,
with every word supplied by the page that owns it.

```ts
import {
  ReportShell, SummaryBoard, FindingsTable, GroupBrowser, FolderBrowser, PairBrowser,
  type ReportData,
} from "@md-code/sections/report";
```

## The six surfaces

| surface | what it draws |
| --- | --- |
| `ReportShell` | the page frame: header, tab strip, tone legend |
| `SummaryBoard` | the counters, the kind breakdown, the biggest groups |
| `FindingsTable` | every finding, filterable by kind, signal and text |
| `GroupBrowser` | findings grouped by similarity, each group openable to a pair |
| `FolderBrowser` | the by-folder tree over `@md-code/sections/folder-structure` |
| `PairBrowser` | one pair's diff, drawn by the code-diff board |

Each surface takes the document (`ReportData`) plus the props it needs to speak
the product's language. `Panel` — the section's own file `./Panel`, not a package
subpath — is the lifted card every surface is built from; it installs the report
zone theme, so a screen places panels and never imports `Surface` or a theme
itself.

## How a product plugs its vocabulary

Nothing in this section knows a product's words. A page passes them in:

- `statusOf(key)` — a finding kind, a severity or a signal key → a key of the
  report zone's `colors.status` map (the zone decides the pixels, the product
  decides the meaning);
- `counts`/`countKinds`, `tiles`, `kinds` — the labels and the order of a
  report's own counters and filters;
- `hrefFor*`/`buildHref` — the router: the section links where the product says;
- `note`/`messages` — the sentences a report writes about its own run.

Every screen takes that vocabulary in ONE shape, `ReportScreenProps`
(`./model/screen.ts`): the folder and the group browsers spell nothing of their
own, and the pair screen's panel and board take their props out of the panel's
(`./PairBrowser/pane/types.ts`, `PairPaneProps = Pick<PairPanelProps, …> & …`)
rather than repeating the same fifteen fields. A range a lane paints — AST,
snapshot, control flow, names — is the one `PairRange` of `./model/pair/types.ts`.

## The pair engines

A pair is drawn by a board engine, and a report brings the one its payload
supports — importing `@md-code/sections/report` alone leaves both out of the
bundle:

- `@md-code/sections/report/pair-lenses` — `lensesEngine`: the
  signature/structure/AST/control-flow board of two code columns compared by
  correspondence ranges;
- `@md-code/sections/report/pair-snapshot` — `snapshotEngine`: five columns for
  a report that compares what a framework BUILDS (the html tree, the screen
  reader's reading, the resolved CSS), with the CSS comparator handed in as
  `SnapshotDeps`.

A report that compares LINK TABLES (named lanes, no correspondence lines) passes
`buildPairBoard` from this section as `engine.board`.
