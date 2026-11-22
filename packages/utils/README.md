# Utils — pure helpers and the single React hook

> Small, framework-free helpers (date arithmetic, deep merge, text transforms,
> debounce, pagination) plus one React hook (`useIsMobile`). All utilities are
> consumed through subpath exports, so a consumer only pays for what it imports.

The repo-root `architecture.yaml` treats `packages/utils` as an engine-free
library: nothing in it may import another `@md/*` package or a UI library, and
only the hooks subpath may touch React.

---

## 1. Public surface

| Subpath | Exports | React? | Notes |
| --- | --- | --- | --- |
| `@md/utils` | barrel of everything below | ⚠️ re-exports `useIsMobile` | Safe: tree-shaken, see §4 |
| `@md/utils/date` | `getDateFromNow` | no | Pure ms arithmetic — no `moment` |
| `@md/utils/mapping` | `mergeDeep`, `isObject` | no | Pure |
| `@md/utils/mapping/mergeDeep` | `mergeDeep` (direct module) | no | For the narrowest possible import |
| `@md/utils/text` | `lowerCaseFirstLetter`, `toKebabCase`, `toPlural`, `toReadablePascalCase`, `transformPathToReadableFormat`, `transformToReadableFormat`, `upperCaseFirstLetter` | no | Pure string helpers |
| `@md/utils/debounce` | `debounce` | no | Pure timer wrapper |
| `@md/utils/withPagination` | `withPagination` | no | Pure |
| `@md/utils/hooks` | `useIsMobile` | **yes** (`react`) | The only React entry point |

**Rule of thumb:** if you do not need `useIsMobile`, import a subpath. If you do,
prefer `@md/utils/hooks` so the React dependency is explicit at the call site.

```ts
import { debounce } from '@md/utils/debounce';
import { mergeDeep } from '@md/utils/mapping';
import { getDateFromNow } from '@md/utils/date';
import { useIsMobile } from '@md/utils/hooks'; // the only React import
```

## 2. Dependencies

- `dependencies`: none — the package ships no runtime dependency.
- `peerDependencies`: `react: ">=18 <20"` (required only by `./hooks`).
  `styled-components` is intentionally **not** a peer: no source file imports
  it. Consumers installing `@md/utils` for pure helpers need only React when
  they use the hook.
- `sideEffects: false` — every module is side-effect free; bundlers may drop
  unused subpaths and unused barrel re-exports.

## 3. Build

`vite build` (Rolldown) emits one ESM entry per subpath with `treeshake: true`,
externalising `react`, `react-dom`, `styled-components` and `@md/*`.
`tsc -p tsconfig.build.json` emits the matching `.d.ts` tree under `dist/types`.
Both commands are verified with exit code 0.

## 4. Tree-shaking guarantee

Bundling with Vite 8 / Rolldown (the repo's production bundler) against the
built `dist`, the barrel `@md/utils` does **not** leak React when only a pure
helper is imported:

| Import | Bundle size (unminified ESM) | `react` / `useState` / `useEffect` in output |
| --- | --- | --- |
| `import { debounce } from '@md/utils'` | 253 B | **none** |
| `import { mergeDeep } from '@md/utils/mapping'` | 444 B | **none** |
| `import { getDateFromNow } from '@md/utils/date'` | 2 059 B | **none** (`moment` absent) |
| `import { useIsMobile } from '@md/utils/hooks'` | 56 871 B | React present (expected) |

The barrel stays as-is: `sideEffects: false` + ESM + Rolldown `treeshake: true`
shakes the `./hooks` module graph out of any pure-only import, so no split of
the barrel is needed and no consumer has to change an import.
