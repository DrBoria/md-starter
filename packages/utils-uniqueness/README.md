# @md-code/utils-uniqueness

ESLint rule and CLI that find utility functions that duplicate a canonical util you already have in your shared utils folder.

```mermaid
flowchart LR
    A["Canonical<br/>utils"] --> M
    B["App code<br/>functions · blocks"] --> M
    M["Match<br/>signature · structure · AST · control flow"] --> F["Filter<br/>usages · no-structure"]
    F --> R["Report"]
```

A candidate is compared against every canonical util on four groups of criteria, only after the function has been fully normalized and inlined:

| Group            | What is compared                                                                                   |
| ---------------- | -------------------------------------------------------------------------------------------------- |
| **Signature**    | Canonical signature, a shape-hash of the parameter types, and the role of each parameter           |
| **Structure**    | The inlined/unrolled body plus a side-effect fingerprint                                           |
| **AST**          | Subtree multiset hashing + Jaccard similarity, and a structural sequence compared with Levenshtein |
| **Control flow** | The control-flow graph and a def-use summary                                                       |

Each group produces a score in `0..1`; the four are combined into a single confidence with configurable weights, then cut into two ESLint **severity** tiers: `error` (red) and `warn` (yellow). The old `duplicate` / `similar` wording is gone — a _kind_ of finding still has a name, but a _tier_ is a severity.

## Quick start

```sh
bun add -D @md-code/utils-uniqueness
```

```js
// eslint.config.js
const plugin = require("@md-code/utils-uniqueness");

module.exports = [
	{
		files: ["src/**/*.{ts,tsx}"],
		plugins: { "md-code": plugin },
		rules: {
			// error tier → severity 2 (red).
			"md-code/utils-uniqueness": [
				"error",
				{
					utilsFolder: ["src/utils", "core/utils"],
					parts: true,
				},
			],
			// warn tier → severity 1 (yellow). ESLint fixes severity per RULE, so the
			// warn tier is a second rule; enable it to see the yellow findings.
			"md-code/utils-uniqueness-warn": [
				"warn",
				{
					utilsFolder: ["src/utils", "core/utils"],
					parts: true,
				},
			],
		},
	},
];
```

Generate the catalog once before linting, and again when the canonical utils change. It is read from `reports/utils-catalog.json` and should be gitignored.

```sh
bunx md-code-utils-uniqueness
```

From this repository, build the package once and drive the CLI on its `dist/` output:

```sh
pnpm --filter @md-code/utils-uniqueness build
node packages/utils-uniqueness/dist/main.js --roots packages/utils --report reports/utils-duplicates.md
node packages/utils-uniqueness/dist/main.js --roots packages/utils --overview reports/utils-overview.html
```

`node packages/utils-uniqueness/dist/main.js --help` prints the authoritative flag list. Run it from inside the repo: the repo root is auto-detected from the working directory (or pass `--repo-root`).

## Layers

`utilsFolder` is ordered: each folder is built from the ones before it. A file inside a folder is compared only with the folders to its left, so a util in `core/utils` is checked against `src/utils`, and app code outside all folders is checked against every folder. The first folder is the base and is not compared with anything.

## What it reports

| messageId       | Fires when                                                                 | Severity  |
| --------------- | -------------------------------------------------------------------------- | --------- |
| `duplicateUtil` | An exported util duplicates a canonical one                                | error (2) |
| `similarUtil`   | An exported util resembles a canonical one                                 | warn (1)  |
| `partOfUtil`    | A block inside a function duplicates a canonical util. Needs `parts: true` | error (2) |

The **kind** of a finding (duplicate, partial, missing util, cross-file copy, trash one-liner) keeps its own name; its **severity** is `error` for a copy (duplicate, partial, cross-file) and `warn` for a recommendation (similar, missing util, trash one-liner).

A function that already calls the canonical util is a usage, not a duplicate, and is skipped.

## Options

| Option        | Default                                                  | Notes                                                                                                                                                                                                                               |
| ------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `utilsFolder` | `[]`                                                     | Canonical folders, lowest layer first                                                                                                                                                                                               |
| `parts`       | `false`                                                  | Also check blocks inside functions                                                                                                                                                                                                  |
| `catalogPath` | `reports/utils-catalog.json`                             | Where the catalog is read and written                                                                                                                                                                                               |
| `include`     | `[]`                                                     | Lint only matching files. Files inside `utilsFolder` are always linted                                                                                                                                                              |
| `exclude`     | stories, tests, `*.d.ts`, `__tests__`                    | Globs to skip                                                                                                                                                                                                                       |
| `ignoreDirs`  | `node_modules`, `dist`, `build`                          | Added to the defaults                                                                                                                                                                                                               |
| `exts`        | `.ts` `.tsx` `.js` `.jsx`                                | File extensions                                                                                                                                                                                                                     |
| `weights`     | signature 0.2, structure 0.3, ast 0.35, controlFlow 0.25 | Signal weights                                                                                                                                                                                                                      |
| `thresholds`  | `{ error: 0.75, warn: 0.65 }`                            | Confidence cut-offs. Only the keys `error` and `warn` exist; when they are **equal** every finding that passes is an `error` (never all-warn). An unknown/old key is a hard error that lists the accepted keys and what each means. |
| `indexPath`   | `.turbo/md-code/file-index.jsonl`                        | The shared file index the per-file parser facts are read from and written to, relative to `root` (or absolute). `off` disables it and parses every file on every run                                                                |

### Shared file index

Parsing a file into facts (signature, tree, control flow) is the slow half of a run, and
nothing about it depends on the thresholds — so the facts are cached in one index shared by
the products and by the rule, and a warm run re-parses only the files whose mtime, size or
content hash changed — and only while the facts carry the stat they were computed from:
the value is stamped with the file's stat taken before it was read, so another tool
refreshing the record's shared header does not make these facts look fresh (a value
written before that stamp existed is re-parsed once). The index is a cache, never a source of truth: with `indexPath: "off"`,
a missing file, a corrupted index, an index written by another checkout or another build of
this package, or a lock held by a parallel run, the tool parses the files itself and the
findings are the same. `indexPath` does not change what is found — `thresholds`, `weights`
and `parts` do, and they are not part of the cache key.

## In VS Code

The catalogue the rule compares against is `packages/utils`: it is built once per ESLint
server process from the shared file index and kept in memory.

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
  only `error`-severity messages survive. `utils-uniqueness` reports at `error`, so it is visible; the
  sibling `utils-uniqueness-warn` rule is not.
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
bunx md-code-utils-uniqueness [flags]
```

Options are read from the rule in `eslint.config.js`.

| Flag                      | Description                                                                                                                                  |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `--roots a:b`             | Canonical folders, instead of `utilsFolder`                                                                                                  |
| `--out <file>`            | Catalog path (default `reports/utils-catalog.json`)                                                                                          |
| `--registry <file>`       | Registry path (default `reports/utils-registry.json`)                                                                                        |
| `--repo-root <dir>`       | Repo root (default: auto-detected from the working directory)                                                                                |
| `--check`                 | Exit 1 if the catalog is stale                                                                                                               |
| `--report [file]`         | Write a Markdown report of every finding (default `reports/utils-duplicates.md`)                                                             |
| `--overview [file]`       | Write the interactive HTML page (diffs + decisions; default `reports/utils-overview.html`). Opt-in: a plain `eslint src` run never writes it |
| `--app-roots a:b`         | Folders to scan for the report (default: repo root)                                                                                          |
| `--files a.ts:b.ts`       | Only these app files are scanned; the canonical roots stay folder-based                                                                      |
| `--ignore-dirs a:b`       | Extra directories to skip                                                                                                                    |
| `--index <file>`          | Shared file index (default `.turbo/md-code/file-index.jsonl` under the repo root). `--index off` parses every file on every run              |
| `--include a.ts:b.ts`     | Only scan matching app files                                                                                                                 |
| `--thresholds error:warn` | Confidence cut-offs, e.g. `0.75:0.65`                                                                                                        |
| `--parts`                 | Also report blocks inside functions that duplicate a canonical util                                                                          |
| `--propose-utils`         | Also cluster the app-side matches into extraction proposals, with valueless one-liners moved to the Trash section                            |
| `--config file`           | Read rule options from a specific `eslint.config.js` or options file                                                                         |
| `--min-cluster N`         | Min app utils matching one canonical to flag it as a missing util (default 3)                                                                |
| `--log file`              | Write a per-stage JSON log                                                                                                                   |
| `--verbose`               | Also list what the filters dropped                                                                                                           |
| `--quiet`                 | Suppress the informational output                                                                                                            |

Rule options (`weights`, `thresholds`, `parts`, `include`, `ignoreDirs`, `utilsFolder`) are always read from the consumer's `eslint.config.js` (rule `md-code/utils-uniqueness`) or `md-code-utils-uniqueness.config.js`; `--config` points to a specific file. CLI flags override the config.

## Outputs

| Flag                | File          | Default                       | What it is                                                     |
| ------------------- | ------------- | ----------------------------- | -------------------------------------------------------------- |
| `--out [file]`      | JSON catalog  | `reports/utils-catalog.json`  | The canonical-util catalog the ESLint rule reads. Gitignore it |
| `--registry [file]` | JSON registry | `reports/utils-registry.json` | The util registry kept across runs                             |
| `--report [file]`   | Markdown      | `reports/utils-duplicates.md` | Every finding, grouped, with its evidence                      |
| `--overview [file]` | HTML          | `reports/utils-overview.html` | One self-contained page: diffs and decisions                   |
| `--log [file]`      | JSON          | —                             | A per-stage log for auditing a decision                        |

The catalog, report and overview paths are resolved against the repo root (auto-detected, or `--repo-root`), not against the current folder.

## Scripts

Package scripts (`pnpm --filter @md-code/utils-uniqueness <script>` from the repo root; each script runs in the package folder):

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
| `report`                 | `node dist/main.js --report`                                                                                                                                                                                                                                                                                                                                                                                |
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

`report/` is the reader layer: `usage.ts` (the `--help` text), `output.ts` (what the CLI prints), `cli-report.ts` (the `--report` markdown) and `user-report/` — the React app the `--overview` flag writes:

```
report/user-report/
  data/            findings → the JSON payload the page renders
  html/shell.ts    the page shell with the bundle inlined
  src/main.tsx     the app entry
  src/screens/     one screen per view
  src/components/  the shell and the pair (diff) view
  build/bundle.ts  getBundle(): the prebuilt asset, else an on-the-fly esbuild compile
```

The bundle is written to `dist/report/user-report/build/bundle.prebuilt.js` by `scripts/build-report-bundle.mjs` (see below).

## Pipeline

The package is a five-stage pipeline that mirrors `@md-code/component-uniqueness`:

```
playgrounds/typescript.js   parse functions + blocks into descriptors
normalize/                  signature · tree · control-flow · ast · candidate
matcher/                    one matcher per group → {score, evidence}
decision-maker.js           weighted confidence → error / warn severity tier
filter/                     drop usages, drop no-structure, cluster missing utils
report.js                   Markdown report
```

- **`playgrounds/typescript.js`** — parses each file with the TypeScript compiler API (no type checker; types come from explicit annotations). Skips React components, test callbacks, and anonymous functions. `parseParts` also extracts blocks of ≥3 statements for the `parts` check.
- **`normalize/`** — turns each descriptor into a candidate carrying a signature, a plain body tree, a side-effect fingerprint, a control-flow graph, and an AST summary.
- **`matcher/`** — `matchSignals(candidate, canon)` returns the four group scores.
- **`decision-maker.js`** — `decide` combines the scores into a confidence and a tier; `bestOf` picks the strongest canonical match.
- **`filter/`** — drops composition (a function that calls the canonical util) and structure-less candidates, then clusters repeated app-side matches into "missing util" suggestions.

### Prebuilt overview bundle

The `--overview` page inlines a React app. It is compiled at **package build
time**: `scripts/build-report-bundle.mjs` runs the same esbuild config and writes
`dist/report/user-report/build/bundle.prebuilt.js`, shipped inside `dist/`. The
published CLI therefore never needs `esbuild`, React or `styled-components` at
runtime — they are `devDependencies`. (`@md-code/sections` is the exception here:
the bundle source imports its folder board, so it is a regular `dependency`.)

Running from source without a build still works: when the asset is missing,
`getBundle` compiles `src/` on the fly and caches it in `os.tmpdir()` (dev
fallback). `pnpm build` = `tsc` followed by `prebuild:report`. Build the workspace
with `turbo build` / `pnpm -r run build` so `@md-code/sections` is compiled
before this package bundles its view.

## License

[Apache License 2.0](./LICENSE)
