# @md-code/entities-uniqueness

ESLint rule and CLI that find semantically close **entities** — classes, interfaces, type aliases, object literals, factory functions, and framework shapes (zod schemas, mobx stores, redux/zustand state, class-validator models) — across a set of files.

Unlike a "duplicate a canonical component" tool, this analyzes the **whole included set against itself**: every entity is compared with every other, so you surface near-duplicates and extraction opportunities wherever they live.

```mermaid
flowchart LR
    A["Included files<br/>classes · interfaces · types · zod · stores"] --> N["Normalize<br/>canonical types + framework shapes"]
    N --> M["Match<br/>properties · methods · signature · name · inheritance"]
    M --> D["Decide<br/>weighted confidence + tier"]
    D --> F["Filter<br/>usages · inheritance · framework residual"]
    F --> C["Cluster + Suggest<br/>shared base / shared type / subset"]
    C --> R["Report + Catalog"]
```

## Quick start

```sh
bun add -D @md-code/entities-uniqueness
```

Generate the catalog once, then let the ESLint rule read it. The catalog is read from `reports/entities-catalog.json` and should be gitignored.

```sh
bunx md-code-entities-uniqueness --roots src/models:src/schemas
```

From this repository, build the package once and drive the CLI on its `dist/` output:

```sh
pnpm --filter @md-code/entities-uniqueness build
node packages/entities-uniqueness/dist/main.js --roots packages/cli/src --report reports/entities-similarity.md
node packages/entities-uniqueness/dist/main.js --roots packages/cli/src --overview reports/entities-overview.html
```

`node packages/entities-uniqueness/dist/main.js --help` prints the authoritative flag list. Run it from inside the repo: the repo root is auto-detected from the working directory (or pass `--repo-root`).

```js
// eslint.config.js
const plugin = require("@md-code/entities-uniqueness");

module.exports = [
	{
		files: ["src/**/*.{ts,tsx}"],
		plugins: { "md-code": plugin },
		rules: {
			// error tier → severity 2 (red).
			"md-code/entities-uniqueness": [
				"error",
				{
					exportPath: "reports/entities-catalog.json",
					thresholds: { error: 0.85, extract: 0.5, warn: 0.35 },
				},
			],
			// warn tier → severity 1 (yellow). ESLint fixes severity per RULE.
			"md-code/entities-uniqueness-warn": [
				"warn",
				{
					exportPath: "reports/entities-catalog.json",
					thresholds: { error: 0.85, extract: 0.5, warn: 0.35 },
				},
			],
		},
	},
];
```

## How confidence is scored

Each pair of entities is scored on five signals, each in `0..1`:

| Signal        | Weight | What it measures                                                    |
| ------------- | ------ | ------------------------------------------------------------------- |
| `properties`  | 0.25   | Jaccard + overlap of property names, blended with type agreement    |
| `methods`     | 0.30   | Jaccard + overlap of method names                                   |
| `signature`   | 0.20   | Of shared methods, how many agree on canonical params + return type |
| `name`        | 0.15   | Levenshtein + token overlap of the entity names                     |
| `inheritance` | 0.10   | Jaccard of `extends`/`implements` heritage                          |

**Two-pool model.** A signal that carries no information for a pair (e.g. two
entities with no methods) is _not_ a neutral 1.0 — it reports
`hasEvidence: false` and scores 0. The `name` signal is always on (names always
exist); the other four participate only when they have evidence. The identity
budget (the `duplicate` threshold, 0.85 by default) is re-normalized over the
evidencing signals only, so a pair with no methods is judged on properties +
name alone instead of getting a free 0.30 from an empty methods set.

**Properties signal details.** The raw name overlap
(`0.6·jaccard + 0.4·overlap`) is blended with _type agreement_ on the shared
names: when shared keys disagree on canonical type (`Record<K, string>` vs
`Record<K, number>`), at most half of the name-overlap score is kept. A
_small-shape discount_ then pulls scores just under 1.00 when the union of
property names is tiny — two unrelated `{id, name}` seed records sharing two
generic fields is not a 1.00 match. The evidence object exposes
`jaccard`, `overlap`, `typeAgreement`, `aCount`, `bCount`, `union`.

**Shape extraction.** The normalizer surfaces the _real_ shape of an entity:

- constructor parameter properties (`constructor(readonly from: string)`) are
  promoted to properties;
- numeric (`{1: ...}`) and computed keys are not semantic properties and are
  skipped;
- an object whose members are factory functions (`queryOptions: () => ({...})`)
  is scored on the **returned object's** members, not on a single `queryOptions`
  property — otherwise any two such objects would match at 1.00 on that one
  shared name.

Severity tiers:

| Tier      | Range         | Severity         | Meaning                                           |
| --------- | ------------- | ---------------- | ------------------------------------------------- |
| `error`   | `≥ 0.85`      | error (2, red)   | Near-duplicate — strong candidate to delete/merge |
| `extract` | `0.50 – 0.85` | error (2, red)   | Strong extraction candidate                       |
| `warn`    | `0.35 – 0.50` | warn (1, yellow) | Weak similarity, informational                    |

Thresholds and weights are both configurable (see Options). Threshold keys are
`error`, `extract` and `warn`; an unknown/old key is a hard error listing the
accepted keys and what each means.

## What it reports

The ESLint rule fires on each entity that participates in a matched pair:

| messageId             | Fires when                                                                              | Severity                             |
| --------------------- | --------------------------------------------------------------------------------------- | ------------------------------------ |
| `duplicateEntity`     | The entity is a near-duplicate (tier `error`)                                           | error (2)                            |
| `nearDuplicateEntity` | The entity is an extraction candidate (tier `extract`) or weak similarity (tier `warn`) | extract → error (2); warn → warn (1) |

The report and catalog carry the full picture: every pair with **all five signal scores**, the clusters, and refactor suggestions.

## Refactor suggestions

Derived from clusters (strong candidates only — `error` + `extract`), not from individual pairs:

- **shared-base** — 3+ entities share 2+ methods → extract a shared base class/interface.
- **shared-type** — 2+ entities overlap only on properties (no shared methods) → extract a shared type for the common fields.
- **subset-extraction** — one entity's fields are a strict subset of another's → extract the subset into its own type.

## Options

Read from the rule in `eslint.config.js` (rule `md-code/entities-uniqueness`) or a standalone `md-code-entities-uniqueness.config.js`; CLI flags override.

| Option              | Default                             | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `roots`             | `[]`                                | Directories to scan; required unless passed via `--roots`                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `weights`           | see table above                     | Per-signal weights                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `thresholds`        | error 0.85, extract 0.50, warn 0.35 | Confidence cut-offs; only the keys `error`, `extract`, `warn` exist                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `ignoredProperties` | `[]`                                | `string[]` of property/method names to ignore when scoring (e.g. `id`, `name`). Config-supplied only — the framework never invents a list. `ignoredMembers` is accepted as an alias. **The report shows exactly what was compared:** an ignored member produces no correspondence row, no ribbon/link and no red mark in ANY tab (properties, methods, signature, values, inheritance) — its code row stays plain ("no ribbon = nothing compared here"). The report models read the same effective member set the decision used. |
| `include`           | `[]`                                | Only scan matching files                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `exclude`           | tests, stories, `*.d.ts`            | Globs to skip                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `ignoreDirs`        | `node_modules`, `dist`, `build`     | Extra directories to skip                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `exts`              | `.ts` `.tsx` `.js` `.jsx`           | File extensions                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `requireExported`   | `false`                             | Only consider exported entities                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `exportPath`        | `reports/entities-catalog.json`     | Where the catalog is exported to and read from                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `indexPath`         | `.turbo/md-code/file-index.jsonl`   | The shared file index the per-file parser facts are read from and written to, relative to `root` (or absolute). `off` disables it and parses every file on every run                                                                                                                                                                                                                                                                                                                                                             |

### Shared file index

Unchanged files are not re-parsed: their entity facts are read from the shared
index every `md-code` tool keeps under `.turbo/md-code/file-index.jsonl` (one
section per tool), and only what changed is parsed and rewritten. The index is a
cache, never a source of truth — a missing file, a broken line, an index written
by another checkout or a lock held elsewhere silently falls back to parsing, and
the tool's results never depend on it. A record is stale when the file's mtime
or content hash moved, when the stat stored in the section no longer matches the
file (each value carries its own stamp, taken before the file was read; the
record's shared header is not the test), when the section schema or the tool
fingerprint changed
(package version, `tsconfig` resolution, `requireExported`, this package's own
code), or — for the canonical side — when the cross-file input of a record
changed. `indexPath` does not change what is found; `thresholds`, `weights`,
`include`/`exclude` and `roots` do, and they are not part of the cache key.

## In VS Code

The catalogue the rule compares against is every entity in `roots` (the whole repo by
default); it is built once per ESLint server process from the shared file index and kept in
memory.

### Enabling it — nothing to configure

The rule is already part of every package eslint config (it is spread from
`packages/eslint/products.js`), so `dbaeumer.vscode-eslint` runs it as soon as the server
picks the package config up. `eslint.workingDirectories: [{ "mode": "auto" }]` in
`.vscode/settings.json` is what makes the server find that config.

### What the editor shows

- Diagnostics are computed from the **buffer**, not from the disk: the server lints the
  text the editor holds (`lintText` with the document text), so an edit shows its finding
  before the file is saved, and reverting the edit removes it again without saving.
- `"eslint.quiet": true` (the current user setting) **hides warnings and information** —
  only `error`-severity messages survive. `entities-uniqueness` reports at `error`, so it is visible; the
  sibling `entities-uniqueness-warn` rule is not.
- The first validation in a **fresh server process costs 6-11 s** (measured with the real
  3.0.34 server on this repo, warm index). What is paid once per process is opening the
  582 MB shared file index (~2.3 s) and building the catalogue; after that a validation
  costs 85-260 ms. The server keeps the catalogue in memory, so it is not rebuilt per
  keystroke. To drop it, run _ESLint: Restart ESLint Server_ from the command palette.
- CI is different from the editor: the per-package lint phase runs with
  `LINT_PRODUCTS=0`, so a package process does not rebuild the catalogue; the repo-wide
  pass (`pnpm lint:products`) runs the rule once over the whole workspace and writes the
  shared `reports/` artifacts.

## CLI

```sh
bunx md-code-entities-uniqueness [flags]
```

| Flag                              | Description                                                                                                                     |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `--roots a:b`                     | **Required.** Colon-separated list of directories to scan                                                                       |
| `--repo-root <dir>`               | Repo root (default: auto-detected from the working directory)                                                                   |
| `--out <file>`                    | Catalog path (default `reports/entities-catalog.json`)                                                                          |
| `--report [file.md]`              | Write a Markdown report (default `reports/entities-similarity.md`)                                                              |
| `--overview [file.html]`          | Write the interactive HTML page (default `reports/entities-overview.html`)                                                      |
| `--check`                         | Exit 1 if any high-confidence duplicate pair is found                                                                           |
| `--files a.ts:b.ts`               | Only these files are scanned — a partial scan, so no catalog is written                                                         |
| `--include a.ts:b.ts`             | Only scan matching files                                                                                                        |
| `--thresholds error:extract:warn` | Confidence cut-offs, e.g. `0.85:0.55:0.35`                                                                                      |
| `--require-exported`              | Only consider exported entities                                                                                                 |
| `--index <file>`                  | Shared file index (default `.turbo/md-code/file-index.jsonl` under the repo root). `--index off` parses every file on every run |
| `--config file`                   | Read rule options from a specific `eslint.config.js` or options file                                                            |
| `--log file`                      | Write a per-stage JSONL log (see below)                                                                                         |
| `--verbose`                       | Also list what the filters dropped and the full entity catalog                                                                  |

## Outputs

| Flag                | File         | Default                          | What it is                                                               |
| ------------------- | ------------ | -------------------------------- | ------------------------------------------------------------------------ |
| `--out [file]`      | JSON catalog | `reports/entities-catalog.json`  | The catalog the ESLint rule reads. Gitignore it                          |
| `--report [file]`   | Markdown     | `reports/entities-similarity.md` | Every pair with all five signal scores, the clusters and the suggestions |
| `--overview [file]` | HTML         | `reports/entities-overview.html` | One self-contained page                                                  |
| `--log [file]`      | JSONL        | —                                | One line per stage (see below)                                           |

The catalog, report and overview paths are resolved against the repo root (auto-detected, or `--repo-root`).

## Scripts

Package scripts (`pnpm --filter @md-code/entities-uniqueness <script>` from the repo root; each script runs in the package folder):

| Script                   | Runs                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `build`                  | `clean` → `tsc -p tsconfig.json` → `prebuild:report` (bundles the `--overview` page)                                                                                                                                                                                                                                                                                                                        |
| `clean`                  | Removes `dist/`                                                                                                                                                                                                                                                                                                                                                                                             |
| `prebuild:report`        | `node scripts/build-report-bundle.mjs`                                                                                                                                                                                                                                                                                                                                                                      |
| `typecheck`              | `tsc -p tsconfig.json --noEmit`                                                                                                                                                                                                                                                                                                                                                                             |
| `test`                   | `vitest run`                                                                                                                                                                                                                                                                                                                                                                                                |
| `lint`                   | `eslint .`                                                                                                                                                                                                                                                                                                                                                                                                  |
| `format`                 | Prettier `--write` over the package's `ts/tsx/js/jsx/css/json`                                                                                                                                                                                                                                                                                                                                              |
| `format:check`           | The same globs with `--check`                                                                                                                                                                                                                                                                                                                                                                               |
| `lint:products`          | `ESLINT_BIN="$PWD/node_modules/.bin/eslint"; cd ../.. && NODE_OPTIONS=--max-old-space-size=13312 LINT_OVERVIEW=0 "$ESLINT_BIN" --config packages/follow-architecture/eslint.products.config.mjs packages apps` — the whole workspace linted ONCE with uu/eu/cu/fa registered as ESLint rules, findings in the console. Turbo task `lint:products`; the root `pnpm lint` runs it after the per-package lints |
| `lint:products:overview` | the same run with `LINT_OVERVIEW=1`: the console output is identical, and each product also writes its page under `reports/`. Turbo task `lint:products:overview`; the root `pnpm lint:overview` runs it                                                                                                                                                                                                    |
| `gen:catalog`            | `node dist/main.js` — regenerate the catalog                                                                                                                                                                                                                                                                                                                                                                |
| `overview`               | `node dist/main.js --overview`                                                                                                                                                                                                                                                                                                                                                                              |

Repo-root commands:

| Command              | Runs                                                                                                                                                                                                                                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm test:packages` | `turbo test --filter=./packages/*` — the test suite of every package                                                                                                                                                                                                           |
| `pnpm check:all`     | `turbo run build typecheck lint test format:check`                                                                                                                                                                                                                             |
| `pnpm lint`          | `turbo run lint` (every package's own ESLint, stylelint and tsc) and then `turbo run lint:products --filter=@md-code/follow-architecture` — the four products as ESLint rules over `packages` and `apps`. Findings go to the console; a finding in either phase exits non-zero |
| `pnpm typecheck`     | `turbo run typecheck`                                                                                                                                                                                                                                                          |
| `pnpm format:check`  | Prettier `--check` over `packages/**/*.{ts,tsx,js,jsx,css,json}`                                                                                                                                                                                                               |
| `pnpm lint:overview` | the same two phases with `lint:products:overview` — identical console output, plus `reports/utils-overview.html`, `reports/entities-overview.html`, `reports/component-overview.html` and `reports/architecture-overview.html`                                                 |

## Report layout

`report/` is the reader layer: `cli-report.ts` (the `--report` markdown), `output.ts` (what the CLI prints) and `user-report/` — the React app the `--overview` flag writes:

```
report/user-report/
  data/            findings → the JSON payload the page renders
  html/shell.ts    the page shell with the bundle inlined
  src/main.tsx     the app entry
  src/screens/     one screen per view
  src/components/  panels and cards
  src/domain/      the page's own model, built from `data/`
  build/bundle.ts  getBundle(): the prebuilt asset, else an on-the-fly esbuild compile
```

The bundle is written to `dist/report/user-report/build/bundle.prebuilt.js` by `scripts/build-report-bundle.mjs` (see below).

### Stage log

`--log file.jsonl` writes one JSON line per stage, which makes it possible to
audit _why_ a pair got its confidence:

| Stage                                    | Contents                                                                     |
| ---------------------------------------- | ---------------------------------------------------------------------------- |
| `pipeline:start`                         | roots, weights, thresholds, requireExported, ignoredMembers                  |
| `collector:after`                        | files scanned, entities per file                                             |
| `normalizer:before` / `normalizer:after` | entity list before/after framework normalization                             |
| `matcher:before` / `matcher:after`       | per pair: every signal's `score`, `hasEvidence`, and `evidence`              |
| `decision:after`                         | per pair: confidence, tier, contributions, evidencing signals                |
| `filter:before` / `filter:after`         | pairs entering/leaving the filters (usages, inheritance, framework residual) |
| `pipeline:done`                          | totals: entities, duplicate/extract/similar pairs, clusters                  |

In the Markdown report, signals with no evidence render as `–` (not `0.00`),
so you can see at a glance which signals actually participated in a decision.

## Tests

```sh
pnpm --filter @md-code/entities-uniqueness test   # vitest run
pnpm test:packages                                # every package's suite
```

`tests/pipeline.test.ts` exercises extraction, tiers, clustering, suggestions, filters, thresholds and `ignoredMembers` through `main.run`; `tests/cli.test.ts` drives `main.js` end-to-end (help, error handling, full report + catalog, threshold override, stage log).

### Prebuilt overview bundle

The `--overview` page inlines a React app. It is compiled at **package build
time**: `scripts/build-report-bundle.mjs` runs the same esbuild config and writes
`dist/report/user-report/build/bundle.prebuilt.js`, shipped inside `dist/`. The
published CLI therefore never needs `esbuild`, React, `styled-components` or
`@md-code/sections` at runtime — they are `devDependencies`.

Running from source without a build still works: when the asset is missing,
`getBundle` compiles `src/` on the fly and caches it in `os.tmpdir()` (dev
fallback). `pnpm build` = `tsc` followed by `prebuild:report`. Build the workspace
with `turbo build` / `pnpm -r run build` so `@md-code/sections` is compiled
before this package bundles its view.

## License

[Apache License 2.0](./LICENSE)
