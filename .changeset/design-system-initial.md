---
"@md-code/styles": minor
"@md-code/components": minor
"@md-code/sections": minor
"@md-code/utils": minor
"@md-code/follow-architecture": patch
"@md-code/utils-uniqueness": patch
"@md-code/entities-uniqueness": patch
"@md-code/component-uniqueness": patch
---

Initial publishable release of the design system.

The `@md/*` UI family becomes installable from the npm registry with one
subpath export per component (`@md-code/components/button`, `@md-code/components/input`,
…), ESM-only output, `sideEffects` declared, and React / styled-components
kept as peer dependencies so a consumer's bundler owns the runtime.

- `@md-code/styles` `0.0.0 → 0.1.0` — theme contract, themes and `ThemeProvider`.
- `@md-code/components` `0.0.0 → 0.1.0` — atoms, molecules and shared components.
- `@md-code/sections` `0.0.0 → 0.1.0` — page sections built on `@md-code/components`.
- `@md-code/utils` `1.0.0 → 1.1.0` — headless helpers (date, mapping, text, hooks).

The `@md-code/*` entries are `patch` bumps carried by the first coordinated
release so the whole toolchain is installable at a known version. The
`@md-code/*` packages are already published and version independently —
remove their entries from this changeset before `pnpm version-packages` if they
carry no changes of their own.

Publication is performed manually by the repository owner (`pnpm release`).
