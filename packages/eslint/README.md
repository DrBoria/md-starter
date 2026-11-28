# `@md/eslint`

The workspace's shared ESLint flat configs. Private (`"private": true`, version
`0.0.0`) and never published: every package here consumes them **by path**, not
from the registry.

| File | Exports | What it is |
| --- | --- | --- |
| `base.js` | `./base` | The base flat config: `eslint:recommended`, `@typescript-eslint` recommended + stylistic (type-checked), `anti-trojan-source`, every `security/*` rule at `error`, `import` |
| `node.js` | `./node` | `base.js` + Node globals |
| `next.js` | `./next` | `base.js` + browser globals (what the React packages extend) |
| `browser.js` | `./browser` | `base.js` + browser globals and `React`/`JSX` |
| `react-native.js` | `./react-native` | `base.js` only — the React Native preset (`@react-native-community/eslint-config`) is currently commented out |
| `architecture.js` | `./architecture` | The `md-code/follow-architecture` rule pre-wired against the repo-root `architecture.yaml` |
| `products.js` | `./products` | The three uniqueness rules (`utils`/`entities`/`components`) wired as one fragment, plus `products.configure()` |

## Consume it by path, never by package name

```js
// packages/sections/eslint.config.cjs
const reactConfig = require("../eslint/next.js");
const productsConfig = require("../eslint/products.js");

module.exports = [...reactConfig, ...productsConfig];
```

`products.js`'s own header states the rule and the reason:

> Required BY PATH from a package config (`require("../eslint/products.js")`), never
> by the `@md/eslint` package name: the packages must not gain a dependency edge
> back to this package (see `packages/sections/eslint.config.cjs`).

The `sections` config spells the consequence out: requiring by path means
resolution never depends on how pnpm hoists workspace links, and the devDependency
on `@md/eslint` does not close the turbo build graph into a cycle (`@md/eslint` →
`follow-architecture` → `sections`).

## `LINT_PRODUCTS=0` — why the per-package phase runs without the products

`products.js` returns `[]` (and a no-op `configure()`) when `LINT_PRODUCTS` is
`"0"`. The comment in the file is the contract:

> The editor runs with the rules ON: a package config that spreads this file is
> what makes `@md-code/*-uniqueness` show up in VS Code out of the box.
>
> CI turns them OFF for the per-package phase (`LINT_PRODUCTS=0`, set by the root
> `lint` script and declared in `turbo.json`): in a fresh process every package
> would rebuild the catalogue from the 582 MB file index and parse the canon
> again — measured +30…72 s per package, +3.5 min for `pnpm lint`. The repo-wide
> products pass (`lint:products`) covers the same rules once, over the
> whole workspace, and writes the shared `reports/*-catalog.json`/HTML.

So: no variable set (an editor, `pnpm --filter <pkg> lint`) → products on;
`LINT_PRODUCTS=0` (the root `lint`/`lint:overview` scripts, `turbo.json` declares
it in `env`) → per-package lint is the plain config only, and the products run
once at the end via `turbo run lint:products --filter=@md-code/follow-architecture`.
`scripts/index-warm.mjs` sets `LINT_PRODUCTS=1` for the runs it spawns, so the warm
run sees exactly the rule options a developer's editor sees.

## No `root` is passed

Each uniqueness rule anchors the repository root on the file it is linting:

```ts
options.root || findRepoRoot(dirname(filename)) || findRepoRoot(cwd)
```

`products.js` explains why that is the only value right in both worlds:

> the editor starts the eslint server in a package directory, the CLI may run
> anywhere, and the same `products.js` is also consumed from
> `node_modules/@md/eslint/`. Deriving the root from THIS file worked only inside
> our monorepo: installed as `node_modules/@md/eslint/products.js` two levels up
> is the consumer's project root, not ours.

## Which options reach the rules

`products.js` builds one fragment from a defaults object (`MONOREPO` here,
`CONSUMER` when `packages/utils` is not two levels up — i.e. when it is installed
into somebody's `node_modules`). Every rule option it forwards is spread from
`configure()`'s overrides, so you can pass any option of the underlying rule
through the tool-specific group:

| Fragment field | Becomes |
| --- | --- |
| `utilsOptions` | `md-code-utils/utils-uniqueness` options (`utilsFolder` is always overwritten with `utilsFolder`) |
| `entitiesOptions` | `md-code-entities/entities-uniqueness` options (`roots` overwritten with `entitiesRoots`, `exclude` forced to `[]` — a consumer's test files must not be silenced) |
| `componentsOptions` | `md-code-components/component-uniqueness` options (`componentsFolder` overwritten) |
| `root` | `root` on all three rules, only when given |
| `ignores`, `utilsFolder`, `componentsFolder`, `entitiesRoots`, `exportDir` | the fragment's `ignores` and the per-rule folder options |

Three things are set for you and cannot be overridden by accident:

- `overviewPath: false` — the per-package lint never renders the HTML pages; they
  belong to `pnpm lint:overview`.
- `exportPath` — the catalogue goes to `<exportDir>/utils-catalog.json`,
  `<exportDir>/entities-catalog.json` and `<exportDir>/component-catalog.json`
  (skipped entirely when `exportDir` is `false`).
- `files: ["**/*.ts", "**/*.tsx"]` and a non-type-aware parser (these rules read
  the sources themselves; ESLint only has to parse the file in front of it).

`cache`, `warmIndex` and `index` are ordinary rule options: pass them inside
`utilsOptions`/`entitiesOptions`/`componentsOptions` (`warmIndex: false` keeps an
editor from starting a background warm run; `index: "off"` turns the index gate
off).

Outside this repository, use the seam instead of the defaults:

```js
// eslint.config.js of a consumer project
const products = require("./node_modules/@md/eslint/products.js");

module.exports = [
	...products.configure({
		root: __dirname,
		utilsFolder: ["src/lib"],
		componentsFolder: ["src/components"],
		entitiesRoots: ["src"],
	}),
];
```

## Where the catalogues land

| Context | `exportDir` |
| --- | --- |
| This monorepo | `.turbo/lint/<package>` — one private file per package, because turbo lints packages in parallel and every package would otherwise overwrite the same repo-wide `reports/*-catalog.json` |
| Installed dependency | `node_modules/.cache/@md/eslint` — a directory every consumer already ignores |

`packageName()` is `process.cwd()` relative to the workspace root (slashes →
dashes), or `workspace` when cwd is the root itself or outside the repo.

## `architecture.js` — the architecture rule, wired once per package

```js
const followArchitecture = require("@md-code/follow-architecture");

module.exports = [{
	files: ["**/*.ts", "**/*.tsx"],
	plugins: { "md-code": followArchitecture },
	rules: {
		"md-code/follow-architecture": ["error", {
			config: "architecture.yaml",            // resolved by walking up from each linted file
			ignoreDirs: ARCH_IGNORED_DIRS,          // FA's own IGNORE_DIRS, so rule and CLI scan the same files
			exportPath: process.env.LINT_OVERVIEW ? /* … */ : false,
		}],
	},
}];
```

- `architecture.yaml` is named **relative** to the project root on purpose: the
  rule walks up from each linted file (`findRepoRoot`), so the same file works in
  this monorepo and in a consumer app that installs `@md/eslint` from the registry.
- The skip list is FA's own (`@md-code/follow-architecture/ignore.js`), because
  ESLint's `ignores` only stops files from being linted — it does not feed a rule
  option. A second copy here would be a second scan scope.
- The overview HTML is opt-in: `exportPath` is `false` unless `LINT_OVERVIEW` is
  set (`=1` → `reports/architecture-overview.html`, any other value → that path).
  The variable is part of the turbo task hash, so a cached plain-lint result is
  never replayed for an overview run.
- The architecture rule is **not** in `products.js`: it builds a repo-wide
  ts-morph state per process, so it lives in
  `packages/follow-architecture/eslint.products.config.mjs` and runs once over the
  whole workspace.

## The commands these files exist for

| Command | What runs |
| --- | --- |
| `pnpm lint` | `LINT_PRODUCTS=0 turbo run lint` (every package's own `base`/`next`/`products` config), then `turbo run lint:products --filter=@md-code/follow-architecture` |
| `turbo run lint:products` (also the tail of `pnpm lint`) / `pnpm lint:overview` | The four products as ESLint rules over `packages` and `apps`, once, from `packages/follow-architecture/eslint.products.config.mjs`. `lint:overview` also writes `reports/*-overview.html` |
| `pnpm index:warm` | `node scripts/index-warm.mjs` — warms `.turbo/md-code/file-index.jsonl` (log: `.turbo/md-code/index-warm.log`), reading the rule options from `products.js` so fingerprints agree |

See `packages/utils-uniqueness/README.md`, `packages/entities-uniqueness/README.md`,
`packages/component-uniqueness/README.md` and
`packages/follow-architecture/README.md` for what each rule reports.
