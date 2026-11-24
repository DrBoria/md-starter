# FolderStructure — the by-folder report SECTION

The report organised **by folder**, as a generic, contract-themed section. It
moved out of the three uniqueness reports (`utils-uniqueness`,
`entities-uniqueness`, `component-uniqueness`), whose `FoldersScreen.tsx` were
byte-identical copies of it.

A verdict is a fact about a folder before it is a fact about a file: the team
that owns `src/app/order` fixes what is in it. The tree carries the counts of
every kind of finding **below** each folder, so a collapsed row already says how
much work is inside; opening a folder lists its findings, each with the caller's
own row and detail (diff / decision strip) inside it.

## The contract

The section owns the **layout** (two panes, the filter, the tree, selection) and
knows **no rule package**. Everything with a domain meaning is the caller's:

| prop | what it is |
|------|------------|
| `root` | `FolderNode` tree: `{ path, name, depth, counts, findings, children }` |
| `findingsById` | `Map<id, unknown>` — the section only reads through it, never inspects |
| `selectedFolder` / `selectedFinding` | the route's selection (with sane fallbacks) |
| `countKinds` | the badges to paint: `{ key, label, tone? }`; `tone` is a `colors.status` key |
| `hrefForFolder` / `hrefForFinding` | the router, supplied by the caller |
| `renderFinding` | the body of one finding row (the section draws the link + state) |
| `renderDetail` | the body of the detail panel (the caller's diff preview / decision strip) |
| `accentOf` | a finding's accent colour (the active row's rule, the panel stripe) |
| `listMaxHeight` | the bound of the scrolling findings list (default `200px`) |

A new rule language is **data**: build a `FolderNode` tree, name your kinds and
hand in slots. No edit here.

## Theme (README §2/§6)

It reads the **nearest** `@md` theme and forces no zone: nest your own
`ThemeProvider` around it. `styles.ts` reads only contract fields —
`colors.section/sectionContent/overlay/highlighted`, `border.*`, `font.*`,
`offsets.*`, `elements.sidebar.width`, `effects.interaction.*`. The inks the
contract has no entity for (`edge`, `dim`, `faint`) are the zone's own CHROME
keys of its open `colors.status` map (the code board's idiom, README §3.4),
resolved once in `theme.ts` and handed to the styles as transient props — no new
contract field, no per-theme branch.

A count badge resolves its `tone` against the same `colors.status` map, falling
back to the zone pair when the nearest theme declares no such key.

## Tests

`tests/model` — the pure tree helpers (`flattenTree`, `subtreeFindingIds`,
`visibleFolders`, `selectFolder`, `resolveFindings`, `selectFinding`).
`tests/view` — the section in jsdom, driven through its slots.
