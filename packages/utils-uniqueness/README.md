# @md-code/utils-uniqueness

![Overview](../../docs/screenshots/uu-overview.png)

ESLint rule and CLI that find utility functions which duplicate a canonical util you already
have in your shared utils folder. The package is an ordinary npm module: one dependency
(`@md-code/utils`), one optional peer (`@md-code/sections`, only for the HTML overview).

```mermaid
flowchart LR
    A["Canonical<br/>utils"] --> M
    B["App code<br/>functions · blocks"] --> M
    M["Match<br/>signature · structure · AST · control flow"] --> F["Filter<br/>usages · no-structure"]
    F --> R["Report"]
```

A candidate is compared against every canonical util on four groups of criteria, only after
the function has been fully normalized and inlined:

| Group            | What is compared                                                                                   |
| ---------------- | -------------------------------------------------------------------------------------------------- |
| **Signature**    | Canonical signature, a shape-hash of the parameter types, and the role of each parameter           |
| **Structure**    | The inlined/unrolled body plus a side-effect fingerprint                                           |
| **AST**          | Subtree multiset hashing + Jaccard similarity, and a structural sequence compared with Levenshtein |
| **Control flow** | The control-flow graph and a def-use summary                                                       |

Each group produces a score in `0..1`; the four are combined into a single confidence with
configurable weights, then cut into two ESLint **severity** tiers: `error` (red) and `warn`
(yellow). A _kind_ of finding still has a name, but a _tier_ is a severity.

## Install

```sh
npm install --save-dev @md-code/utils-uniqueness
```

| Package               | Where it comes from | Why                                                                 |
| --------------------- | ------------------- | ------------------------------------------------------------------- |
| `@md-code/utils`      | `dependencies`      | the shared file index and the repo-root helpers (installed for you) |
| `eslint` `>=8.40.0`   | `peerDependencies`  | the rule is an ESLint rule; bring your own ESLint                   |
| `@md-code/sections`   | **optional** peer   | only the `--overview` page / `overviewPath` needs it (see below)    |

Installed for you as well (`dependencies`): `minimatch` (the globs), `remeda` (pipeline
helpers) and `ts-morph` (the TypeScript AST).

Node `>=18`. The rule has no dependency on a bundler, React or a UI kit; the prebuilt
overview bundle is shipped inside `dist/`.

Minimal configuration — ESLint flat config plus one rule:

```js
// eslint.config.js
const plugin = require("@md-code/utils-uniqueness");

module.exports = [
	{
		files: ["src/**/*.{ts,tsx}"],
		plugins: { "md-code": plugin },
		rules: {
			// error tier → severity 2 (red).
			"md-code/utils-uniqueness": ["error", { utilsFolder: ["src/utils"] }],
			// warn tier → severity 1 (yellow). ESLint fixes severity per RULE, so the
			// warn tier is a second rule; enable it to see the yellow findings.
			"md-code/utils-uniqueness-warn": ["warn", { utilsFolder: ["src/utils"] }],
		},
	},
];
```

## Quick start

```sh
# 1. build the catalog and see what it finds (writes reports/utils-catalog.json).
#    Optional: with `cache: true` the rule refreshes this catalog itself on lint.
npx md-code-utils-uniqueness --roots src/utils

# 2. lint — the rule reads that catalog and reports duplicates in the buffer
npx eslint src
```

Generate the catalog again whenever the canonical utils change; it is a build artifact and
should be gitignored. A plain `npx md-code-utils-uniqueness` with no flags uses the rule
options found in `eslint.config.js` (see [Configuration discovery](#configuration-discovery)).

From this repository, build the package once and drive the CLI on its `dist/` output:

```sh
pnpm --filter @md-code/utils-uniqueness build
node packages/utils-uniqueness/dist/main.js --roots packages/utils --report reports/utils-duplicates.md
node packages/utils-uniqueness/dist/main.js --roots packages/utils --overview reports/utils-overview.html
```

`node packages/utils-uniqueness/dist/main.js --help` prints the authoritative flag list
(`report/usage.ts`); the table below is that list with the parser's types and defaults.

## What it reports

| messageId       | Fires when                                                                 | Severity  |
| --------------- | -------------------------------------------------------------------------- | --------- |
| `duplicateUtil` | An exported util duplicates a canonical one                                | error (2) |
| `similarUtil`   | An exported util resembles a canonical one                                 | warn (1)  |
| `partOfUtil`    | A block inside a function duplicates a canonical util. Needs `parts: true` | error (2)  |
| `indexNotBuilt` | The shared index is cold (see [Shared file index](#shared-file-index))      | warn (1)  |

The **kind** of a finding (duplicate, partial, missing util, cross-file copy, trash one-liner)
keeps its own name; its **severity** is `error` for a copy (duplicate, partial, cross-file)
and `warn` for a recommendation (similar, missing util, trash one-liner).

A function that already calls the canonical util is a usage, not a duplicate, and is skipped.

## Rule options

The rule option object is validated against the schema in `index.ts` (`additionalProperties:
false`). Every key below is accepted; unknown keys are a configuration error.

| Option           | Default                                                  | Notes                                                                                                                                                                                                                              |
| ---------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `root`           | nearest root marker (`.git`) above the linted file       | Repo root. All relative paths resolve against it.                                                                                                                                                                                  |
| `utilsFolder`    | `[]`                                                     | Canonical folders, lowest layer first                                                                                                                                                                                              |
| `parts`          | `false`                                                  | Also check blocks inside functions (≥3 statements)                                                                                                                                                                                 |
| `exportPath`     | `reports/utils-catalog.json`                             | Where the catalog is read and written. `catalogPath` is the deprecated alias                                                                                                                                                       |
| `catalog`        | `null`                                                   | An in-memory catalog object instead of `exportPath`                                                                                                                                                                                |
| `overviewPath`   | `null`                                                   | HTML overview path for the rule run; `false` disables it                                                                                                                                                                           |
| `registry`       | `null`                                                   | An in-memory library registry instead of `registryPath`                                                                                                                                                                            |
| `registryPath`   | `reports/utils-registry.json`                            | Read-only library inventory for `proposeFromLib`. Optional: when the file is absent the inventory is built from the project's `package.json` and cached in `os.tmpdir()`, keyed by that file's mtime |
| `include`        | `[]`                                                     | Lint only matching files. Files inside `utilsFolder` are always linted                                                                                                                                                              |
| `exclude`        | tests, stories, e2e, `**/*.d.ts`, `**/__tests__/**`      | Globs to skip (see `DEFAULT_TEST_EXCLUDES`)                                                                                                                                                                                        |
| `ignoreDirs`     | `node_modules`, `dist`, `build`, `out`, `coverage`       | Added to the defaults                                                                                                                                                                                                              |
| `exts`           | `.ts` `.tsx` `.js` `.jsx`                                | File extensions                                                                                                                                                                                                                    |
| `rootMarkers`    | `[".git"]`                                               | Files/dirs that mark a repo root                                                                                                                                                                                                   |
| `tsconfig`       | `null`                                                   | Explicit tsconfig path, for a project whose config does not sit above its sources. Otherwise the nearest `tsconfig.json` per file is used, so `paths`/`baseUrl` aliases resolve |
| `weights`        | signature 0.2, structure 0.3, ast 0.35, controlFlow 0.25 | Signal weights                                                                                                                                                                                                                     |
| `thresholds`     | `{ error: 0.75, warn: 0.65 }`                            | Confidence cut-offs. Only the keys `error` and `warn` exist; when they are **equal** every finding that passes is an `error`. An unknown/old key is a hard error that lists the accepted keys and what each means.                 |
| `indexPath`      | `.turbo/md-code/file-index.jsonl`                        | The shared file index the per-file parser facts are read from and written to, relative to `root` (or absolute). `off` disables it and parses every file on every run                                                               |
| `cache`          | `true`                                                   | Maintain the catalog automatically on every lint (self-catalog). `false` only reads the catalog from disk                                                                                                                           |
| `warmIndex`      | `true`                                                   | On a cold index, ask for one detached `scripts/index-warm.mjs` run. `false` never asks                                                                                                                                              |
| `knownDuplicates`| `[]`                                                     | Accepted duplicates: `[[globA, globB], ...]` pairs of file-set globs whose findings are not reported                                                                                                                                |
| `compareAll`     | `false`                                                  | Compare every candidate with every canonical, not only with the folders to its left                                                                                                                                                |
| `proposeFromLib` | `false`                                                  | Also suggest replacements from installed dependencies (needs the registry)                                                                                                                                                          |

## CLI

```sh
npx md-code-utils-uniqueness [flags]
```

| Flag                      | Type / default                                                                                                        | Description                                                                                                                                  |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `--roots a:b`             | colon-separated dirs, from `utilsFolder`                                                                              | Canonical folders                                                                                                                            |
| `--out <file>`            | path, default `reports/utils-catalog.json`                                                                            | Catalog path (resolved against the repo root)                                                                                                |
| `--registry <file>`       | path, default `reports/utils-registry.json`                                                                           | Library registry path (resolved against the repo root)                                                                                       |
| `--repo-root <dir>`       | dir, default: auto-detected from the working directory                                                                | Repo root. A value that disagrees with the config's root is an error                                                                         |
| `--check`                 | flag                                                                                                                  | Exit 1 if the catalog on disk differs from a fresh build; writes nothing                                                                     |
| `--report [file]`         | optional path, default `reports/utils-duplicates.md`                                                                  | Markdown report of every finding. Resolved against the **working directory**                                                                 |
| `--overview [file]`       | optional path, default `reports/utils-overview.html`                                                                  | Interactive HTML page. Resolved against the **repo root**. Opt-in: a plain `eslint src` run never writes it                                  |
| `--app-roots a:b`         | colon-separated dirs, default: repo root                                                                              | Folders to scan for the report                                                                                                               |
| `--files a.ts:b.ts`       | colon-separated files                                                                                                 | Only these app files are scanned; the canonical roots stay folder-based. Skips the catalog                                                                 |
| `--ignore-dirs a:b`       | colon-separated names                                                                                                 | Extra directories to skip                                                                                                                    |
| `--include a.ts:b.ts`     | colon-separated globs                                                                                                 | Only scan matching app files                                                                                                                 |
| `--index <file\|off>`     | path or `off`, default `.turbo/md-code/file-index.jsonl` under the repo root                                          | Shared file index; `off` parses every file on every run                                                                                      |
| `--index-only`            | flag                                                                                                                  | Write the catalog and this tool's index sections, compact the index, then stop — no matching, no reports. This is the warm run               |
| `--thresholds error:warn` | two floats, default `0.75:0.65`                                                                                       | Confidence cut-offs, e.g. `0.75:0.65`                                                                                                        |
| `--parts`                 | flag                                                                                                                  | Also report blocks inside functions that duplicate a canonical util                                                                          |
| `--propose-utils`         | flag                                                                                                                  | Cluster app-side matches into extraction proposals; valueless one-liners move to the Trash section                                            |
| `--min-cluster N`         | integer `>=2`, default `3`                                                                                            | Min app utils matching one canonical to flag it as a missing util                                                                            |
| `--config <file>`         | path                                                                                                                  | Read rule options from a specific `eslint.config.js` or options file                                                                         |
| `--no-config`             | flag                                                                                                                  | Read no options file at all: the command line describes the whole run                                                                        |
| `--log <file>`            | path                                                                                                                  | Write a per-stage JSON log                                                                                                                   |
| `--verbose`               | flag                                                                                                                  | Also list what the filters dropped                                                                                                           |
| `--quiet`                 | flag                                                                                                                  | Suppress the informational output (warnings still go to stderr)                                                                              |
| `--help`, `-h`            | flag                                                                                                                  | Print usage and exit 0                                                                                                                       |

Examples, one per typical job:

```sh
# build/refresh the catalog for the canonical folder and check it is current
npx md-code-utils-uniqueness --roots src/utils --check

# full report against the catalog, plus the interactive page
npx md-code-utils-uniqueness --roots src/utils --report reports/utils-duplicates.md --overview reports/utils-overview.html

# warm the shared index only (what `pnpm index:warm` calls for the whole workspace)
npx md-code-utils-uniqueness --roots src/utils --index-only

# one pair of files, no catalog, no index
npx md-code-utils-uniqueness --files src/a.ts:src/b.ts --roots src/utils --index off --no-config
```

### Exit codes

| Code | Meaning                                                                                                    |
| ---- | ---------------------------------------------------------------------------------------------------------- |
| `0`  | The run finished: catalog written, report written, `--check` found the catalog current, or `--help`         |
| `1`  | Any failure: unknown argument, missing value, no scan roots, a roots entry that does not exist or is empty, a `--repo-root` that conflicts with the rule root, a stale catalog under `--check`, or a failed write. The reason is printed on stderr as `utils-uniqueness: <sentence>` |

Findings do **not** change the exit code; the CLI reports, it does not gate. Only `--check`
(catalog staleness) and an actual error exit non-zero.

### Configuration discovery

| Order | Source                                                                                |
| ----- | ------------------------------------------------------------------------------------- |
| 1     | `--config <file>` — that file only                                                     |
| 2     | `--no-config` — nothing                                                               |
| 3     | flat config: `md-code-utils-uniqueness.config.{js,mjs,cjs,ts}`, then `eslint.config.{js,mjs,cjs,ts}` |
| 4     | legacy: `.eslintrc.{js,cjs,json,yaml,yml}`                                            |

Options are read from the entry whose rule is `md-code/utils-uniqueness` (either tier). CLI
flags override them. The **rule root** (the `root` option, else the nearest root marker above
the config file) anchors the config's own relative paths; `--repo-root` anchors the flag
paths. A `--repo-root` that disagrees with the config root is an error.

### Paths: what is relative to what

| Path                       | Resolved against                       |
| -------------------------- | -------------------------------------- |
| `--roots`, `--app-roots`, `--files`, `--include`, `--index`, `--out`, `--registry`, `--overview` | the repo root |
| `--report`                 | the current working directory          |
| `--log`                    | the current working directory          |
| rule options (`exportPath`, `registryPath`, `overviewPath`, `indexPath`) | the rule root |

## Shared file index

Parsing a file into facts (signature, tree, control flow) is the slow half of a run, and
nothing about it depends on the thresholds — so the facts are cached in one index shared by
the products and by the rule, and a warm run re-parses only the files whose mtime, size or
content hash changed — and only while the facts carry the stat they were computed from: the
value is stamped with the file's stat taken before it was read, so another tool refreshing
the record's shared header does not make these facts look fresh (a value written before that
stamp existed is re-parsed once).

- **Where it lives**: `.turbo/md-code/file-index.jsonl` under the repo root (`indexPath`, or
  `--index`). Absolute paths are used as given; `off` / `false` disables the index entirely.
- **What a record holds**: one JSON line per file — the shared header (`p` path, `m` mtime,
  `s` size, `h` content hash) plus one opaque section per tool. This package's section is
  stamped with a schema version (`v`), a tool fingerprint (`tool`: package version + the
  config that changes facts + a hash of `dist/`) and, where a fact depends on a global input,
  a `sig`. A version bump, a fingerprint change (a rebuild with different code, a changed
  option), a stat mismatch or a missing stamp all mark the record stale; it is recomputed.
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
  `weights` and `parts` do, and they are not part of the cache key.
- **The rule never builds the index**: `cache: false` reads only the catalog on disk and never
  touches the index; `indexPath: false` (or `off`) parses files inline.

The self-catalog keeps the *catalog* fresh the same way: on every lint the rule walks
`utilsFolder`, re-parses only the files whose mtime+size changed (per-file cache in
`os.tmpdir()/.md-code-cache/`), and rewrites `exportPath` when the record set changed. The
refresh is capped by a time budget (`budgetMs`); past it the partial catalog is written as-is
and `CatalogBudget` is warned — better a slightly stale catalog than a frozen editor.

## Rule and files

| Question                              | Answer                                                                                                                            |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Rule names                            | `md-code/utils-uniqueness` (error tier), `md-code/utils-uniqueness-warn` (warn tier) — ESLint fixes severity per rule              |
| What the rule writes                  | The catalog at `exportPath`, when it is stale (see self-catalog above). Markdown/HTML are never written by the rule                |
| What the CLI writes                   | `--out` catalog, `--report` Markdown, `--overview` HTML, `--log` JSON, and this tool's sections of the shared index                 |
| What the editor shows                 | Diagnostics computed from the **buffer**, not the disk: an edit shows its finding before saving, and reverting removes it           |
| Cold index in the editor              | One `indexNotBuilt` warning per file, plus one background warm request per workspace                                                |
| `"eslint.quiet": true`                | Hides the `warn` tier rule and the `indexNotBuilt` warning; the `error` tier stays visible                                          |

Measured on this repository's 3.0.34 server: the first validation in a fresh process costs
6-11 s (warm index; ~2.3 s of it is opening the 582 MB index), after that 85-260 ms per
validation, because the catalog stays in memory. Restart the server to drop it.

## Outputs

| Flag                | File          | Default                       | What it is                                                                                 |
| ------------------- | ------------- | ----------------------------- | ------------------------------------------------------------------------------------------ |
| `--out [file]`      | JSON catalog  | `reports/utils-catalog.json`  | `{ generatedAt, utils: [...] }` — the canonical-util catalog the rule reads. Gitignore it   |
| `--registry [file]` | JSON registry | `reports/utils-registry.json` | Optional library inventory read for `proposeFromLib`; never written by this package            |
| `--report [file]`   | Markdown      | `reports/utils-duplicates.md` | Every finding, grouped, with its evidence                                                  |
| `--overview [file]` | HTML          | `reports/utils-overview.html` | One self-contained page: diffs and decisions                                               |
| `--log [file]`      | JSON          | —                             | A per-stage log for auditing a decision                                                    |

### Markdown report

`# Utility duplicates (function-level funnel)`, then:

1. `## Error (confidence ≥ error threshold)` / `## Warning (below error threshold)` — one
   table row per finding with confidence and evidence; `### Why each one matched` explains the
   groups that agreed.
2. `## Partial duplicates` — blocks found with `parts: true`.
3. `## Inside `<folder>` — utils folder duplicates` — one section per canonical folder.
4. `## Potentially missing util`, `## Worth moving to utils — cross-file copies`,
   `## Trash — inline these` — the proposals (`--propose-utils` / `--min-cluster`).
5. `## Filtered out` (`--verbose`) — what the filters dropped and why.
6. `## Not read` — files skipped and the reason (unparsable, ignored, over budget).

### HTML overview

A single self-contained page (React app inlined; no network) with three tabs and two deep
links, declared once in `report/user-report/src/routes.ts`: **Summary**, **By folder**,
**Findings**, plus the non-tab pages **By similarity** and **Pair**. The screen bodies come
from `@md-code/sections/report` (`FindingsTable`, `FolderBrowser`, `GroupBrowser`,
`PairBrowser`, `SummaryBoard`, `buildHref`, `ReportData`) and `@md-code/sections/report/pair-lenses`;
this package owns the data payload, the routes and the vocabulary.

`--overview` needs the optional peer `@md-code/sections` at runtime. When it is missing the
run fails with: "the overview page needs the optional peer dependency @md-code/sections
(<reason>); install it, or drop overviewPath / `--overview` to run without a page". The
published page itself never needs React at runtime: the bundle is built at package build time
(`scripts/build-report-bundle.mjs` → `dist/report/user-report/build/bundle.prebuilt.js`); when
that asset is missing (a source checkout without a build), `getBundle` compiles the app on the
fly and caches it under `os.tmpdir()`.

## Limitations

- The self-catalog stamps only the files it walks under `utilsFolder`: a record of a file
  outside `--roots` is never re-stamped, so removing a folder from `utilsFolder` leaves its
  files in the catalog until the next full CLI write prunes them.
- The catalog budget can produce a partial catalog (warned as `CatalogBudget`); the next lint
  finishes it.
- `--index off` costs a full parse of the corpus on every run and is much slower than a warm
  index (the same corpus costs ~2 GB RSS in the worst measured case); the index is the
  recommended default.
- `tsconfig` is only an explicit override: the rule discovers the nearest `tsconfig.json` per file,
  and a project without one keeps working with a degraded alias resolution (imports still match,
  types behind untouched aliases read as `any`).
- `knownDuplicates` and `compareAll` are for adopting the tool on a codebase that already has
  accepted duplication: the first suppresses the listed file-set pairs, the second compares every
  candidate with every canonical folder instead of only the folders to its left.
- The Markdown report path is relative to the working directory while every other output path
  is relative to the repo root — a historical quirk kept for compatibility.

## Layers

`utilsFolder` is ordered: each folder is built from the ones before it. A file inside a folder
is compared only with the folders to its left, so a util in `core/utils` is checked against
`src/utils`, and app code outside all folders is checked against every folder. The first
folder is the base and is not compared with anything. `compareAll: true` lifts the ordering.

## Pipeline

The package is a five-stage pipeline that mirrors `@md-code/component-uniqueness`:

```
playgrounds/typescript.js   parse functions + blocks into descriptors
normalize/                  signature · tree · control-flow · ast · candidate
matcher/                    one matcher per group → {score, evidence}
decision-maker.ts           weighted confidence → error / warn severity tier
filter/                     drop usages, drop no-structure, cluster missing utils
report/                     Markdown report, HTML overview
```

- **`playgrounds/typescript.js`** — parses each file with the TypeScript compiler API (no type
  checker; types come from explicit annotations). Skips React components, test callbacks, and
  anonymous functions. `parseParts` also extracts blocks of ≥3 statements for `parts`.
- **`normalize/`** — turns each descriptor into a candidate carrying a signature, a plain body
  tree, a side-effect fingerprint, a control-flow graph, and an AST summary.
- **`matcher/`** — `matchSignals(candidate, canon)` returns the four group scores.
- **`decision-maker.ts`** — `decide` combines the scores into a confidence and a tier; `bestOf`
  picks the strongest canonical match.
- **`filter/`** — drops composition (a function that calls the canonical util) and
  structure-less candidates, then clusters repeated app-side matches into "missing util"
  suggestions.

## In VS Code

The rule is enabled by spreading this package in the ESLint config; `dbaeumer.vscode-eslint`
picks it up with `eslint.workingDirectories: [{ "mode": "auto" }]`. In this monorepo the
config is `packages/eslint/products.js`; in a consumer project it is your own `eslint.config.js`.
CI is different from the editor: the per-package lint phase runs with `LINT_PRODUCTS=0`, so a
package process does not rebuild the catalogue; the repo-wide pass (`pnpm lint:products`) runs
the rule once over the whole workspace and writes the shared `reports/` artifacts.

## Scripts

Package scripts (`pnpm --filter @md-code/utils-uniqueness <script>` from the repo root; each
script runs in the package folder):

| Script                    | Runs                                                                                                                                                                                                                                            |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `build`                   | `clean` → `tsc -p tsconfig.json` → `prebuild:report` (bundles the `--overview` page)                                                                                                                                                             |
| `clean`                   | Removes `dist/`                                                                                                                                                                                                                                  |
| `prebuild:report`         | `node scripts/build-report-bundle.mjs`                                                                                                                                                                                                           |
| `typecheck`               | `tsc -p tsconfig.json --noEmit`                                                                                                                                                                                                                  |
| `test`                    | `vitest run`                                                                                                                                                                                                                                     |
| `lint`                    | `eslint .`                                                                                                                                                                                                                                       |
| `format` / `format:check` | Prettier `--write` / `--check` over the package's `ts/tsx/js/jsx/css/json`                                                                                                                                                                       |
| `gen:catalog`             | `node dist/main.js` — regenerate the catalog                                                                                                                                                                                                     |
| `report`                  | `node dist/main.js --report`                                                                                                                                                                                                                     |
| `overview`                | `node dist/main.js --overview`                                                                                                                                                                                                                   |
| `lint:products`           | `ESLINT_BIN="$PWD/node_modules/.bin/eslint"; cd ../.. && NODE_OPTIONS=--max-old-space-size=13312 LINT_OVERVIEW=0 "$ESLINT_BIN" --config packages/follow-architecture/eslint.products.config.mjs packages apps` — the whole workspace linted ONCE with uu/eu/cu/fa registered as ESLint rules |
| `lint:products:overview`  | The same run with `LINT_OVERVIEW=1`: identical console output, and each product also writes its page under `reports/`                                                                                                                            |

Repo-root commands:

| Command              | Runs                                                                                                                                                                                                           |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test:packages` | `turbo test --filter=./packages/*` — the test suite of every package                                                                                                                                           |
| `pnpm check:all`     | `turbo run build typecheck lint test format:check`                                                                                                                                                             |
| `pnpm lint`          | `turbo run lint` (every package's own ESLint, stylelint and tsc) and then `turbo run lint:products --filter=@md-code/follow-architecture` — the four products as ESLint rules over `packages` and `apps`          |
| `pnpm typecheck`     | `turbo run typecheck`                                                                                                                                                                                          |
| `pnpm format:check`  | Prettier `--check` over `packages/**/*.{ts,tsx,js,jsx,css,json}`                                                                                                                                               |
| `pnpm lint:overview` | The same two phases with `lint:products:overview` — identical console output, plus `reports/utils-overview.html`, `reports/entities-overview.html`, `reports/component-overview.html` and `reports/architecture-overview.html` |
| `pnpm index:warm`    | `node scripts/index-warm.mjs` — one warm run of the shared file index for the workspace                                                                                                                        |

## Report layout

`report/` is the reader layer: `usage.ts` (the `--help` text), `output.ts` (what the CLI
prints, and the only module that touches the console), `cli-report.ts` (the `--report`
Markdown) and `user-report/` — the React app the `--overview` flag writes:

```
report/user-report/
  data/            findings → the JSON payload the page renders
  html/shell.ts    the page shell with the bundle inlined
  src/main.tsx     the app entry
  src/routes.ts    the page's routes, declared once (tabs + deep links)
  src/screens.tsx  route → section from @md-code/sections/report
  src/vocabulary.tsx · src/ReportPage.tsx   labels and the page frame
  build/bundle.ts  getBundle(): the prebuilt asset, else an on-the-fly esbuild compile
```

## Version and license

`0.3.0` — [Apache License 2.0](./LICENSE).
