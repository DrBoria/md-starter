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
| `@md-code/utils-uniqueness`     | ESLint rule + CLI: finds app functions that duplicate a canonical util                                                                                                                                 | [npm](https://www.npmjs.com/package/@md-code/utils-uniqueness)     | [DrBoria/utils-uniqueness](https://github.com/DrBoria/utils-uniqueness)         |
| `@md-code/component-uniqueness` | ESLint rule + CLI: finds components, raw HTML and JSX blocks that duplicate a design-system component                                                                                                  | [npm](https://www.npmjs.com/package/@md-code/component-uniqueness) | [DrBoria/component-uniqueness](https://github.com/DrBoria/component-uniqueness) |
| `@md-code/entities-uniqueness`  | ESLint rule + CLI: finds near-duplicate entities (classes, types, zod, stores) across the included set                                                                                                 | [npm](https://www.npmjs.com/package/@md-code/entities-uniqueness)  | [DrBoria/entities-uniqueness](https://github.com/DrBoria/entities-uniqueness)   |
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
pnpm index:warm  # warm the shared file index the @md-code rules read (.turbo/md-code/file-index.jsonl)
```

Each tool also renders a self-contained HTML overview of what it found. Build the package
once (`pnpm --filter <pkg> run build`), then:

```bash
# follow-architecture (the report this repository also uses for `pnpm lint`)
node packages/follow-architecture/dist/main.js --overview reports/architecture/overview.html

# utils-uniqueness
node packages/utils-uniqueness/dist/main.js --repo-root . --roots packages/utils \
  --app-roots packages:apps --index off --overview reports/uu-overview.html

# component-uniqueness
node packages/component-uniqueness/dist/main.js --repo-root . \
  --roots packages/components/atoms:packages/components/molecules:packages/sections \
  --app-roots packages:apps --index off --overview reports/cu-overview.html

# entities-uniqueness
node packages/entities-uniqueness/dist/main.js --repo-root . --roots packages \
  --index off --overview reports/eu-overview.html
```

The overviews are single files with no external assets: open them in a browser and use the
tabs (overview, tree, graph, rules, findings for Follow Architecture).

## Rules of the repository

- **Design system** — [`packages/styles/README.md`](packages/styles/README.md) is the
  contract: code stores logic, not values. `@md-code/styles` owns themes and CSS variables and the
  other packages may not hard-code what it defines.
- **Architecture** — [`architecture.yaml`](architecture.yaml) declares the zones, allowed
  relations and rules; [`packages/follow-architecture/README.md`](packages/follow-architecture/README.md)
  explains how it is checked and what every violation means.
- **Publishing** — [`PUBLISHING.md`](PUBLISHING.md): changesets, build, `check:packages`,
  tarball tests, then `changeset publish`. Versions change only through changesets.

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
