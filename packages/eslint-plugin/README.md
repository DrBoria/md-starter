# @md-code/eslint-plugin

The shared, domain-blind shell of the md-code ESLint rules (§1.2 of the architecture document): one Saga coordinator, one index pass and worker pool, one SQLite WAL store, one canonical path/alias pass, one CLI report, one atomic HTML report and one failure handler. A product package (`cu`, `eu`, `uu`, `fa`) holds only what is its own: `config/{schema,layers,framework}`, `normalize/`, `filter/`, `matcher/`, `decision-maker/` and its own report texts — and all domain options are that product's, delivered through ESLint v9 `context.settings`.

| Subpath | Pattern | What it does |
| --- | --- | --- |
| `.` | Factory | the standard ESLint v9 plugin entry: `{ meta, rules, configs }` — nothing domain-named inside |
| `./rule/types` | Controller contract | the Saga contract: `SagaRulePlugin`, `SagaStreamContext`, `SagaOutput`, `DiagnosticReportItem`, `NamespaceLayerHashes` (L2–L4 of one namespace), `SharedLayerHash`/`SharedLayerPayload` (the shared L1 of the run) |
| `./rule/session` | Controller | the one session of a run: opens the store, plans invalidation, drives the pool, commits deltas, closes with checkpoint + quick_check |
| `./rule/create-saga-rule` | Controller | the domain-blind factory of a standard ESLint v9 rule over the session; reports diagnostics through `emitCliDiagnostics` |
| `./paths` | Canonicalizer | cross-platform canonical path keys and tsconfig loading — before any filesystem read |
| `./runner` | Controller + Worker pool | the ONLY owner of the ts-morph `Project` and of the two-phase worker pool: heavy normalize workers, light match workers |
| `./storage` | Repository | the owner of the SQLite WAL DDL (`index.sqlite`) and the binary `index.csr.bin` snapshot |
| `./report/cli` | Data Mapper | the one console output: `emitCliDiagnostics(context, programNode, items)` — every session diagnostic to `context.report`, once per item |
| `./report/html` | Gateway | the atomic HTML output: `SagaOutput.htmlPayload` is written through a `.tmp` file and `rename`, so a reader never sees a half report |
| `./error-handler` | Gateway | failure interception and classification of a Saga run (`withSagaErrorHandler`), the WAL `quick_check` helper (`walQuickCheck`) |

There is no base config here and there is no `config/` folder: the plugin is strictly within the ESLint v9 contract (`files`, `ignores`, `meta.schema`, `meta.defaultOptions`, `context.settings`), every domain option belongs to the products (§1.1). The old `config/` layer, `index/worker` and the progress pacing are gone.

## The report

- `report/cli` says WHERE and WHICH message: a session diagnostic (`DiagnosticReportItem`) is reported through `context.report` at its line and column; `endLine`/`endColumn` absent means the end is its start. Nothing else in the package writes to the console/ESLint, and there is no progress pacing from any base config — the base config does not exist.
- `report/html` writes the run's `htmlPayload` atomically: the bytes go to a `.tmp` file beside the target and are moved into place with `rename`; a failure leaves no half report in the target directory.

## The database

- The store lives at `<root>/node_modules/.cache/md-code/index.sqlite`; the binary companion is `index.csr.bin`, written as one atomic snapshot after the deltas are committed.
- The session closes the run with `wal_checkpoint(TRUNCATE)` + `quick_check` + `close`; `error-handler.walQuickCheck` gives the same `quick_check` check for a caller that opened a store directly.
- Only the match and verdict deltas are written to the database; the report itself is never stored (§1.4, step 6).

## Building and checking

```bash
node node_modules/typescript/bin/tsc -p tsconfig.json --noEmit
node node_modules/typescript/bin/tsc -p tsconfig.json
```

## License

Apache-2.0
