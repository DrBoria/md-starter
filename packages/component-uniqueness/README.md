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
      "md-code/duplicate-component": ["error", {
        componentsFolder: ["src/ui/atoms", "src/ui/formation", "src/ui/partials"],
        tsconfig: "src/ui/tsconfig.json",
        rawHtml: true,
        parts: true,
      }],
      // warn tier → severity 1 (yellow). ESLint fixes severity per RULE.
      "md-code/duplicate-component-warn": ["warn", {
        componentsFolder: ["src/ui/atoms", "src/ui/formation", "src/ui/partials"],
        tsconfig: "src/ui/tsconfig.json",
        rawHtml: true,
        parts: true,
      }],
    },
  },
];
```

Generate the catalog once before linting, and again when the canonical components change. It is read from `reports/component-catalog.json` and should be gitignored.

```sh
bunx component-uniqueness
```

## Layers

`componentsFolder` is ordered: each folder is built from the ones before it. A file inside a folder is compared only with the folders to its left, so `formation` is checked against `atoms`, and `partials` against both. The first folder is the base and is not compared with anything. Files outside all of them are compared with every folder.

## What it reports

| messageId | Fires when | Severity |
| --- | --- | --- |
| `duplicateComponent` | A component copies a canonical one | error (2) |
| `rawHtml` | A raw element (`button`, `input`, `a`, …) should be a canonical component. Needs `rawHtml: true`. Not applied inside `componentsFolder` | warn (1) |
| `partOfComponent` | A block inside a component copies a canonical one. Needs `parts: true` | error (2) |

The report badges speak the same vocabulary: a copied component is **Error (red)**, a recommendation (similar / missing / raw HTML) is a **Warning (yellow)**.

A component that already renders the canonical one is a usage, not a duplicate, and is skipped.

## Options

| Option | Default | Notes |
| --- | --- | --- |
| `componentsFolder` | `[]` | Canonical folders, lowest layer first |
| `tsconfig` | — | Used to resolve imports when a file has no `tsconfig` of its own |
| `rawHtml` | `false` | Also check raw elements |
| `parts` | `false` | Also check blocks inside components |
| `catalogPath` | `reports/component-catalog.json` | Where the catalog is read and written |
| `include` | `[]` | Lint only matching files. Files inside `componentsFolder` are always linted |
| `exclude` | stories, tests, `*.d.ts` | Globs to skip |
| `ignoreDirs` | `node_modules`, `dist`, `build` | Added to the defaults |
| `exts` | `.tsx` `.ts` `.jsx` `.js` | File extensions |
| `weights` | name 0.10, structure 0.4, styles 0.15, behavior 0.15, a11y 0.1, framework 0.1 | Signal weights |
| `thresholds` | `{ error: 0.4, warn: 0.2 }` | Confidence cut-offs. Only `error` and `warn` exist; when they are equal every finding that passes is an `error`. An unknown/old key is a hard error listing the accepted keys and what each means. |

## CLI

```sh
bunx component-uniqueness [flags]
```

Options are read from the rule in `eslint.config.js`.

| Flag | Description |
| --- | --- |
| `--report [file]` | Write a Markdown report of every finding |
| `--check` | Exit 1 if the catalog is stale |
| `--roots a:b` | Canonical folders, instead of `componentsFolder` |
| `--app-roots a:b` | Folders to scan for the report (default: repo root) |
| `--repo-root <dir>` | Repo root (default: auto-detected) |
| `--out <file>` | Catalog path |
| `--include a.tsx:b.tsx` | Only scan matching app files |
| `--ignore-dirs a:b` | Extra directories to skip |
| `--thresholds error:warn` | Confidence cut-offs, e.g. `0.4:0.2` |
| `--raw-html` | Also report raw HTML that should be a canonical component |
| `--parts` | Also report blocks inside components that duplicate a canonical |
| `--config file` | Read rule options from a specific `eslint.config.js` or options file |
| `--min-cluster N` | Min app components matching one canonical to flag it as a missing component (default 3) |
| `--log file` | Write a per-stage JSON log |
| `--verbose` | Also list what the filters dropped |

Rule options (`weights`, `thresholds`, `rawHtml`, `parts`, `include`, `ignoreDirs`) are always read from the consumer's `eslint.config.js` (rule `md-code/component-uniqueness`) or `md-code-component-uniqueness.config.js`; `--config` points to a specific file. CLI flags override the config.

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
