# Ultimate Monorepo Generator (`md-starter`)

A Next.js + Keystone monorepo **template** and the home of the `@md/*` and `@md-code/*`
package family: a typed design system, a set of static-analysis tools that keep a large
codebase honest, and the shared configs they run on.

The template part (`apps/`, `packages/cli`, `packages/infrastructure`) clones production
apps and sculpts them to the chosen feature set. The package part is published to npm and
also lives in its own GitHub repository — md-starter is where those packages are developed.

## Preview

The analysis tools ship an interactive HTML overview. These are real captures from this
repository (see [`docs/screenshots/README.md`](docs/screenshots/README.md)):

| Follow Architecture — overview                                    | Follow Architecture — graph view                                 |
| ----------------------------------------------------------------- | ---------------------------------------------------------------- |
| ![Follow Architecture overview](docs/screenshots/fa-overview.png) | ![Follow Architecture graph view](docs/screenshots/fa-graph.png) |
| Every architecture node with its rules and findings               | Relations of one entity (`#/graph?entity=theme`)                 |

| Utils uniqueness                                               | Component uniqueness                                               | Entities uniqueness                                               |
| -------------------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------- |
| ![Utils uniqueness overview](docs/screenshots/uu-overview.png) | ![Component uniqueness overview](docs/screenshots/cu-overview.png) | ![Entities uniqueness overview](docs/screenshots/eu-overview.png) |

## Packages

| Package                         | Purpose                                                                                                                                                                                                | npm                                                                | Repository                                                                      |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| `@md-code/styles`                    | Theme contract, themes and CSS variables — the law of the design system                                                                                                                                | [npm](https://www.npmjs.com/package/@md-code/styles)                    | [DrBoria/md-styled](https://github.com/DrBoria/md-styled)                       |
| `@md-code/components`           | React component library (one subpath per component)                                                                                                                                                    | [npm](https://www.npmjs.com/package/@md-code/components)           | [DrBoria/md-components](https://github.com/DrBoria/md-components)               |
| `@md-code/sections`             | Composite React sections (code diff, folder structure, connections graph, …)                                                                                                                           | [npm](https://www.npmjs.com/package/@md-code/sections)             | [DrBoria/md-sections](https://github.com/DrBoria/md-sections)                   |
| `@md-code/utils`                | Generic primitives — a small, policy-free lodash                                                                                                                                                       | [npm](https://www.npmjs.com/package/@md-code/utils)                | [DrBoria/md-utils](https://github.com/DrBoria/md-utils)                         |
| `@md-code/follow-architecture`  | ESLint rule + CLI: checks code against `architecture.yaml` and renders the architecture overview                                                                                                       | [npm](https://www.npmjs.com/package/@md-code/follow-architecture)  | [DrBoria/follow-architecture](https://github.com/DrBoria/follow-architecture)   |
| `@md-code/utils-uniqueness`     | ESLint rule: finds app functions that duplicate a canonical util                                                                                                                                 | [npm](https://www.npmjs.com/package/@md-code/utils-uniqueness)     | [DrBoria/utils-uniqueness](https://github.com/DrBoria/utils-uniqueness)         |
| `@md-code/component-uniqueness` | ESLint rule: finds components, raw HTML and JSX blocks that duplicate a design-system component                                                                                                  | [npm](https://www.npmjs.com/package/@md-code/component-uniqueness) | [DrBoria/component-uniqueness](https://github.com/DrBoria/component-uniqueness) |
| `@md-code/entities-uniqueness`  | ESLint rule: finds near-duplicate entities (classes, types, zod, stores) across the included set                                                                                                 | [npm](https://www.npmjs.com/package/@md-code/entities-uniqueness)  | [DrBoria/entities-uniqueness](https://github.com/DrBoria/entities-uniqueness)   |
| `@md/config`                    | Shared configs: `@md/config/eslint` (named exports `base`, `browser`, `next`, `node`, `products`, `reactNative`), `@md/config/tsconfig/<base\|next\|react\|react-native>.json`, `@md/config/stylelint` | [npm](https://www.npmjs.com/package/@md/config)                    | [DrBoria/md-config](https://github.com/DrBoria/md-config)                       |

## Template quick start

```bash
npx create-md-starter init my-project
cd my-project
pnpm install
```

Inside a generated monorepo `npx md-starter add` adds a landing page, a Keystone backend,
an Expo app or a styleguide, and can generate the infrastructure for AWS, GCP, Azure or a
plain server. The generator lives in `packages/cli`, the cloud constructs in
`packages/infrastructure`.

## Running the tools in this repository

```bash
pnpm lint        # ESLint everywhere; the @md-code rules run as part of it
pnpm test        # vitest across the workspace
```

The three uniqueness rules have no command of their own: `eslint .` is it. Each is an
ordinary ESLint plugin with one option object — the rule's output is the standard ESLint
output, and a group of duplicates is one multi-line message. Every key, its default and the
message formats are documented in the package's own README:

| Rule                 | Canonical folder option | README                                                                              |
| -------------------- | ----------------------- | ----------------------------------------------------------------------------------- |
| utils-uniqueness     | `utilsFolder`           | [`packages/utils-uniqueness/README.md`](packages/utils-uniqueness/README.md)         |
| component-uniqueness | `componentsFolder`      | [`packages/component-uniqueness/README.md`](packages/component-uniqueness/README.md) |
| entities-uniqueness  | `entitiesFolder`        | [`packages/entities-uniqueness/README.md`](packages/entities-uniqueness/README.md)   |

A canonical folder may leave the project (`../../packages/utils`): it is indexed and compared
like a folder inside it, and its paths are printed relative to the lint root.

Each rule also renders a self-contained HTML page of what it found. The page is **off by
default**; turn it on with `overviewPath` in the rule's options:

```js
"md-code-utils/utils-uniqueness": ["error", { utilsFolder: ["src/utils"], overviewPath: "reports/utils-overview.html" }]
```

follow-architecture has a CLI of its own beside the rule. Build the package once
(`pnpm --filter @md-code/follow-architecture run build`), then run its `bin/` entry:

```bash
node packages/follow-architecture/dist/bin/follow-architecture.js --config architecture.yaml --overview reports/architecture/overview.html
```

The overviews are single files with no external assets: open them in a browser and use the
tabs (overview, tree, graph, rules, findings for Follow Architecture; summary, by folder,
findings and a two-sided diff with member tabs for the uniqueness rules).

## Rules of the repository

- **Design system** — [`packages/styles/README.md`](packages/styles/README.md) is the
  contract: code stores logic, not values. `@md-code/styles` owns themes and CSS variables and the
  other packages may not hard-code what it defines.
- **Architecture** — [`architecture.yaml`](architecture.yaml) declares the zones, allowed
  relations and rules; [`packages/follow-architecture/README.md`](packages/follow-architecture/README.md)
  explains how it is checked and what every violation means.
- **Publishing** — [`PUBLISHING.md`](PUBLISHING.md): changesets, build, `check:packages`,
  tarball tests, then `changeset publish`. Versions change only through changesets.
  For a manual, package-by-package publish use `pnpm publish:npm`
  (`node scripts/publish-npm.mjs`): a checkbox list of all `@md-code/*` packages,
  Enter publishes the selected ones and opens npm's browser login for each OTP.

## Structure

```plaintext
md-starter/
├── apps/                  # Next.js, Keystone, Expo and styleguide templates + infrastructure app
├── packages/              # design system, tools and configs (table above)
│   ├── styles/            # @md-code/styles   — themes, CSS variables, the contract
│   ├── components/        # @md-code/components
│   ├── sections/          # @md-code/sections
│   ├── utils/             # @md-code/utils
│   ├── follow-architecture/  utils-uniqueness/  component-uniqueness/  entities-uniqueness/
│   ├── cli/               # md-starter — the generator
│   └── infrastructure/
├── scripts/               # repo gates: check-packages, index-warm, treeshake/tarball tests
├── docs/screenshots/      # previews used in this file
├── architecture.yaml      # the architecture the linter enforces
└── PUBLISHING.md
```
