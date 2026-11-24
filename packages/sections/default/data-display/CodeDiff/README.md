# CodeDiff — a code-diff SECTION on the `@md` contract

The code-diff board moved here from the standalone `code-diff` package. It is a
**section**: it composes its own columns / rows / ribbons / surface into one
board, and it exposes a contract-aware `CodeDiff` component.

## What is copied unchanged

`board/ columns/ rows/ ribbon/ surface/ components/ styles/{theme-types,
default-theme}.ts config.ts constants.ts index.ts view.tsx tests/` are the
original feature library, byte-for-byte except where noted below. That library
has its own **feature theme** (`Theme`: `paper`, `panel`, `edge`, `text`, `dim`,
`faint`, `mono`, `paint`, `ribbon`, `shadow`, plus an open semantic-colour map)
and its own nested `ThemeProvider`. Its styled components read `p.theme.mono`
etc. Those reads are the board's *feature contract* — like a chart library's
own `theme` prop. Rewriting ~5k lines of them to the `@md` contract would put
the visual parity this move exists to preserve at risk, so the boundary is
explicit instead.

## The boundary (the only `@md` readers)

`CodeDiff.tsx` and `styles/from-contract.ts` are the ONLY files that read the
`@md` contract:

```
@md ThemeProvider (contract)
└── CodeDiff section                      ← reads useTheme() (ThemeInterface)
    ├── code zone ThemeProvider           ← nearest palette + codeEditor font roles
    └── Board theme={derived}             ← feature theme (paper/panel/…)
        └── BoardProvider ThemeProvider   ← installs the feature theme
            └── board styled components   ← read p.theme.mono (unchanged)
```

* `codeZoneFromContract` composes a code **zone** (README §2/§5.5): the nearest
  theme's palette with the `codeEditor` zone's font roles, so `font.family.text`
  is monospace inside the zone. No contract field is invented; the zone is made
  of existing theme values.
* `boardThemeFromContract` translates contract fields into the feature theme:

| board field | contract source                                   |
|-------------|---------------------------------------------------|
| `paper`     | `colors.section`                                  |
| `panel`     | `colors.overlay` (the layer above the page)       |
| `edge`      | `color-mix(in srgb, sectionContent 25%, transparent)` |
| `text`      | `colors.sectionContent`                           |
| `dim`       | `color-mix(in srgb, sectionContent 60%, transparent)` |
| `faint`     | `color-mix(in srgb, sectionContent 35%, transparent)` |
| `mono`      | `font.family.text` (monospace in the code zone)   |
| `paint`     | `color-mix(in srgb, highlighted 40%, transparent)`|
| `ribbon`    | `color-mix(in srgb, highlighted 60%, transparent)`|
| `shadow`    | `shadows.content`                                 |
| `colors.*`  | `colors.status.*` (owner vocabulary)              |

`panel` uses `overlay`, not `section`: rows and the toolbar sit ON `paper`, and
`overlay` is the contract's "layer above the page", so the rows read as a
separate plane instead of sinking into the backdrop.

## Semantic diff keys are the owner's (README §3.4)

`duplicate / unique / added / removed / changed / conflict` are application
vocabulary, not `styles` vocabulary. The board never invents a hue:

* every key declared by the nearest theme's open `colors.status` map is
  translated into a board semantic colour (`fill` = status `background`,
  `text` = status `content`, `hot`/`paint` derived with `color-mix`);
* any key the map does not declare falls back to the standalone preset
  (`styles/default-theme.ts`) through `resolveTheme`'s shallow merge.

A caller may pass `theme` to override any field; it is merged last.

## Standalone use

`Board`, `defaultTheme`, `resolveTheme`, `Actions`, `Chip`, `Toolbar`,
`Legend`, `Typography` are re-exported. `Board` alone (with no `theme` prop)
renders exactly like the original package — same preset, same output.

## Package subpaths

| subpath                   | entry                     |
|---------------------------|---------------------------|
| `@md-code/sections/code-diff`  | `CodeDiff.tsx` (section)  |
| `@md-code/sections/code-diff/model` | `index.ts` (pure helpers/types) |
| `@md-code/sections/code-diff/interface` | `interface-types.ts` (types only) |

## Tests

`tests/model` (pure logic) and `tests/view` (jsdom React board) came across
unchanged; they exercise the board with its own feature theme.

## Typing note

`packages/sections/styled.d.ts` adds the board's surface shell as OPTIONAL to
`DefaultTheme` (on top of the `@md` `ThemeInterface`). This is what lets the
copied internal styled components keep their `p.theme.mono` reads without
declaring the feature theme to be contract vocabulary. `BoardProvider` asserts
its complete feature theme to the merged type in one documented place.
