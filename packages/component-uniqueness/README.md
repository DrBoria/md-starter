# @md-code/component-uniqueness

ESLint rule and CLI that find components, raw HTML and copied JSX blocks that duplicate a component you already have in your design system.

```mermaid
flowchart LR
    A["Canonical<br/>components"] --> M
    B["App code<br/>components · elements · parts"] --> M
    M["Match<br/>name · structure · behavior · a11y · framework"] --> F["Filter<br/>usages · child elements"]
    F --> R["Report"]
```

Structure is compared as rendered HTML with the CSS your classes resolve to, so two differently written components with the same markup and styles match.

## Quick start

```sh
bun add -D @md-code/component-uniqueness
```

```js
// eslint.config.js
const plugin = require("@md-code/component-uniqueness");

module.exports = [
	{
		files: ["src/**/*.{ts,tsx}"],
		plugins: { "md-code": plugin },
		rules: {
			"md-code/duplicate-component": [
				"error",
				{
					componentsFolder: ["src/ui/atoms", "src/ui/formation", "src/ui/partials"],
					tsconfig: "src/ui/tsconfig.json",
					rawHtml: true,
					parts: true,
				},
			],
			// warn tier → severity 1 (yellow). ESLint fixes severity per RULE.
			"md-code/duplicate-component-warn": [
				"warn",
				{
					componentsFolder: ["src/ui/atoms", "src/ui/formation", "src/ui/partials"],
					tsconfig: "src/ui/tsconfig.json",
					rawHtml: true,
					parts: true,
				},
			],
		},
	},
];
```

Generate the catalog once before linting, and again when the canonical components change. It is read from `reports/component-catalog.json` and should be gitignored.

```sh
bunx component-uniqueness
```

From this repository, build the package once and drive the CLI on its `dist/` output:

```sh
pnpm --filter @md-code/component-uniqueness build
node packages/component-uniqueness/dist/main.js --roots packages/components/atoms:packages/components/molecules --report reports/component-duplicates-components.md
node packages/component-uniqueness/dist/main.js --roots packages/components/atoms:packages/components/molecules --overview reports/component-overview.html
```

`node packages/component-uniqueness/dist/main.js --help` prints the authoritative flag list. Run it from inside the repo: the repo root is auto-detected from the working directory (or pass `--repo-root`).

## Layers

`componentsFolder` is ordered: each folder is built from the ones before it. A file inside a folder is compared only with the folders to its left, so `formation` is checked against `atoms`, and `partials` against both. The first folder is the base and is not compared with anything. Files outside all of them are compared with every folder.

## What it reports

| messageId            | Fires when                                                                                                                              | Severity  |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| `duplicateComponent` | A component copies a canonical one                                                                                                      | error (2) |
| `rawHtml`            | A raw element (`button`, `input`, `a`, …) should be a canonical component. Needs `rawHtml: true`. Not applied inside `componentsFolder` | warn (1)  |
| `partOfComponent`    | A block inside a component copies a canonical one. Needs `parts: true`                                                                  | error (2) |

The report badges speak the same vocabulary: a copied component is **Error (red)**, a recommendation (similar / missing / raw HTML) is a **Warning (yellow)**.

A component that already renders the canonical one is a usage, not a duplicate, and is skipped.

## Options

| Option             | Default                                                                       | Notes                                                                                                                                                                                              |
| ------------------ | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `componentsFolder` | `[]`                                                                          | Canonical folders, lowest layer first                                                                                                                                                              |
| `tsconfig`         | —                                                                             | Used to resolve imports when a file has no `tsconfig` of its own                                                                                                                                   |
| `rawHtml`          | `false`                                                                       | Also check raw elements                                                                                                                                                                            |
| `parts`            | `false`                                                                       | Also check blocks inside components                                                                                                                                                                |
| `indexPath`        | `.turbo/md-code/file-index.jsonl`                                             | The shared file index the per-file parser facts are read from and written to, relative to `root` (or absolute). `off` disables it and parses every file on every run                               |
| `catalogPath`      | `reports/component-catalog.json`                                              | Where the catalog is read and written                                                                                                                                                              |
| `include`          | `[]`                                                                          | Lint only matching files. Files inside `componentsFolder` are always linted                                                                                                                        |
| `exclude`          | stories, tests, `*.d.ts`                                                      | Globs to skip                                                                                                                                                                                      |
| `ignoreDirs`       | `node_modules`, `dist`, `build`                                               | Added to the defaults                                                                                                                                                                              |
| `exts`             | `.tsx` `.ts` `.jsx` `.js`                                                     | File extensions                                                                                                                                                                                    |
| `weights`          | name 0.10, structure 0.4, styles 0.15, behavior 0.15, a11y 0.1, framework 0.1 | Signal weights                                                                                                                                                                                     |
| `thresholds`       | `{ error: 0.4, warn: 0.2 }`                                                   | Confidence cut-offs. Only `error` and `warn` exist; when they are equal every finding that passes is an `error`. An unknown/old key is a hard error listing the accepted keys and what each means. |

### Shared file index

`component-uniqueness` keeps the per-file parse result — the exact records the catalog holds — in the repo's shared file index (`.turbo/md-code/file-index.jsonl`, gitignored, one record per file) instead of only in a temp-dir cache. A file is reused when its mtime and size (then its content hash) are unchanged, the stat stored in the section is the one the section's facts were computed from (each value carries its own stamp, taken before the file was read, so another tool refreshing the record's shared header does not make these facts look fresh), the record's schema and tool fingerprint match, and the canonical name set the record resolved `usesCanonical` against is the same; a canonical component added, removed or renamed therefore rebuilds every record, which is the conservative rule the two-pass cache already applied. The index is a cache, never a source of truth: a missing file, a broken line, a foreign root, an incompatible schema, a held lock or a changed build all fall back to parsing, and the run's findings and catalog are the same either way. `indexPath` only changes where the facts come from — thresholds, weights and `parts` decide what they mean and are not part of the cache key.

## In VS Code

The catalogue the rule compares against is built from `componentsFolder` (the atoms,
molecules and sections folders); it is built once per ESLint server process from the shared
file index and kept in memory. The rule is purely mechanical: it compares the live file
against the catalogue of the roots and never reads `reports/component-registry.json`, so a
repo without a registry is a normal run, not a degraded one — the registry is only an input
of the CLI's report.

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
  only `error`-severity messages survive. `component-uniqueness` reports at `error`, so it is visible; the
  sibling `component-uniqueness-warn` rule is not.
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
bunx component-uniqueness [flags]
```

Options are read from the rule in `eslint.config.js`.

| Flag                      | Description                                                                                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `--roots a:b`             | Canonical folders, instead of `componentsFolder`                                                                                |
| `--out <file>`            | Catalog path (default `reports/component-catalog.json`)                                                                         |
| `--registry <file>`       | Component registry path (default `reports/component-registry.json`)                                                             |
| `--repo-root <dir>`       | Repo root (default: auto-detected from the working directory)                                                                   |
| `--check`                 | Exit 1 if the catalog is stale                                                                                                  |
| `--report [file]`         | Write a Markdown report of every finding (default `reports/component-duplicates-components.md`)                                 |
| `--overview [file]`       | Write the interactive HTML page (default `reports/component-overview.html`)                                                     |
| `--app-roots a:b`         | Folders to scan for the report (default: repo root)                                                                             |
| `--files a.tsx:b.tsx`     | Only these files are scanned                                                                                                    |
| `--ignore-dirs a:b`       | Extra directories to skip                                                                                                       |
| `--include a.tsx:b.tsx`   | Only scan matching app files                                                                                                    |
| `--thresholds error:warn` | Confidence cut-offs, e.g. `0.4:0.2`                                                                                             |
| `--raw-html`              | Also report raw HTML that should be a canonical component                                                                       |
| `--parts`                 | Also report blocks inside components that duplicate a canonical                                                                 |
| `--index <file>`          | Shared file index (default `.turbo/md-code/file-index.jsonl` under the repo root). `--index off` parses every file on every run |
| `--config file`           | Read rule options from a specific `eslint.config.js` or options file                                                            |
| `--min-cluster N`         | Min app components matching one canonical to flag it as a missing component (default 3)                                         |
| `--log file`              | Write a per-stage JSON log                                                                                                      |
| `--verbose`               | Also list what the filters dropped                                                                                              |

Rule options (`weights`, `thresholds`, `rawHtml`, `parts`, `indexPath`, `include`, `ignoreDirs`) are always read from the consumer's `eslint.config.js` (rule `md-code/component-uniqueness`) or `md-code-component-uniqueness.config.js`; `--config` points to a specific file. CLI flags override the config.

## Outputs

| Flag                | File          | Default                                      | What it is                                                                                  |
| ------------------- | ------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `--out [file]`      | JSON catalog  | `reports/component-catalog.json`             | The canonical-component catalog the ESLint rule reads. Gitignore it                         |
| `--registry [file]` | JSON registry | `reports/component-registry.json`            | The component registry. When the file is missing, the run says so and disables the registry |
| `--report [file]`   | Markdown      | `reports/component-duplicates-components.md` | Every finding, grouped, with its evidence                                                   |
| `--overview [file]` | HTML          | `reports/component-overview.html`            | One self-contained page                                                                     |
| `--log [file]`      | JSON          | —                                            | A per-stage log for auditing a decision                                                     |

The catalog and the overview are resolved against the repo root (auto-detected, or `--repo-root`); the `--report` path is resolved against the current folder.

## Scripts

Package scripts (`pnpm --filter @md-code/component-uniqueness <script>` from the repo root; each script runs in the package folder):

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

`report/` is the reader layer: `cli-report.ts` (the `--report` markdown), `explain.ts` / `evidence.ts` (the evidence behind a pair) and `user-report/` — the React app the `--overview` flag writes:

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
