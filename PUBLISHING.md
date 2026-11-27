# Publishing

This repository publishes two families of packages to npm:

| Family | Packages | Module format | Versioning |
| --- | --- | --- | --- |
| Design system | `@md/styles`, `@md-code/components`, `@md-code/sections`, `@md-code/utils` | **ESM only** | `styles`/`components`/`sections` move together (changesets *linked* group); `utils` versions on its own |
| Tooling | `@md-code/follow-architecture`, `@md-code/utils-uniqueness`, `@md-code/entities-uniqueness`, `@md-code/component-uniqueness` | CommonJS (ESLint plugins / CLIs) | **Independently** |
| Config | `@md/stylelint-config` | hand-written CJS | Independently |

`@md/eslint`, `@md/tsconfig`, `@md/types`, `@md/api`, `@md/native`, and the
`md-starter` template CLI (`packages/cli`) are **not** published as part of this
flow. `scripts/publishable-packages.mjs` is the single source of truth for which
packages are checked and shipped; anything with `"private": true` is skipped
automatically.

---

## Prerequisites

- Node.js **>= 18** and pnpm **10.18.3** (the repo pins it via `packageManager`).
  Use `corepack enable` or `npx pnpm@10.18.3`.
- An npm account with publish rights to the `@md` and `@md-code` scopes.
- `npm login` completed **with 2FA enabled** on that account. Changesets uses the
  npm auth token; interactive one-time passwords are accepted during publish.
- A clean, committed working tree (the caller commits — see “Never do” below).

---

## The release flow

Run every step from the repository root. Do not skip the checks.

```bash
# 1. Describe what changed (one or more changesets)
npx pnpm@10.18.3 changeset
#    → choose the packages + bump types, write a human-readable summary.

# 2. Consume the changesets: rewrites package.json versions and CHANGELOGs.
#    This is the ONLY way versions change. Commit the result.
npx pnpm@10.18.3 run version-packages      # = changeset version

# 3. Build all packages.
npx pnpm@10.18.3 run build                # = turbo build

# 4. Verify the published artefact surface (publint + attw on packed tarballs).
npx pnpm@10.18.3 run check:packages       # = node scripts/check-packages.mjs

# 5. Verify the tarballs behave for an external consumer.
npx pnpm@10.18.3 run test:treeshake       # external install, tree-shaking, custom theme
npx pnpm@10.18.3 run test:tarball-eslint  # external install, ESLint plugin wiring

# 6. Publish. `changeset publish` publishes only versions not already on npm,
#    and creates the git tags.
npx pnpm@10.18.3 exec changeset publish
```

`scripts/check-packages.mjs --strict` exits non-zero on any publint/attw finding;
use it locally when you want a hard gate. The default mode prints a report to
`.artifacts/check-packages/report.md` and exits `0` unless a package cannot be
packed/checked.

### CI gate

`.github/workflows/ci.yml` runs on every push/PR to `master` (Node 20 and 22,
pnpm 10.18.3): `install → build → lint → test → check:packages`. It is the gate
that must be green before a release. Lint and test are currently
`continue-on-error` because of pre-existing backlogs; **`check:packages` is
blocking**. Publishing itself is **manual** — CI never publishes.

---

## Never do

- ❌ **Never edit `version` fields by hand.** Versions are owned by changesets
  (`changeset version`). A manual bump desynchronises the lockfile, the linked
  group, and the published tags.
- ❌ **Never `npm publish` directly** from a package directory. Use
  `changeset publish` so the correct versions/tags and `workspace:*` rewrites are
  applied.
- ❌ **Never publish without the full check sequence** (steps 3–5 above). If any
  of `check:packages`, `test:treeshake`, or `test:tarball-eslint` is red, stop.
- ❌ **Never add CJS builds to the design system** (see the ESM-only policy).
- ❌ **Never commit** as part of this documentation flow unless the caller asks;
  the release owner decides when to commit and tag.

---

## ESM-only policy (design system)

`@md/styles`, `@md-code/components`, `@md-code/sections`, and `@md-code/utils` are **ESM only**
and declare `"type": "module"`. There is deliberately **no CJS build**:

- Every `exports` entry exposes `types` first, then `import`/`default`, both
  pointing at the emitted `dist/*.js`.
- React and styled-components stay **peer dependencies**; the consumer's bundler
  owns the single runtime copy. `sideEffects` declarations are part of the
  contract — do not change them without re-running `test:treeshake`.
- A CJS consumer that `require()`s these packages is **not** supported. `attw`
  therefore runs them with `--profile esm-only`, which checks node16-from-ESM and
  bundler resolution and intentionally omits the node16-from-CJS row (its
  “Unexpected module syntax” is inherent to ESM-only).

### Module resolution

Every ESM-only package (`@md/styles`, `@md-code/components`, `@md-code/sections` and
`@md-code/utils`) emits declarations with explicit `.js` relative specifiers
(`./themes/index.js`, `./board/index.js`). They resolve cleanly under both
`moduleResolution: "bundler"` (every in-repo consumer) and TypeScript
`node16`/`nodenext`, so `scripts/check-packages.mjs` needs no
`internal-resolution-error` ignore.

---

## Versioning groups

- **Linked group** (`.changeset/config.json` → `linked`): `@md/styles`,
  `@md-code/components`, and `@md-code/sections` always receive the **same version**. A
  change to any one of them bumps all three together, because a section is built
  on components which are built on styles.
- **`@md-code/utils`** versions independently of the linked group.
- **`@md-code/*` tools version independently** and are already published. Their
  entries in `.changeset/design-system-initial.md` are only there to carry the
  first coordinated release; remove them before `version-packages` if they have
  no changes of their own.

---

## Test-script convention

Turbo's `test` task runs each package's `test` script. There are two allowed
forms:

- **Has a real suite** → `"test": "vitest run"` (or another real runner).
- **Has no runnable tests** → `"test": "echo \"no tests\""` (exits `0`).

Some packages keep compile-time-only negative type tests (`TestingErrors/…`,
proved by `tsc --noEmit`), which are **not** runtime suites — they use the
`echo "no tests"` form. When you add a first real suite, replace the placeholder
with `vitest run` in the same commit.

---

## `@md-code/sections/code-diff` — the single source of code-diff

There is **one** code-diff implementation, shipped inside `@md-code/sections`. The
former standalone `packages/code-diff` → `@md-code/code-diff` package has been
deleted; its content is the section.

- **`@md-code/sections/code-diff`** — the **contract-themed section** for design-system
  consumers (reads `@md/styles` via `useTheme`, derives the board theme through
  the `styles/from-contract` bridge).
- **`@md-code/sections/code-diff/board`** — the raw `Board` (theme-agnostic, explicit
  `theme` prop, no `@md/styles`/`@md-code/components` import). Scanner reports bundle
  this entry so they stay lean and pixel-identical, owning their own palette
  (`defaultTheme` + `adaptLegacyTheme`).
- **`@md-code/sections/code-diff/model`** — the pure model helpers (`diffLines`,
  `resolveLanes`, `locate`, `rangeOf`, `cellText`, `pairTwins`,
  `buildConnections`, `adaptLegacy*`, `resolveConfig`, `DEFAULT_CONFIG`, …) and
  every feature type.
- **`@md-code/sections/code-diff/interface`** — types-only mirror of `model`.

The scanners (`utils-uniqueness`, `entities-uniqueness`,
`component-uniqueness`) consume the model subpath from their domains and the raw
`board` subpath from their React report views; they keep `@md-code/sections` as a
**dev** dependency because the report bundle is prebuilt at package build time.
See `packages/*/report/user-report/build/bundle.ts` and
`packages/*/scripts/build-report-bundle.mjs`.
