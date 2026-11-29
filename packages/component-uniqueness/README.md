# @md-code/component-uniqueness

![Overview](../../docs/screenshots/cu-overview.png)

ESLint rule and CLI that find components, raw HTML and copied JSX blocks that duplicate a
component you already have in your design system. The package is an ordinary npm module: one
runtime dependency (`@md-code/utils`), `typescript` as a peer-range dependency, and
`@md-code/sections` only as an optional peer for the HTML overview.

```mermaid
flowchart LR
    A["Canonical<br/>components"] --> M
    B["App code<br/>components · elements · parts"] --> M
    M["Match<br/>name · structure · behavior · a11y · framework"] --> F["Filter<br/>usages · child elements"]
    F --> R["Report"]
```

Structure is compared as rendered HTML with the CSS your classes resolve to, so two
differently written components with the same markup and styles match. The signals are
weighted — name `0.10`, structure `0.4`, styles `0.15`, behavior `0.15`, a11y `0.1`,
framework `0.1` — and the weighted confidence is cut into two ESLint **severity** tiers:
`error` (red) for a copy, `warn` (yellow) for a recommendation.

## Install

```sh
npm install --save-dev @md-code/component-uniqueness
```

| Package             | Where it comes from                     | Why                                                                 |
| ------------------- | --------------------------------------- | ------------------------------------------------------------------- |
| `@md-code/utils`    | `dependencies`                          | the shared file index and the repo-root helpers (installed for you) |
| `typescript`        | `dependencies`, `>=5.5.0 <7`            | the JSX/CSS parsers are TypeScript's own compiler API               |
| `eslint` `>=8.40.0` | `peerDependencies`                      | the rule is an ESLint rule; bring your own ESLint                    |
| `@md-code/sections` | **optional** peer `^0.3.0`              | only the `--overview` page / `overviewPath` needs it (see below)    |

Installed for you as well (`dependencies`): `jsdom` (renders a component to HTML), `minimatch`
(the globs), `remeda` (pipeline helpers), `tailwindcss` (resolves the CSS your classes use)
and `ts-morph` (the TypeScript AST).

Node `>=18`. The prebuilt overview bundle ships inside `dist/`, so a published install needs
no bundler, React or UI kit at all.

Minimal configuration — ESLint flat config plus one rule:

```js
// eslint.config.js
const plugin = require("@md-code/component-uniqueness");

module.exports = [
	{
		files: ["src/**/*.{ts,tsx}"],
		plugins: { "md-code": plugin },
		rules: {
			// error tier → severity 2 (red).
			"md-code/component-uniqueness": [
				"error",
				{ componentsFolder: ["src/ui/atoms", "src/ui/molecules"] },
			],
			// warn tier → severity 1 (yellow). ESLint fixes severity per RULE, so the
			// warn tier is a second rule; enable it to see the yellow findings.
			"md-code/component-uniqueness-warn": [
				"warn",
				{ componentsFolder: ["src/ui/atoms", "src/ui/molecules"] },
			],
		},
	},
];
```

`componentsFolder` is ordered: each folder is built from the ones before it, so a file in
`molecules` is compared with `atoms` and not the other way round. The first folder is the
base and is not compared with anything; files outside all of them are compared with every
folder.

## Quick start

```sh
# 1. build the catalog and see what it finds (writes reports/component-catalog.json).
#    Optional: with `cache: true` the rule refreshes this catalog itself on lint.
npx component-uniqueness --roots src/ui/atoms:src/ui/molecules

# 2. lint — the rule reads that catalog and reports duplicates in the buffer
npx eslint src
```

Generate the catalog again whenever the canonical components change; it is a build artifact
and should be gitignored. A plain `npx component-uniqueness` with no flags uses the rule
options found in `eslint.config.js` (see [Configuration discovery](#configuration-discovery)).

From this repository, build the package once and drive the CLI on its `dist/` output:

```sh
pnpm --filter @md-code/component-uniqueness build
node packages/component-uniqueness/dist/main.js --roots packages/components/atoms:packages/components/molecules --report reports/component-duplicates-components.md
node packages/component-uniqueness/dist/main.js --roots packages/components/atoms:packages/components/molecules --overview reports/component-overview.html
```

`node packages/component-uniqueness/dist/main.js --help` prints the authoritative flag list;
the table below is that list with the parser's types and defaults.

## What it reports

| messageId            | Fires when                                                                                                            | Severity  |
| -------------------- | --------------------------------------------------------------------------------------------------------------------- | --------- |
| `duplicateComponent` | A component copies a canonical one                                                                                     | error (2) |
| `partOfComponent`    | A block inside a component copies a canonical one. Needs `parts: true`                                                 | error (2) |
| `rawHtml`            | A raw element (`button`, `input`, `a`, …) should be a canonical component. Needs `rawHtml: true`                      | warn (1)  |
| `indexNotBuilt`      | The shared index is cold (see [Shared file index](#shared-file-index))                                                 | warn (1)  |

The report badges speak the same vocabulary: a copied component is **Error (red)**, a
recommendation (similar / missing / raw HTML) is a **Warning (yellow)**.

A component that already renders the canonical one is a usage, not a duplicate, and is
skipped.

## Rule options

The rule option object is validated against the schema in `index.ts` (`additionalProperties:
false`). Every key below is accepted; unknown keys are a configuration error.

| Option             | Default                                                  | Notes                                                                                                                                                                                                                                                              |
| ------------------ | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `root`             | nearest root marker (`.git`) above the linted file       | Repo root. All relative paths resolve against it.                                                                                                                                                                                                                  |
| `componentsFolder` | `[]`                                                     | Canonical folders, lowest layer first                                                                                                                                                                                                                              |
| `parts`            | `false`                                                  | Also check blocks inside components                                                                                                                                                                                                                                |
| `rawHtml`          | `false`                                                  | Also check raw elements outside the canonical folders                                                                                                                                                                                                              |
| `exportPath`       | `reports/component-catalog.json`                         | Where the catalog is read and written. `catalogPath` is the deprecated alias                                                                                                                                                                                       |
| `catalog`          | `null`                                                   | An in-memory catalog object instead of `exportPath`                                                                                                                                                                                                                |
| `overviewPath`     | `null`                                                   | HTML overview path for a `LINT_OVERVIEW=1` run; `false` disables it                                                                                                                                                                                                |
| `registry`         | `null`                                                   | An in-memory component registry instead of `registryPath`                                                                                                                                                                                                          |
| `registryPath`     | `reports/component-registry.json`                        | Read-only registry input of the CLI's report. A missing file is a normal run; the rule itself never reads it                                                                                                                                                        |
| `include`          | `[]`                                                     | Lint only matching files. Files inside `componentsFolder` are always linted                                                                                                                                                                                         |
| `exclude`          | `*.stories.*`, `*.test.*`, `*.spec.*`, `*.d.ts`, `**/__tests__/**` | Globs to skip                                                                                                                                                                                                                                             |
| `ignoreDirs`       | `node_modules`, `dist`, `build`, `out`, `coverage`       | Added to the defaults                                                                                                                                                                                                                                              |
| `exts`             | `.tsx` `.ts` `.jsx` `.js`                                | File extensions                                                                                                                                                                                                                                                    |
| `rootMarkers`      | `[".git"]`                                               | Files/dirs that mark a repo root (the root also needs a `package.json`)                                                                                                                                                                                            |
| `tsconfig`         | `null`                                                   | Used to resolve imports when a file has no `tsconfig.json` of its own                                                                                                                                                                                              |
| `weights`          | name 0.10, structure 0.4, styles 0.15, behavior 0.15, a11y 0.1, framework 0.1 | Signal weights                                                                                                                                                                                                                             |
| `thresholds`       | `{ error: 0.4, warn: 0.2 }`                              | Confidence cut-offs. Only `error` and `warn` exist; when they are equal every finding that passes is an `error`. An unknown/old key is a hard error listing the accepted keys and what each means.                                                                 |
| `indexPath`        | `.turbo/md-code/file-index.jsonl`                        | The shared file index the per-file parser facts are read from and written to, relative to `root` (or absolute). `off` disables it and parses every file on every run                                                                                                 |
| `cache`            | `true`                                                   | Maintain the catalog automatically on every lint (self-catalog). `false` only reads the catalog from disk                                                                                                                                                           |
| `warmIndex`        | `true`                                                   | On a cold index, ask for one detached `scripts/index-warm.mjs` run. `false` never asks                                                                                                                                                                              |
| `compareAll`       | `false`                                                  | Compare every candidate with every canonical folder, not only with the folders to its left                                                                                                                                                                         |
| `proposeFromLib`   | `false`                                                  | Add a `libHint` to a finding when an installed dependency already exports the equivalent ("use `Button` from …")                                                                                                                                                    |
| `includeDynamic`   | `false`                                                  | Accepted for compatibility with older configs; **no effect** in 0.3.0                                                                                                                                                                                              |
| `dynamicCatalog`   | `null`                                                   | Same: accepted, no effect in 0.3.0                                                                                                                                                                                                                                 |
| `dynamicCatalogPath` | `reports/component-catalog-dynamic.json`               | Same: accepted, no effect in 0.3.0                                                                                                                                                                                                                                 |

## CLI

```sh
npx component-uniqueness [flags]
```

| Flag                         | Value type                                       | Default                                      | What it does                                                                                 |
| ---------------------------- | ------------------------------------------------ | -------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `--roots a:b`                | colon-separated folder list                      | `componentsFolder`                           | Canonical folders, instead of the rule option                                                 |
| `--out <file>`               | path                                             | `reports/component-catalog.json`             | Catalog path                                                                                  |
| `--registry <file>`          | path                                             | `reports/component-registry.json`            | Component registry (report input only)                                                        |
| `--repo-root <dir>`          | path                                             | auto-detected from the working directory     | Repo root; must agree with the config root                                                    |
| `--check`                    | —                                                | —                                            | Exit `1` when the catalog on disk differs from a fresh one                                     |
| `--index-only`               | —                                                | —                                            | Write the catalog and this tool's index sections, then stop                                   |
| `--report [file]`            | path, optional value                             | `reports/component-duplicates-components.md` | Markdown report of every finding                                                              |
| `--overview [file]`          | path, optional value                             | `reports/component-overview.html`            | Self-contained interactive HTML page                                                          |
| `--app-roots a:b`            | colon-separated folder list                      | `.` (whole repo)                             | Where to look for candidates                                                                  |
| `--files a.tsx:b.tsx`        | colon-separated file list                        | —                                            | Scan only these app files; skips the catalog write                                            |
| `--ignore-dirs a:b`          | colon-separated folder names                     | —                                            | Extra directories to skip                                                                     |
| `--include a.tsx:b.tsx`      | colon-separated glob list                        | —                                            | Only scan matching app files                                                                  |
| `--thresholds error:warn`    | two floats, `error:warn`                         | `0.4:0.2`                                    | Confidence cut-offs                                                                           |
| `--raw-html`                 | —                                                | `false`                                      | Also report raw HTML that should be a canonical component                                     |
| `--parts`                    | —                                                | `false`                                      | Also report blocks inside components that duplicate a canonical                               |
| `--index <file\|off>`        | path or `off`                                    | `.turbo/md-code/file-index.jsonl`            | Shared file index location; `off` parses every file                                           |
| `--index-only`               | —                                                | —                                            | (see above)                                                                                   |
| `--config <file>`            | path                                             | auto-discovered                              | Read rule options from this file                                                              |
| `--no-config`                | —                                                | —                                            | Read no rule options at all                                                                   |
| `--log <file>`               | path                                             | —                                            | Per-stage JSON log                                                                            |
| `--min-cluster N`            | integer `>= 2`                                   | `3`                                          | Min app components matching one canonical to flag it as a missing component                   |
| `--verbose`                  | —                                                | `false`                                      | Also list what the filters dropped                                                            |
| `--help`, `-h`               | —                                                | —                                            | Print the usage text and exit `0`                                                             |

Every path flag (`--out`, `--registry`, `--overview`, `--index`, `--log`, `--roots`,
`--app-roots`, `--files`) resolves against the **repo root**; `--report` resolves against the
**current working directory** — the one inconsistency this version has (see
[Limitations](#limitations-and-known-debt)).

Typical calls:

```sh
# check the catalog and print the summary
npx component-uniqueness --roots src/ui/atoms:src/ui/molecules

# full report plus the interactive page
npx component-uniqueness --roots src/ui/atoms:src/ui/molecules --report reports/components.md --overview reports/components.html

# warm the shared index only (what `pnpm index:warm` calls for the whole workspace)
npx component-uniqueness --roots src/ui/atoms:src/ui/molecules --index-only
```

### Exit codes

| Code | Meaning                                                                                         |
| ---- | ----------------------------------------------------------------------------------------------- |
| `0`  | The run finished — a report full of findings is still a successful run                           |
| `1`  | Usage error, unreadable config, missing roots, empty scan, `--check` mismatch, write failure     |

The rule's findings never set the CLI exit code; the lint itself is what fails a build.

### Configuration discovery

`--config <file>` reads exactly that file (`.js`, `.mjs`, `.cjs`, `.ts`, `.json`). Without it
the CLI walks up from the working directory and, in each directory, tries in order:

1. `md-code-component-uniqueness.config.js` — a plain options object,
2. `eslint.config.js`, `eslint.config.mjs`, `eslint.config.cjs`, `eslint.config.ts` — the
   `md-code/component-uniqueness` rule options are lifted out of the flat config,
3. `.eslintrc.{js,cjs,json,yaml,yml}` — the legacy shape.

`--no-config` reads none of them. CLI flags override whatever the config supplied.

## Shared file index

`component-uniqueness` keeps the per-file parse result — the exact records the catalog holds
— in the repo's shared file index (`.turbo/md-code/file-index.jsonl`, gitignored, one record
per file) instead of only in a temp-dir cache. A file is reused when its mtime and size (then
its content hash) are unchanged, the stat stored in the section is the one the section's
facts were computed from (each value carries its own stamp, taken before the file was read,
so another tool refreshing the record's shared header does not make these facts look fresh),
the record's schema and tool fingerprint match, and the canonical name set the record
resolved `usesCanonical` against is the same; a canonical component added, removed or renamed
therefore rebuilds every record. The index is a cache, never a source of truth: a missing
file, a broken line, a foreign root, an incompatible schema, a held lock or a changed build
all fall back to parsing, and the run's findings and catalog are the same either way.

- **Where it lives**: `.turbo/md-code/file-index.jsonl` under the repo root (`indexPath`, or
  `--index`). Absolute paths are used as given; `off` / `false` disables the index entirely.
- **Cold index**: the rule refuses to build the corpus inside the ESLint server. It reports
  each file once with `indexNotBuilt` — "uniqueness index is not built or is out of date for
  this workspace; run `pnpm index:warm` — this file is not checked until then" — and asks for
  a warm run instead (`warmIndex: true`, one detached child per workspace, lock file
  `.turbo/md-code/index-warm.*.lock`, log `.turbo/md-code/index-warm.log`).
- **Warming it**: `pnpm index:warm` from the repo root (`node scripts/index-warm.mjs`), or
  `--index-only` for this tool alone. The script reads the same rule options the editor
  loads, so the fingerprint a warm run writes is the one the rule accepts.
- **Not a source of truth**: a missing file, a corrupted index, an index written by another
  checkout or another build, or a lock held by a parallel run leaves the run on its cold
  path; the findings are the same. `indexPath` does not change what is found — `thresholds`,
  `weights`, `rawHtml` and `parts` do, and they are not part of the cache key.

The self-catalog keeps the *catalog* fresh the same way: on every lint the rule walks
`componentsFolder`, re-parses only the files whose mtime+size changed (per-file cache in
`os.tmpdir()/.md-code-cache/`), and rewrites `exportPath` when the record set changed. The
refresh is capped by a time budget (`budgetMs`); past it the partial catalog is written as-is
and a budget notice is warned — better a slightly stale catalog than a frozen editor.

## Rule and files

| Question                 | Answer                                                                                                                       |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Rule names               | `md-code/component-uniqueness` (error tier), `md-code/component-uniqueness-warn` (warn tier) — ESLint fixes severity per rule |
| What the rule writes     | The catalog at `exportPath`, when it is stale (see self-catalog above). Markdown/HTML are never written by the rule           |
| What the CLI writes      | `--out` catalog, `--report` Markdown, `--overview` HTML, `--log` JSON, and this tool's sections of the shared index            |
| What the editor shows    | Diagnostics computed from the **buffer**, not the disk: an edit shows its finding before saving, and reverting removes it     |
| Cold index in the editor | One `indexNotBuilt` warning per file, plus one background warm request per workspace                                          |
| `"eslint.quiet": true`   | Hides the `warn` tier rule and the `indexNotBuilt` warning; the `error` tier stays visible                                    |

Measured on this repository's 3.0.34 ESLint server, warm index: the first validation in a
fresh process costs 6-11 s (~2.3 s of it opening the 582 MB shared index and building the
catalogue), after that 85-260 ms per validation, because the catalogue stays in memory.
_ESLint: Restart ESLint Server_ drops it.

## Outputs

| Flag                | File          | Default                                      | What it is                                                                                  |
| ------------------- | ------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `--out [file]`      | JSON catalog  | `reports/component-catalog.json`             | The canonical-component catalog the ESLint rule reads. Gitignore it                          |
| `--registry [file]` | JSON registry | `reports/component-registry.json`            | The component registry. When the file is missing, the run says so and disables the registry  |
| `--report [file]`   | Markdown      | `reports/component-duplicates-components.md` | Every finding, grouped, with its evidence                                                    |
| `--overview [file]` | HTML          | `reports/component-overview.html`            | One self-contained page                                                                      |
| `--log [file]`      | JSON          | —                                            | A per-stage log for auditing a decision                                                      |

### Markdown report

`--report` writes, in order:

- `# Component duplicates (component-level funnel)` — the run's numbers,
- `## Error (confidence ≥ error threshold)` and `## Warning (below error threshold)` — every
  duplicate or raw-HTML finding, each with the reason it matched,
- `### Why each one matched` — the signal-by-signal evidence behind a pair,
- `## Potentially missing component` — N app components that re-implement one component,
- `## Raw HTML outside the canonical packages`,
- `## Partial duplicates (parts)`,
- `## Filtered out` — what the usages/child-element filters dropped (with `--verbose`).

### HTML overview

`--overview` writes one self-contained page with the same findings as an interactive report:
tabs **Summary**, **By folder**, **Findings**, plus the link-only **By similarity** and
**Pair** pages. The page's bodies come from `@md-code/sections/report` (and
`@md-code/sections/report/pair-lenses`); if that optional peer is not installed, `--overview`
fails with an install hint instead of writing a blank page.

## Limitations and known debt

- Records for files that no longer exist are only dropped by a **full** run (`--index-only`
  included). A `--files` run and a `--check` run never write the index, so a stale section can
  survive until the next full run; it is a cache, so nothing is reported wrongly because of it.
- The self-catalog refresh is time-budgeted. On a very large tree the first lint after a big
  canonical change can compare against a partial catalog for one run.
- `--index off` is honest but slow: every run parses every file (~2 GB of memory for a
  mid-size workspace), which is why the index exists.
- The `--report` path resolves against the working directory while every other path flag
  resolves against the repo root.
- `includeDynamic`, `dynamicCatalog` and `dynamicCatalogPath` are still in the schema for
  config compatibility and have no effect in 0.3.0.

## Pipeline

1. **Collect** — walk `componentsFolder` (or `--roots`), skipping `ignoreDirs`, `exclude` and
   the configured `exts`.
2. **Parse** — JSX/TSX through the TypeScript compiler API, classes through the CSS parsers,
   so every component becomes a small record: name, props, rendered structure, styles,
   behavior, a11y, framework traits.
3. **Catalog** — the records are written to `exportPath`; this is the only thing the rule
   compares against.
4. **Match** — every candidate against the visible canonical folders, each signal scored and
   weighted into one confidence.
5. **Filter** — a component that renders the canonical one is a usage; child elements that
   belong to a matched parent are dropped.
6. **Report** — tier by severity, then Markdown and/or HTML.

## In VS Code

The catalogue is built once per ESLint server process and kept in memory. The rule is purely
mechanical: it compares the live file against the catalogue and never reads
`reports/component-registry.json`, so a repo without a registry is a normal run.

- Diagnostics are computed from the **buffer**, not from the disk, so an edit shows its
  finding before the file is saved.
- `eslint.workingDirectories: [{ "mode": "auto" }]` is what makes the server find your
  `eslint.config.js`.
- `"eslint.quiet": true` hides warnings and information — only `error`-severity messages
  survive, so enable `component-uniqueness-warn` deliberately if you want the yellow tier.

## Scripts

Package scripts (`pnpm --filter @md-code/component-uniqueness <script>` from the repo root;
each script runs in the package folder):

| Script                     | Runs                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `build`                    | `clean` → `tsc -p tsconfig.json` → `prebuild:report` (bundles the `--overview` page)                                                                                                                                                                                                                                                                                                        |
| `clean`                    | Removes `dist/`                                                                                                                                                                                                                                                                                                                                                                            |
| `prebuild:report`          | `node scripts/build-report-bundle.mjs`                                                                                                                                                                                                                                                                                                                                                     |
| `typecheck`                | `tsc -p tsconfig.json --noEmit`                                                                                                                                                                                                                                                                                                                                                            |
| `test`                     | `vitest run`                                                                                                                                                                                                                                                                                                                                                                               |
| `lint`                     | `eslint .`                                                                                                                                                                                                                                                                                                                                                                                 |
| `format`                   | Prettier `--write` over the package's `ts/tsx/js/jsx/css/json`                                                                                                                                                                                                                                                                                                                             |
| `format:check`             | The same globs with `--check`                                                                                                                                                                                                                                                                                                                                                              |
| `lint:products`            | `ESLINT_BIN="$PWD/node_modules/.bin/eslint"; cd ../.. && NODE_OPTIONS=--max-old-space-size=13312 LINT_OVERVIEW=0 "$ESLINT_BIN" --config packages/follow-architecture/eslint.products.config.mjs packages apps` — the whole workspace linted ONCE with uu/eu/cu/fa registered as ESLint rules, findings in the console. Turbo task `lint:products`; the root `pnpm lint` runs it after the per-package lints |
| `lint:products:overview`   | the same run with `LINT_OVERVIEW=1`: identical console output, and each product also writes its page under `reports/`. Turbo task `lint:products:overview`; the root `pnpm lint:overview` runs it                                                                                                                                                                                            |
| `gen:catalog`              | `node dist/main.js` — regenerate the catalog                                                                                                                                                                                                                                                                                                                                               |
| `overview`                 | `node dist/main.js --overview`                                                                                                                                                                                                                                                                                                                                                             |

Repo-root commands:

| Command              | Runs                                                                                                                                                                                                                                                                                                                                          |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test:packages` | `turbo test --filter=./packages/*` — the test suite of every package                                                                                                                                                                                                                                                                          |
| `pnpm check:all`     | `turbo run build typecheck lint test format:check`                                                                                                                                                                                                                                                                                            |
| `pnpm lint`          | `turbo run lint` (every package's own ESLint, stylelint and tsc) and then `turbo run lint:products --filter=@md-code/follow-architecture` — the four products as ESLint rules over `packages` and `apps`. Findings go to the console; a finding in either phase exits non-zero |
| `pnpm typecheck`     | `turbo run typecheck`                                                                                                                                                                                                                                                                                                                         |
| `pnpm format:check`  | Prettier `--check` over `packages/**/*.{ts,tsx,js,jsx,css,json}`                                                                                                                                                                                                                                                                              |
| `pnpm index:warm`    | `node scripts/index-warm.mjs` — build the shared file index for every product at once (log `.turbo/md-code/index-warm.log`)                                                                                                                                                                                                                   |
| `pnpm lint:overview` | the same two phases with `lint:products:overview` — identical console output, plus `reports/utils-overview.html`, `reports/entities-overview.html`, `reports/component-overview.html` and `reports/architecture-overview.html`                                                                                                               |

## Report layout

`report/` is the reader layer: `cli-report.ts` (the `--report` markdown), `explain.ts` /
`evidence.ts` (the evidence behind a pair) and `user-report/` — the React app the `--overview`
flag writes:

```
report/user-report/
  data/            findings → the JSON payload the page renders
  html/shell.ts    the page shell with the prebuilt bundle inlined
  src/routes.ts    the five routes (three tabs, two link-only pages)
  src/ReportPage.tsx  the page shell, from @md-code/sections/report
  src/screens.tsx  one screen per route
  src/vocabulary.tsx  this product's labels and tiers
  src/main.tsx     the app entry
  build/bundle.ts  getBundle(): the prebuilt asset, else an on-the-fly esbuild compile
```

The bundle is written to `dist/report/user-report/build/bundle.prebuilt.js` by
`scripts/build-report-bundle.mjs`.

### Prebuilt overview bundle

The `--overview` page inlines a React app. It is compiled at **package build time**:
`scripts/build-report-bundle.mjs` runs the same esbuild config and writes
`dist/report/user-report/build/bundle.prebuilt.js`, shipped inside `dist/`. The published CLI
therefore never needs `esbuild`, React, `styled-components` or `@md-code/sections` at runtime
— they are `devDependencies`.

Running from source without a build still works: when the asset is missing, `getBundle`
compiles `src/` on the fly and caches it in `os.tmpdir()` (dev fallback). `pnpm build` = `tsc`
followed by `prebuild:report`. Build the workspace with `turbo build` / `pnpm -r run build` so
`@md-code/sections` is compiled before this package bundles its view.

## Version and license

`0.3.0`, [Apache License 2.0](./LICENSE).
