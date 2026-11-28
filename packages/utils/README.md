# Utils — a catalogue of independent primitives

`@md-code/utils` is a small lodash: every function here is a **generic primitive**
that would work unchanged in any other project. A folder is one kind of work
(numbers, evidence, lists, text, …), its subpath is the way to import it, and no
folder needs its neighbours — importing `@md-code/utils/math` never pulls the
`evidence` code, and nothing here imports React, another `@md/*` package or a
`node:` module outside `./node`.

**What does not live here: any policy.** No thresholds, no weights, no decay
defaults, no dictionaries of a product's words, no notion of a "finding", a
"duplicate" or a "rule". Those are decisions of the consumer, made declaratively
in the consumer's own module on top of these primitives — `@md-code/utils`
answers "how much of `matched` out of `total`", the consumer answers "and is 0.8
enough to call it a match".

```
packages/utils
├── index.ts            legacy single entry (kept for existing imports)
├── math/               clamp01 saturate ratio atLeast
├── evidence/           Observation, combine, weigh, runIndices, runDiscount, runPieces, effectiveMass
├── format/             percent, fixed, bytes, location, shareLabel
├── collection/         countBy, uniqueSorted, page (+ withPagination)
├── text/               splitWords, titleCase, offsetAfterKey, languageOf, ellipsisPath, tail, case helpers
├── function/           debounce
├── date/               getDateFromNow, dateTime
├── mapping/            mergeDeep, isObject
├── similarity/         typeSimilarity, stringSimilarity (+ their pieces)
├── algos/              hash32, inverted index, containment join, union-find, pair table, staged bound
└── node/               filesystem walking, JSON lines, index cache, logger
```

---

## math — `@md-code/utils/math`

| Function | Meaning |
| --- | --- |
| `clamp01(value: number): number` | `value` forced into `[0, 1]`. |
| `saturate(count: number, weight: number): number` | `1 - (1 - clamp01(weight)) ** max(0, count)` — many small pieces add up, never past 1. |
| `ratio(matched: number, total: number): number` | `matched / total` clamped to `[0, 1]`; `0` when `total <= 0`. |
| `atLeast(value: number, min: number): boolean` | `value >= min`, read as a gate. |

## evidence — `@md-code/utils/evidence`

The arithmetic of observed items. **No default decay lives here**: every call
takes the decay from the caller.

```ts
type Observation = number | { position: number; form: string | null };
```

| Function | Meaning |
| --- | --- |
| `combine(values: readonly number[]): number` | Independent pieces as one: `1 - Π(1 - v)`. |
| `weigh(value: number, weight: number, groups: number): number` | `value` shared by `weight` groups. |
| `runIndices(observations: readonly Observation[]): readonly number[]` | Position of each item inside a run of items with the same `form`. |
| `runDiscount(index: number, decay: number): number` | `decay ** max(0, index)` — what the k-th repeat keeps. |
| `runPieces(observations, weight: number, decay: number): number[]` | One piece per observed item, repeats discounted. |
| `effectiveMass(observations, decay: number): number` | Σ of the discounts: how much distinct evidence a list is worth. |

## format — `@md-code/utils/format`

| Function | Meaning |
| --- | --- |
| `percent(value: number, rule?: PercentRule): string` | A `[0, 1]` share as whole percent (`0.8666` → `"87"`). `PercentRule = { cap?: number; decimalsFrom?: number; sign?: boolean; missing?: string }` caps the shown value, switches to one decimal from a threshold, appends `%` on request and says what to print instead of a non-finite value. |
| `fixed(value: number, digits?: number, missing?: string): string` | A number with a fixed number of decimals (`fixed(0.8765)` → `"0.88"`); `missing` (`"—"` by default) stands in for a non-finite value. |
| `bytes(n: number): string` | A size: kilobytes below one megabyte (`"2 kB"`), one decimal of a megabyte above (`"3.5 MB"`), base 1024. |
| `location(place: { path?: string \| null; line?: number \| null } \| null \| undefined): string` | A place in the source: `"a/b.ts:12"` with a line, `"a/b.ts"` without, `"—"` when empty. |
| `shareLabel(word: string, share: number, asPercent: (share: number) => string): string` | `word` alone at a full share, else `` `${word} · ${asPercent(share)}%` ``. |

## collection — `@md-code/utils/collection`

| Function | Meaning |
| --- | --- |
| `countBy<T, K extends keyof T & string>(items: readonly T[], key: K): CountedValue<T[K]>[]` | `{ value, count }` per distinct key value, in first-seen order. |
| `uniqueSorted<T>(items: readonly T[], compare: (a: T, b: T) => number): T[]` | Removes repeats, sorts with the given order. Filtering belongs to the caller. |
| `page<T>(items: readonly T[], perPage: number, pageIndex: number): T[]` | One page, counted from 0. |
| `withPagination` | The former name of `page`. |

## text — `@md-code/utils/text`

| Function | Meaning |
| --- | --- |
| `splitWords(input: string, rule?: WordsRule): string[]` | A written name as its words: `"userProfile"` → `["user", "Profile"]`. `WordsRule = { camel?: boolean; separator?: RegExp }`. |
| `titleCase(input: string, rule?: WordsRule): string` | The same words, capitalised and joined: `"user_profile"` → `"User Profile"`. |
| `offsetAfterKey(key: string, line: string): number | null` | Where the value of `key` starts in `line` (index past the colon), `null` when the line has no such key. |
| `languageOf(path: string \| null \| undefined): string` | The language a file is written in, by its extension: `"a/b.tsx"` → `"tsx"`, unknown → `"typescript"`. |
| `ellipsisPath(value: string \| null \| undefined, keep?: number): string` | The last `keep` segments of a path, prefixed with `…`: `"…/Input/index.tsx"`. A shorter path is returned whole. |
| `tail(value: string \| null \| undefined, length?: number): string` | The text after the first colon of an id, cut to `length` characters with a trailing ellipsis. |
| `toKebabCase`, `toPlural`, `toReadablePascalCase`, `lowerCaseFirstLetter`, `upperCaseFirstLetter` | Small case helpers. |

## function, date, mapping — `@md-code/utils/function`, `/date`, `/mapping`

| Function | Meaning |
| --- | --- |
| `debounce<A extends unknown[]>(target: (...a: A) => void, delay: number)` | A burst of calls runs `target` once, with the last arguments, `delay` ms after the burst ends. |
| `getDateFromNow(date: Date): string` | A relative time (`"5 minutes ago"`) computed with plain arithmetic. |
| `dateTime(iso: string \| null \| undefined): string` | A timestamp as a local date and time string. |
| `mergeDeep<T>(...objects: Record<string, unknown>[]): T`, `isObject(value: unknown): boolean` | Recursive object merge and its predicate. |

## similarity — `@md-code/utils/similarity`

| Function | Meaning |
| --- | --- |
| `typeSimilarity(left: unknown, right: unknown): number` | How much two type strings share, word order ignored. |
| `stringSimilarity(left: unknown, right: unknown): number` | The same for two plain text values. |
| `normalizeTypeString`, `typeTokens`, `tokenDice` | The pieces they are built on. |

## algos — `@md-code/utils/algos`

Domain-blind machinery for a blocking step: `hash32(text)`, `createInvertedIndex()`,
`containmentJoin(sets, options)`, `createUnionFind(size)`, `createPairTable(groups)`,
`createStagedBound(config)`. No thresholds, no scoring, no probabilistic sketch.

## node — `@md-code/utils/node`

The only entries that may import `node:*`: `walk`, `findRepoRoot`,
`DEFAULT_EXTS`, `DEFAULT_IGNORE_DIRS`, `DEFAULT_ROOT_MARKERS`, `writeJson`,
`openIndex` (plus `./node/file-index`, `./node/index-cache`, `./node/files`,
`./node/json`, `./node/logger` for one module at a time). `./logger` is a
top-level alias of `./node/logger` for the common case of a step that only writes
the run log.

### The file index — `./node/index-cache`

A record holds one section per tool (`{v, tool, facts, sig?}`) and the record's own
header (`m`, `s`, `h`) answers one question: did this file change since the record was
written. That header is shared, so it is not the test for "are these facts stale" — the
first tool that writes any section of a changed file refreshes it for everybody, and the
other sections then described bytes that were gone. Each value therefore carries its own
stamp (`m`, `s`: the file's stat taken *before* it was read), and `planSection` treats a
value as stale when that stamp disagrees with the file. `writeSection` writes the stamp
of `SectionEntry.stamp` — the plan's stamp, which is the one the facts were computed
from; with no stamp given it stats the file at write time, a weaker guarantee (the file
may have changed while it was parsed). A value written before stamps existed has no
`m`/`s` and reads as stale once, then carries a stamp forever; the stamp costs about
thirty bytes per section value.

---

## Subpaths and the legacy barrel

Every folder is imported by its own subpath, so a consumer pays for what it uses:

```ts
import { ratio } from "@md-code/utils/math";
import { effectiveMass } from "@md-code/utils/evidence";
import { percent } from "@md-code/utils/format";
import { uniqueSorted } from "@md-code/utils/collection";
import { debounce } from "@md-code/utils/function"; // or "@md-code/utils/debounce"
```

`@md-code/utils` (the root) is the **legacy** entry: it still carries the names the
first published version exported (`getDateFromNow`, `mergeDeep`, `isObject`,
`debounce`, `page`, `withPagination`, the five text case helpers, the similarity
functions). New code imports a folder. The `./debounce` and `./withPagination`
subpaths are the original ones and stay as aliases of `./function/debounce` and
`./collection/page`.

Two React-flavoured exports left this package:

- `useIsMobile` lives with the component that uses it
  (`@md-code/components/molecules/Carousel/useIsMobile.ts`); the package has no
  React peer dependency and no `./hooks` subpath.
- `transformToReadableFormat` / `transformPathToReadableFormat` named routes the way
  one particular admin reads them — which trailing segments are actions
  (`create`, `edit`, `view`) and that `[id]` is dropped. That is application
  policy, so both now live in the application that needs them
  (`apps/_template-keystone/admin/sections/common/utils/readable-label.ts`),
  written on top of `splitWords` / `titleCase`. The generic word primitives stayed.

Every example above uses product words only to show a shape; none of them is
known to this package.
