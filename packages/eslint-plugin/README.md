# @md-code/eslint-plugin

The shared shell of the md-code ESLint rules. It holds only what the four rules
(`entities-uniqueness`, `utils-uniqueness`, `component-uniqueness`,
`follow-architecture`) have in common. A product package holds only what is its
own: `rules/`, `config/`, `normalizer/`, `filter/`, `matcher/`,
`decision-maker.ts` and `report/`.

| Subpath | Entity | What it does |
| --- | --- | --- |
| `./rule` | Controller + Singleton | the ONLY controller: ESLint's file list → scope → index → normalizer → workflow → save → report. 50–150 lines, a list of calls |
| `./config` | Value Object | the base `{ files, aliases, tsconfig, overviewPath, weights, threshold, progress }`, its closed ESLint schema and the deep merge |
| `./config/aliases` | Value Object | the project's import aliases: shape, schema, and alias-prefixed path resolution |
| `./index/worker` | Worker | ONE pass over the project: `fs/imports` → generic graph → `islandsOf` → `utils/index/cache` → `utils/index/persist`, plus the rule's normalized data |
| `./report/cli` | Data Mapper | match + group → ESLint message, the cold pass progress, the error line, and the measured operations |
| `./report/html` | Gateway | the overview page → one file |
| `./error-handler` | Gateway | the global failure handler of the eslint extension |

Nothing else exists in this package: `options/`, `constants.ts`, `progress/`,
`scope/`, `manifest/`, `aliases.ts`, `index/contract.ts`, `index/pass.ts`,
`index/ts.ts` and the old root barrel are gone.

## The controller

```ts
import { createSharedRule } from "@md-code/eslint-plugin/rule";
import { configSchema } from "@md-code/eslint-plugin/config";

const productConfig = { ...config, utilsFolder: [], /* the product's own keys */ };

const descriptor = { config: { schema: configSchema(productConfig, OPTIONS) } };
const META = { id: "utils-uniqueness", description: "…", messages: { duplicate: "{{reason}}" } };
const uncut = {
	defaults: productConfig,
	// The files the rule indexes besides ESLint's list — a canon folder outside
	// the root, say. The pass stats each one, reads what changed and keeps its
	// normalized data on the same terms as a linted file.
	files: ({ root, config }): readonly string[] => canonFilesOf(root, config),
	normalizer: (file) => entitiesOf(file.imports), // indexed file → the rule's normalized data
	workflow,
};
export const rule = createSharedRule(descriptor, META, uncut);
```

## Which files a run covers

The list is ESLint's answer, never `config.files`: one `ESLint` instance whose
`lintFiles` runs no rule answers the project's own `files` / `ignores`, and
`calculateConfigForFile` says which of those files the rule is on for. ESLint
answers a promise and a rule's `create` is synchronous, so `index/worker` asks
the question in a child Node process and reads the list back as JSON; the pass
itself runs in the ESLint thread, and CLI and editor both wait for it there.

## The index

- The SQLite file lives at `<root>/node_modules/.cache/md-code/index.sqlite` —
  the one place of the package that decides it is `index/worker.ts`. `persist`
  only receives an open connection.
- A first pass reads every file once, resolves its imports with `fs/imports`,
  stores one graph node per file (with the file's stat and imports as JSON
  props) and one edge per project import.
- A later pass loads the stored graph into the in-memory cache; a changed file
  makes its whole `islandsOf` island stale and only those files are read again.
- What the rule's `normalizer` answers for a file is that file's NORMALIZED
  DATA. It is stored under the rule's id, one row per file, in
  `<id>_normalized`, and reaches the workflow as `indexed.files[i].normalized` —
  on a warm run for a file this run did not read, it is the stored answer.
- The in-memory cache is the graph AND a table (`indexed.cache.normalized`, path
  → normalized data), so a workflow reads the normalized data from the cache.
- The index holds what depends on the file alone. There is no mark of the
  settings: changed settings run the workflow again over the stored data, call
  the normalizer not once and read no file.

## Logging

`report/cli` measures every operation that costs time or memory: its duration,
the heap it peaked at and how many times it was called. The counters are written
once at the end of the run (`flushMeasurements`), and `setLogging(false)` turns
them off. The cold pass progress line is separate and follows `config.progress`.

## Building and checking

```bash
node node_modules/typescript/bin/tsc -p tsconfig.json --noEmit
node node_modules/typescript/bin/tsc -p tsconfig.json
```

## License

Apache-2.0
