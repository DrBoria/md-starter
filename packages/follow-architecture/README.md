# follow-architecture

ESLint rule + CLI that validates code against a declarative architecture. The plugin knows nothing about your project — everything (paths, names, rules, fixes) lives in `architecture.yaml`.

The plugin is 100% generic. It collects **facts** from the AST via ts-morph and evaluates **filters** (Keystone-GraphQL-filters style) against them. There are no named rule kinds and no semantic predicates inside the plugin — all rule semantics live in the YAML.

Three chunks are what you AUTHOR, and each is a question asked of the same source
files — they do not mix:

| chunk | YAML key | folder | answers |
| --- | --- | --- | --- |
| nodes | `nodes` | [nodes/](nodes) | where files may live, what names they may have, and which entity each child holds |
| entities | `entities` | [code-entities/](code-entities) | what a declaration *is* (store model, factory, pure function, …) and what may be done with it — never where it lives |
| rules | `rules` | [rules/](rules) | what a file may contain |

`aliases` maps import sources to paths so the three can resolve imports; it is
the only other key in the file.

```mermaid
flowchart LR
    Y["architecture.yaml"] --> F
    S["Source files"] --> F
    subgraph F["filter"]
        direction TB
        N["nodes"]
        R["entities"]
        I["rules"]
    end
    F --> O["Report"]
```

Everything else in this repository is the engine that answers those questions —
it carries no project knowledge.

## Install

```sh
npm install --save-dev @md-code/follow-architecture
```

| Package                                                      | Where it comes from   | Why                                                                |
| ------------------------------------------------------------ | --------------------- | ------------------------------------------------------------------ |
| `@md-code/utils`                                             | `dependencies`        | shared repo-root and file helpers (installed for you)               |
| `ts-morph`, `@typescript-eslint/parser`                      | `dependencies`        | every file is read with the TypeScript compiler API                |
| `js-yaml`, `minimatch`, `remeda`                             | `dependencies`        | the architecture file, the globs, the pipeline                     |
| `postcss`, `postcss-scss`, `postcss-selector-parser`, `postcss-value-parser`, `stylis`, `css-tree`, `tailwindcss` | `dependencies` | the CSS facts (a styles contract can be part of the architecture)  |
| `highlight.js`                                               | `dependencies`        | code panels in the `--overview` page                               |
| `eslint`                                                     | peer `>=8.40.0`       | the rule is an ESLint rule; bring your own ESLint                  |

Node `>=18`. The interactive overview ships prebuilt inside `dist/`: React, `styled-components` and `@md-code/sections` are `devDependencies` here and are never needed by a published install.

What you author is the architecture file; the plugin is generic (it knows nothing about your project):

Minimal configuration — one ESLint rule, one YAML file:

```js
// eslint.config.js
const followArchitecture = require("@md-code/follow-architecture");

module.exports = [
	{
		files: ["**/*.ts", "**/*.tsx"],
		plugins: { "md-code": followArchitecture },
		rules: {
			// The option is the architecture file's path, relative to the repo root,
			// or the options object below. The rule walks up from each linted file to
			// find it, so the same config works in any package of a monorepo.
			"md-code/follow-architecture": ["error", { config: "architecture.yaml" }],
		},
	},
];
```

`require("@md-code/follow-architecture")` **is** the plugin (`{ meta, rules }`); there is no `flatConfig` helper to call, and no per-project code in the package.

## Quick start

```sh
# the report to stdout (exit 1 with findings under --check):
npx follow-architecture --config architecture.yaml --out reports/follow-architecture.md
npx follow-architecture --config architecture.yaml --check

# the interactive, self-contained HTML overview:
npx follow-architecture --config architecture.yaml --overview reports/architecture-overview.html
```

From this repository, build the package once and drive its `bin/` entry:

```sh
pnpm --filter @md-code/follow-architecture build
node packages/follow-architecture/dist/bin/follow-architecture.js --config architecture.yaml --out reports/follow-architecture.md
node packages/follow-architecture/dist/bin/follow-architecture.js --config architecture.yaml --check      # exit 1 with findings
node packages/follow-architecture/dist/bin/follow-architecture.js --config architecture.yaml --overview   # repo-root/architecture-overview.html
```

Run the `bin/` entry, not `dist/main.js`: `main.js` is the plugin module — it exports `main` and has no entry guard, so `node dist/main.js` just exits 0.

A full walk of this monorepo can exhaust Node's default heap, which is why the package's own scripts raise it (`NODE_OPTIONS=--max-old-space-size=13312` in `lint:products`).

## Command line

```sh
follow-architecture [--config <path>] [--cwd <dir>] [--files <path>]... [--ignore <glob>]...
                    [--ignore-dir <name>]... [--ext <.ext>]... [--out <path>] [--overview [path]]
                    [--index <path|off>] [--usage <checker|index>]
                    [--barrel-depth <n>] [--check]
```

| Flag | Description |
| --- | --- |
| `--config <path>` | The architecture file (default `architecture.yaml`). The repo starts where it lives |
| `--cwd <dir>` | Where the scan begins, and the anchor `--config` is resolved against |
| `--files <path>` | Check only this file (repeatable). The repo is still walked, so imports resolve across it |
| `--ignore <glob>` | Skip matching files (repeatable) |
| `--ignore-dir <name>` | Do not enter this folder (repeatable) |
| `--ext <.ext>` | Add a source extension (repeatable, on top of the built-in list) |
| `--out <path>` | Write the text report to this file; without it the report goes to stdout |
| `--overview [path]` | Write the self-contained HTML overview |
| `--index <path|off>` | Where the run's index lives, or `off` for a run that neither reads nor writes one. Default `.turbo/md-code/file-index.jsonl` |
| `--usage <checker|index>` | Who answers `references`: the type checker (default, exact) or an occurrence index (cheaper, approximate) — see below |
| `--barrel-depth <n>` | How many barrels a name may pass through while the run looks for the file that DECLARES it (default `8`; see "A name is judged where it is declared") |
| `--check` | Exit 1 when there is at least one finding |
| `--help`, `-h` | Print the usage line |

There is no `--roots`: the scan starts at the repo root (or `--cwd`); `--ignore`, `--ignore-dir` and `--ext` narrow what is walked, and `--files` narrows what is checked. `--files`, `--ignore`, `--ignore-dir`, `--ext` and `--overview` may be repeated; every flag takes the value in the next argument, so `--config` with no value is an empty string and the parse continues.

### Exit codes

| Code | Meaning                                                                                         |
| ---- | ----------------------------------------------------------------------------------------------- |
| `0`  | The run finished and (with `--check`) no finding was produced                                    |
| `1`  | `--check` and at least one finding, an unreadable/invalid `architecture.yaml`, or an internal crash |

Without `--check` findings never change the exit code — the CLI is a report generator; the ESLint rule is what fails a build. A config mistake prints one sentence naming what the file claims and what it may claim instead (`renderConfigError`); anything else prints `follow-architecture: the run failed for a reason that is not in the architecture` with its stack (`renderCrashError`).

### Which paths are relative to what

| Flag | Resolved against |
| --- | --- |
| `--config`, `--cwd` | the process working directory |
| `--out` | the process working directory (`fs.writeFileSync(args.out)`) |
| `--overview` | the **repo root** (the directory of the resolved `--config`, or `--cwd` if given) |
| `--index`, rule option `indexPath` | the repo root (absolute paths used as given) |
| rule option `exportPath` | the repo root |

The repo root is canonicalised (`fs.realpathSync`) before it becomes a path, so the index file, its header and every absolute path in it agree even when the same directory is reachable under a symlinked spelling (`/home/...` vs `/var/home/...`).

### `--config` discovery

`--config <path>` is the only way to name the architecture file; the default is `architecture.yaml` in the working directory. The file may be YAML (`architecture.yaml`, `architecture.yml`, `architecture.json`) — the same file the ESLint rule reads through its `config` option, and which file was loaded is visible in the report and in every finding.

## Index and the source of `references`

A run keeps what it read in one index file (`.turbo/md-code/file-index.jsonl`, or
`--index <path>`): per file, plain-data facts and the verdicts, so the next run
reads the files that changed and the answers it already had. `--index off`
neither reads nor writes it.

The file has one record per path and four sections per record — `fa` (the slimmable
facts), `fa-peers` (the candidates), `fa-out` (the verdicts) and `fa-usage` (the
`references` answers) — and every section value carries the stat of the file it was
computed from. The record's own `m`/`s` say whether the FILE changed, which is what
the write path needs; the value's stamp says whether *that* section still describes
the file, so a section written by another tool cannot make this one look fresh. A
value without a stamp (any record written before this existed) is read as stale
once. All four sections are written only from facts this run computed, so each keeps
the stamp of the read that produced it — a re-read file gets this run's stamp, and a file the run
did not re-read is not rewritten, so it keeps the stamp it had.

The one fact a file cannot answer about itself is `references` — who uses a
published name is a statement about every other file. It has two sources:

| `--usage` / rule option `usage` | How it is answered | Cost | Exactness |
| --- | --- | --- | --- |
| `checker` (default) | the type checker, on one project over the whole repository, once per run (`fa-usage` in the index) | a whole-repo parse: +2 700 project files opened, ~60 s on this repo | what TypeScript says: the declaration a use actually binds to |
| `index` | identifiers counted in the repo's text (`ts.createScanner`): per name, per file, member positions (`a.foo`) counted apart from value positions | one text pass (≈1 s) and no project opened for it | an approximation: it cannot tell two same-named declarations apart |

Measured on this repository (1 786 files, `--max-old-space-size=2048`):

| | `--index off` | index, `usage: checker` | index, `usage: index` |
| --- | --- | --- | --- |
| cold, time | 2:09.9 | 2:02.7–2:08.2 | **1:19.3** |
| cold, peak RSS | 1 995 608 KB | 2 086 700–2 303 200 KB | 2 385 148 KB |
| warm, time | — | 9.1–9.3 s | 9.3 s |
| warm, peak RSS | — | 985–1 014 MB | 1 040 704 KB |
| findings (lines) | 46 966 | 46 966 (byte-identical report) | 48 790 (+1 824) |
| index size | — | 208 MB | 254 MB |

`usage: index` is 37 % faster cold but answers differently, and that shows: on
`packages/**` alone (1 577 files) the same comparison is −40 s, +80 MB, 2.65 % of
the per-candidate answers differ, and 88 findings change — all in the
`references` rules, e.g. a `Grid` that no module imports reads as used because
some other module writes the same name, and `this.updateEnvVariable` is missed
because a member is counted from its occurrences after a dot. Use it when the
`references` rules are advisory and a cold run must be quick; keep `checker`
when a finding about an unused export has to be true.

The same choice exists in the ESLint rule (option `usage`) and in the rule's
schema, so an editor session and a CLI run can be compared like for like. Editing
`architecture.yaml` is not watched by the editor: restart the ESLint server
(`ESLint: Restart ESLint Server`) after changing it.

### The rule reads the index; it never builds it

Before the rule reads or parses anything it asks the index whether this workspace
can answer right now: the file's record (`fa`), the pieces of other files a code
entity names (`fa-peers`) and the verdicts of files the run did not revisit
(`fa-out`) must all be present, current, and recorded by this build of the tool.
When they are not — a fresh clone, a fresh pull, an edited `architecture.yaml` —
the rule reports one sentence on the first line,

> the architecture index is not built or is out of date for this workspace; run
> `pnpm index:warm` — this file is not checked until then

and starts `pnpm index:warm` once in the background for the whole workspace, so
the next pass is answered from the index. No file is walked, no project is
opened, nothing is written: the check that used to cost a whole-repo parse inside
the editor's ESLint server now costs a stat of the index file. Option
`warmIndex: false` keeps the message but never starts the run. `indexPath: false`
turns the gate off with the index itself and checks the file in a project of its
own closure, as the command line does without an index.

### Warming the index

`pnpm index:warm` (repo root) runs `scripts/index-warm.mjs`: it reads the rule
options from `packages/eslint/products.js`, so the warm run asks for the same
sections, with the same fingerprints, the editor later reads. It writes
`.turbo/md-code/file-index.jsonl`, logs to `.turbo/md-code/index-warm.log`, and
takes a lock (`.turbo/md-code/index-warm.<label>.<hash>.lock`, 30 min TTL) so
concurrent editors and CI cannot run it twice. `node scripts/index-warm.mjs
--root <dir> --verbose` does the same for one root.

Fingerprints are what invalidate a section: the tool identity (package version,
the fact-changing option values, and a content hash of `dist/`) plus the file's
own mtime and size. Bumping the package or changing an option therefore makes
every section stale once, exactly like editing a file does.

To turn the index off entirely: `--index off` on the command line, or
`indexPath: false` in the rule options (the rule then checks each file in a
project of its own closure). `warmIndex: false` keeps the cold-index message but
never starts a warm run from the editor. There is no `cache` option — the index
*is* the cache, and every section it holds is a pure function of the file's
content and the architecture.

## The ESLint rule

Rule name: **`md-code/follow-architecture`**, severity `error` in the config above
(`meta.type: "problem"`). It is the same engine as the CLI: same architecture
file, same facts, same wording — a finding the CLI prints is a diagnostic the
editor underlines, on the line the violation starts at.

| Option | Type | Default | Meaning |
| --- | --- | --- | --- |
| `config` | `string \| object` | `architecture.yaml` | The architecture file's path, or the already-parsed architecture object |
| `configs` | `string[]` | — | Tool config paths (e.g. `tailwind.config.js`) read once per run |
| `include` | `string[]` | — | Only files matching these globs are checked |
| `exts` | `string[]` | `[".ts", ".tsx", ".js", ".jsx", ".mts", ".cts", ".vue", ".svelte"]` | Source extensions |
| `similarity` | `number` | `0.6` | Threshold for the "similar file" facts |
| `barrelDepth` | `integer ≥ 1` | `8` | How many barrels a name may pass through before the walk stops and the name stays on the module |
| `ignoreDirs` | `string[]` | `node_modules`, `.git`, `.vscode-test`, `out`, `dist`, `build`, `coverage`, `.next`, `.keystone`, `reports`, `.turbo`, `.artifacts`, `screenshots`, `.agent`, `.changeset`, `.github` | Folder names not entered |
| `ignores` | `string[]` | — | File globs skipped |
| `exportPath` | `string \| false` | `reports/architecture-overview.html` | Where the rule writes its HTML overview; `false` turns it off |
| `indexPath` | `string \| false` | `.turbo/md-code/file-index.jsonl` | The shared file index; `false` turns the index gate off |
| `usage` | `"checker" \| "index"` | `checker` | Who answers `references` (see the table above) |
| `warmIndex` | `boolean` | `true` | `false` never starts a background `pnpm index:warm` |

The option may also be a bare string (`["error", "architecture.yaml"]`), which is
the same as `{ config: "architecture.yaml" }`. There is no `root` option: the rule
anchors the repo on the file being linted (`findRepoRoot(dirname(filename))`, then
the working directory), which is the only value that is right both in an editor
that starts ESLint server in a package directory and in a root-level CLI run.

**What the editor shows.** One diagnostic per finding: the finding's message, then
`How to fix:` and the named repairs when the decision maker has any
(`report/errorTypes/` writes both strings). Findings from a file's own facts, from
peer files and from the accumulated verdicts all arrive this way. On a cold
workspace the first line of every file is the one sentence from above
— the cold-index sentence quoted above — and nothing else is reported for that file.

**What the rule writes.** Exactly one file: the HTML overview at `exportPath`
(the same self-contained page `--overview` produces), accumulated across every
linted file and flushed when the run ends — debounced while the run continues, one
last write on process exit. It never writes the index (that is the CLI and
`pnpm index:warm`), never writes Markdown, and never edits a source file. Set
`exportPath: false` (as this repo's `packages/eslint/architecture.js` does unless
`LINT_OVERVIEW` is set) to run the rule with no writes at all.

## Outputs

| Flag | File | Default |
| --- | --- | --- |
| `--out <path>` | Markdown text report | None — the report is printed to stdout |
| `--overview [path]` | Self-contained HTML page (structure · entities · graph · findings) | `architecture-overview.html`, resolved against the repo root |
| — | HTML overview from the ESLint rule | `exportPath`, default `reports/architecture-overview.html`; `false` turns it off |

`--check` turns either CLI run into a CI gate: the same findings, but the exit code is 1 when there is at least one.

There is no catalog file: the architecture package produces a report, not a
record set, so `exportPath` is the only output path a rule can name. The shared
file index (`.turbo/md-code/file-index.jsonl`) is written by the CLI and by
`pnpm index:warm` only, and is a cache, never an input you are expected to edit.

### The Markdown report

`--out <path>` (or stdout) writes `renderReport`:

```
# follow-architecture report
Generated against `<repoRoot>`.
## Orphan files          (only when there are some)
## Rules                 (each declared rule, rewritten as plain conditions)
## Findings              (grouped by heading)
#### `<what>` — `<file>:<line>`
<message>
**Fix** — N option(s):
- <repair>
---
## Not read (N)          (only when files were skipped, with the reason)
```

The overview HTML has the same content as screens (Overview · Architecture tree ·
Graph & code entities · Code entities · Rules · Findings, see below); both are
generated from the same finding records, so they cannot disagree.

### Finding kinds and severity

Every finding is a violation of a declared rule, and the CLI/rule report it at
ESLint `error` severity (`meta.type: "problem"`); there is no warning tier, no
`messageId` and no auto-fix. Findings carry the boundary they crossed
(`from` → `to`, printed as the `what`), the message, the reason it matters and the
named repairs; the decision maker (`report/errorTypes/` →
`decide()`, described below) chooses which of the candidate repairs lead the
list. Orphan files and "not read" notices are reported as notices, not as
rule violations, and never gate `--check` on their own.

## `architecture.yaml`

```yamlc
# import-source → repo-relative path (for resolving imports in facts)
aliases:
  backend: apps/backend

# folder tree: where files may live
nodes:
  - slug: backend          # unique id, referenced by parent / children
    name: apps/backend     # path segment (or prefix); {name} placeholders capture segments
    parent: root
    closed: true           # a file directly inside must match one of children
    report:                # finding text for "file does not belong here"
      message: "…"
      fix: "…"
    children:
      - index.ts
      - "{kebab-case}.ts"  # name template; {kebab-case} matches kebab-case text
      - name: "{kebab-case}"
        forbidden: true    # a shape that must NEVER exist
        report: { message: "…", fix: "…" }
      - name: store.ts
        required: true     # without it the folder is not this node at all

# what a declaration is: a LIST of entities, first `infer` filter that matches wins
entities:
  - slug: storeModel
    name: store model
    # The chain roots that REACH this entity without an import
    # (mobx-state-tree's getRoot/getParent). Each entry is structured:
    # `kind` is the base shape of the chain — call / identifier / methodCall —
    # and `segments` is the callee (or base + leading properties).
    # Per-entity on purpose: different entities are reached differently.
    infer:
      - kind:
          own: { is: { equals: VariableDeclaration } }
          initializer:
            is: { in: [CallExpression, NewExpression] }
            origin: { equals: "t.model" }
    where: [{ node: feature-store }]   # where it may be declared
    actions:
      import: { where: [storeModel] }  # who may import it

# what a file may contain
rules:
  - id: no-any
    where: ["**/*.ts"]          # globs or { node: slug }; empty/omitted = all files
    ignore: ["**/*.test.ts"]    # same entry interface: glob or { node: slug }
    when:                              # optional gate: a plain filter over the file facts
      entities: { any: { equals: orchestrator } }  # e.g. "an entity is present"
    infer:                      # a finding when a filter MATCHES the facts
      - kind:
          descendants:
            any:
              is: { equals: AnyKeyword }
    # "must be true" is the same filter under `not:`
    # - not: { location: { files: { contains: store.ts } } }
    report: { message: "…", fix: "…" }
```

The yaml describes **what the code must look like** — it carries no scan scope. Where the tool looks is a tool concern, set separately:

- **CLI** — `--files <path>` (files to scan; default: the whole tree), `--ext <.ext>` (repeatable, added to the built-in source extensions), `--ignore <glob>` (repeatable, file globs skipped), `--ignore-dir <name>` (repeatable, folders not entered).
- **ESLint rule options** — `{ config, configs?, exts?, ignoreDirs?, ignores?, include?, exportPath?, similarity? }`: `configs` (tool config paths such as `tailwind.config.js`, read once per run), `exts` (added to the built-in source extensions), `ignoreDirs` (folder names not entered, added to the built-in `node_modules`, `.git`, `.vscode-test`, `out`, `dist`, `build`, `coverage`), `ignores` (file globs skipped), `include` (only these globs are checked), `exportPath` (where the run writes its HTML overview — the same self-contained report `--overview` produces; default `reports/architecture-overview.html`, `false` turns it off) and `warmIndex` (default `true`; `false` never starts the background `pnpm index:warm` a cold workspace asks for). The export file is accumulated across every linted file and written when the run ends, so a plain `eslint <dirs>` run leaves the whole report on disk.
- The built-in extension list (`.ts`, `.tsx`, `.js`, `.jsx`, `.mts`, `.cts`, `.vue`, `.svelte`) is only a default: `--ext` / `exts` add to it.

**Scope: what the tool reads.** The built-in scope is ONE list, not three: `IGNORE_DIRS`
(folder names, skipped at any depth) and `IGNORE_PATHS` (repo-relative path globs) in
[`ignore.ts`](./ignore.ts) are the places the tool does not read at all — the deployable
apps, the platform packages only they consume, the tooling scripts and every JS file.
`--ignore` / `ignores` ADD globs to `IGNORE_PATHS`, `--ignore-dir` / `ignoreDirs` ADD names to
`IGNORE_DIRS`, and `--files` / `include` narrow what is checked within that scope. The same
constant is what `packages/eslint/base.js` puts into its global `ignores`, so a `pnpm lint`
run, the editor and a CLI run see the same files; the architecture yaml never carries the
scope.

## Aliases

The `aliases` block gives an import specifier a place in the repo — and the SAME
one function answers every other place the architecture names files, so a specifier
is never written twice and never resolved two different ways.

```yaml
# import-source → repo-relative path (for resolving imports in facts)
aliases:
  "@ui": packages/ui                 # a FOLDER: everything under it is the package
  "@tokens": packages/tokens/index.ts # an ENTRY FILE: the package still lives in its folder
```

One alias function answers four consumers, and nothing else reads `aliases`:

1. **the import resolver** — `facts.imports[].source` (`@ui/button` → `packages/ui/button.ts`);
2. **node `name`s and `children`** — a name that starts with `@` is an alias specifier:

   ```yaml
   - slug: ui
     name: "@ui"            # the node IS the package folder, wherever the alias points
     children: ["@tokens"]   # an aliased child names the other package's folder (or file)
   ```

3. **rule `where` / `ignore`** — a glob that starts with `@` is expanded:

   ```yaml
   - id: ui-apart
     ignore: ["@ui/**"]       # = packages/ui/**
   ```

4. **`location` filters** — every string inside a `location` subtree:

   ```yaml
   infer:
     - location: { path: { startsWith: "@ui/" } }   # = packages/ui/ (a prefix keeps its `/`)
   ```

A string that starts with `@` and names no alias is a **config error**, not silence:
without it the pattern would match nothing and the rule would quietly never fire.
A filter's OTHER strings are values, not places: `equals: "@angular/core"` stays as written.

### Where an alias subpath points

The value of an alias is a folder or an entry file. A subpath is read from there:

- **a package that publishes folders** (`@ui/button` with `"@ui": packages/ui`) is
  `packages/ui/button` — folder subpaths are folders, exactly as the path reads;
- **a package that publishes SUBPATHS** (`exports` in its `package.json`, like
  `@md-code/components/chip`) has no such folder. The subpath goes through the
  manifest: `exports["./chip"].types` names the build artifact
  (`./dist/types/atoms/Chip/index.d.ts`), and the SOURCE is the scanned file whose
  path ends with that artifact's tail (`atoms/Chip/index`) — `packages/components/atoms/Chip/index.tsx`.
  `typesVersions` is read the same way when `exports` has no answer, and a subpath
  the manifest does not describe falls back to the plain folder reading.

When a subpath's manifest entry exists but no scanned file mirrors it, the run says
so once ("the alias `…` points at `dist/…`, which no scanned file mirrors") instead
of silently resolving nothing.

A manifest's `exports` is only consulted when the run knows the scanned files, which
is the import resolver's case. Config-time consumers (nodes, rules, filters) are read
before the repo is scanned, so they get the folder reading — which is why a package
that publishes only subpaths is aliased to its FOLDER (`"@md-code/components": packages/components`).

## Placeholders

A `{…}` in a path pattern is a **capture**, and it is written IN the convention it
asks for — the convention is read off the name, so there is no list of known ones:

| write | matches |
| --- | --- |
| `{kebab-case}`, `{feature-name}` | `todo-list` (any `-`-joined lowercase name) |
| `{snake_case}` | `todo_list` |
| `{UPPER_CASE}` | `MAX_RETRIES` |
| `{FEATURE-NAME}` | `TODO-LIST` |
| `{camelCase}`, `{myCase}` | `todoList` |
| `{PascalCase}`, `{Name}` | `TodoList` |
| `{Mixed_Name}` (states no convention) | anything but `/` — it captures and enforces nothing |

A placeholder may share a segment with literal text, so a test file is declared
next to the code it tests: `{kebab-case}.spec.ts` matches `todo-list.spec.ts` and
not `todoList.spec.ts`; inside a segment, dots and other text are literal.

## Nodes

A **node** is a folder (or folder prefix) in the tree. Nodes reference each other by `slug`; the path of a node is its `parent`'s path + its `name`.

- `slug` — unique name, used as `parent` by children.
- `name` — the path segment. Placeholders capture path segments (e.g. `{kebab-case}` in `apps/backend/features/{kebab-case}`) and are available in reports. A name that starts with `@` is an **alias specifier** instead (`name: "@ui"`), and the node's path is the alias's place, not a segment under its parent. See **Placeholders** below and **Aliases** above.
- `parent` (optional) — the `slug` of the containing node. No `parent` = root.
- `closed` (optional, default `false`) — when `true`, a file directly inside must match one of its `children`; otherwise it gets the node's `report`.
- `report` (optional) — the finding for "file does not belong here".

- `children` (optional) — allowed names inside the node. Each entry is either:
  - a **string** — a name template (`{kebab-case}`, `*`, `?` work; a name without an extension is a folder, with an extension is a file, and a name may mix both — `{kebab-case}.spec.ts`);
  - an **object** — `{ name, forbidden?, required?, report? }`. `forbidden: true` names a shape that must **never** exist; `required: true` names a shape that must **always** exist.

`required` is what makes a folder an instance of the node. A node whose template matches a folder that lacks a required child is not that folder's node: the folder is reported as "not a `<node>`" (once per folder, not per file) and is otherwise treated as outside the architecture — no entity destinations are invented inside it. This is how a folder that merely *looks* like a feature is caught, with no per-folder rule to write.

A node with no `children` is **open on names** — a folder name it never declared cannot be
wrong — but its `entity:` list still closes KINDS. The list says what code may be declared in
the folder, so a FILE directly inside must be code of one of those kinds: a molecule found in
`atoms/` is reported by the `atoms` node, while a file whose content has no entity yet is left
to the entity checks. "This piece has no entity" and "this piece belongs elsewhere" are two
different findings, and only the second one is the node's. The deepest matching node wins.

A node carries **structure only**: `slug`, `name`, `parent`, `children`, `closed`, `report`, `entity`. Any other key is an error, not a silent no-op, so a YAML that still uses a retired key fails loudly instead of claiming a rule nobody enforces.

A child is a NAME (`actions`, `store.ts`, `{kebab-case}`) or a spec. The spec may
add what the child is FOR:

```yaml
children:
  - store.ts                                   # just a name
  - { name: actions, entity: action }            # this folder IS that code
  - { name: store.ts, entity: [storeModel, sharedTypes] }  # a file may be several entities
  - { node: backend-feature-actions, entity: action }      # borrow another node
  - name: actions                              # required: this folder is not the node without it
    required: true
    report: { message: "…", fix: "…" }
```

`entity:` on the node itself means the same for the whole node: `entity: sharedTypes`
on `packages/types` says every file there is that code — the "whole folder is a
entity" case, written once. **This is the only place a location is stated**:
the tree owns WHERE, an entity owns WHAT. Nothing else in the config names a
folder for an entity, and `entities[].where` is an error.

### An entity belongs to a piece of code, not to a file

`infer` runs over the declarations in a file — functions, methods, classes,
variables — and every one of them carries its own entity. One file may therefore
hold several entities at once: a `store.ts` is the store, the accessors that hand
it out and the views beside it; a `settings.ts` is a view (`getHost`) next to an
action (`setHost`). `entity: [a, b]` on a node says which entities may be declared in
that folder, and a finding always names the PIECE it judges (`setHost` is an
action) together with the relation it broke.

A piece no entity describes is granted nothing: every relation it makes is
refused, and the finding says so by naming that piece. A piece that reaches
nothing is not asked — silence there is the absence of a question, not
permission.

The FORM of a declaration is part of what it is, and it can be the whole difference between two
entities. A function that is DECLARED and named — `function f() {}`, a method, or an arrow bound
to a name by a variable declaration (`const f = () => …`) — is one entity (`pureFunction` in
this repo); the same arrow handed over as a VALUE — a JSX attribute (`onClick={() => …}`), an
argument (`list.map((x) => …)`), a property of an object literal, a closure RETURNED from a
function — is another (`handler`). They are not two layers of one thing: the first is code you
can call by name, the second exists only where it was passed to. `entities:` is a list in
priority order, so the value-shaped entity is asked FIRST — written the other way round, every
inline callback would also be a "declared named function" and the distinction would never fire.

A CLASS is a declaration of its own kind: `class ReportedError extends Error` names
itself, holds its members and is constructed by whoever needs it — the file around
it is not the subject, exactly as a function is not. A class EXPRESSION counts when
a NAME is bound to it (`const X = class Y {…}`); an anonymous `class {…}` handed to
a call is that call's argument, the same reading `handler` gets. (`class` in this
repo.)

#### …and `imports`/`exports` belong to the FILE: the module is a subject too

The `imports` and `exports` of a file describe the MODULE — the file as a whole —
and never a declaration inside it. A `const` that happens to live beside
`createRoot(node).render(<ThemeProvider …>)` is a `constant`, not the mount; a
comment inside a barrel is a comment, not a barrel. Classification therefore asks
two questions, in this order:

1. every candidate is asked about ITSELF (`pieceOnly`): its `kind`, `name`,
   `calls`, `lines`, `location` — never its file's `imports` or `exports`;
2. the FILE is asked about itself: the same `infer` list, first match wins, run
   over the file's facts (`kind.own.is === "SourceFile"`, `location`,
   `imports`/`exports`). The match is the module's entity and joins the file's
   `present` once, beside whatever the pieces got.

So an `imports` filter in `infer` describes the MODULE. A repo that wants a PIECE
judged by what its file brings in says so explicitly —
`{ file: { imports: { any: { source: { equals: "vscode" } } } } }` — which reads the
candidate's own `file` fact and is how "host adapter, not a helper" is written. The
implicit key is the module's; the explicit `file.<key>` is the opt-in.

A module entity is not a piece: it has no `name` and no `lines`, and no finding
ever names it. It speaks for what no declaration owns — an `export * from`, an
entry's `createRoot(…)` — and that is the rule every relation already followed at
module scope: `sourceEntitiesOf` lets such a relation stand when ANY entity present
in the file allows it.

Two consequences worth knowing. `barrel` is a property of a FILE (`index.*` whose
every export is a RE-EXPORT — by name, by namespace, wholesale, or a
`export default <identifier>` that hands on a binding it imported — and which
declares nothing of its own), so it is present exactly once per barrel — and a
comment can never match it, because comments are candidates but have no facts of a
barrel. A default that DECLARES a value here (`export default {}`, `export default
formValues`) is the module's own code, not a surface: it is not a barrel. An ENTRY
POINT is the module subject on the other side of the same coin: `bin/utils-uniqueness.ts`
imports what the package offers and calls it at the top level, declaring nothing, so
there is no piece for an entity to describe and the MODULE is the entity (`entry` in
this repo). A file that declares anything at all — a binding, a function, a class, a
type — is not an entry.
`themeProvider` is then the module that brings the provider in AND the component
that RENDERS it (`<ThemeProvider>`, `<ThemeProviderWrapper>`, whatever specifier it
came from), while the `node`/`data` constants of the same entry file keep their
own form.

### `where` — one mechanism, used everywhere

A node is STRUCTURE only: paths, allowed children, `closed`, and which entity its
code is. An entity carries no location at all — it says WHAT code is; the node
that holds it says WHERE:

```yaml
nodes:
  - slug: feature-actions
    name: actions
    parent: "{kebab-case}"
    entity: action                                     # WHERE that code lives

entities:
- slug: action
  infer: [{ location: { node: feature-actions } }]   # WHAT it is
  report: { message: "…", fix: "…" }                 # said when it is misplaced

  actions:                                           # WHAT MAY BE DONE WITH IT
    import:
      where: [storeModel]                            # who may import it
    usage:
      where: [action, orchestrator]                  # who may call it
      scopeAccess:                                  # …reaching it without an import
        - { kind: function, segments: [getRoot] }   # getRoot(self).x
        - { kind: object, segments: [self, root] }  # self.root.x
        - { kind: method, segments: [parent, get] } # parent.get("n").x
    mutation:
      where: [action]                                # who may write it
```

- `actions` is an open map: the key IS the action name (`import`,
  `export`, `call`, `mutate`, `read`, … or your own). Declaration is not
  an action here — it is the entity-level `where`. The rule does not
  enumerate them — for each kind it asks the fact layer which source→target
  edges exist, finds the target's entity, and applies that action's `where`.
  A declared action nobody can verify is reported, never silently ignored.
- `where` is the ONE way to say who/where — the same mechanism rules use
  for their `where` / `ignore` (`entities/location/where.ts`, imported by both, given the
  same facts): a list of entities (`{ entity: x }`), nodes (`{ node: y }`) or filters
  (`{ entity: x, same: true }` = same node instance). Paths themselves live in
  `nodes`, so a `where` never restates a folder. The same entry means the same
  thing in both places — action and rule gate — because it is literally
  the same matcher:

  An entry may add `via: import`: this actor *holds* the target from an import
  instead of reaching it through the object tree (a controller calls
  `getStore().file.readFile()`, an action walks `getRoot(state)`), so the
  target's `scopeAccess` chains are not its way in — and the picture stops
  claiming they are.

  ```yaml
  # action: may this entity's code be IMPORTED / CALLED / WRITTEN by…
  actions:
    mutation: { where: [{ entity: action }, { entity: orchestrator, same: true }] }
  # rule: does this rule apply to this file — same syntax, same facts
  rules:
    - id: store-size
      where: [{ entity: storeModel }]        # an entity reference
      infer: [{ lines: { gt: 400 } }]      # the SAME key an entity uses
  ```

  There is no "action kind" list to learn: an action is checked against the
  fact class of the same name, and any other name can name its fact class with
  `of:` — `emit: { of: call }`, `subscribe: { of: call }`. An event-driven
  design gets its own vocabulary with no engine change.
- `scopeAccess` lists the chain roots through which the entity's code is reached
  without an import, with the SHAPE of the root spelled out: `function`
  (`getRoot(self).x`), `object` (`self.root.x`, `global.x`), `method`
  (`parent.get("n").x`). Two optional keys name a door that is not a spelling of
  the root:
  - `type` — the door IS a TYPE, and it is the PARAMETER'S TYPE that makes the
    function one, never the name it is spelled with:
    `{ scope: function, type: styled-components.DefaultTheme }` is
    `${(value: DefaultTheme) => value.colors.section}`, and
    `${({ theme }) => theme.colors.section}` is the same door. The value is
    `module.Type` — a bare `DefaultTheme` is an error, because two packages may
    each declare one. An entry with a `type` needs no `segments`: the parameter is
    the root.
  - `entity` — the door belongs to code of these entities only:
    `{ scope: function, entity: [atom, molecule, section], segments: [useTheme] }`
    is the hook inside a component, not inside a helper. An entry with an `entity`
    still spells its `segments`.
- An entity has **no home of its own**. Where its code may be declared is stated by
  the tree — `entity:` on a node, or `entity:` on a node child. Code of the entity
  declared outside every such place is reported with the place it belongs. A
  entity nobody gives a home may live anywhere the tree allows, so its misplacement
  is never reported (and its card in the overview says so).
- An action carries exactly `where`, `of` and `scopeAccess`. Anything else
  (`byName`, `report`, `allowedFrom` …) is an error rather than a rule the
  config believes it declared, and so is `of:` naming a relation the fact layer
  cannot produce (`import` / `export` / `call` / `mutate` / `read` / `typeImport`).

## Code entities

A **candidate** is any function-like node (declaration, expression, arrow, method, accessor), any **class**, or a variable declaration. A class is a candidate so a decorator/DI design is describable without engine support: its facts carry `kind.decorators`, `extends`, `implements`, `members` (each with its own decorators) and `constructorParams`. Nothing in the engine knows what `Component`, `Injectable` or `NgModule` mean — the YAML does.

`.vue` / `.svelte` single-file components are parsed too: only the `<script>` block is handed to the parser and every other line is blanked, so reported line numbers still match the file in the editor. For each candidate the plugin collects raw facts (below) and assigns the **first** entity (in YAML declaration order) whose `infer` filter matches.

- `infer` — an AND-list of filters on the candidate's facts. An entity without `infer` is never inferred. An entry may be a bare STRING naming another entity: `infer: [action, { lines: { gt: 5 } }]` means "code that is an action AND longer than 5 lines" — entities compose without any extra keyword. Filters may nest `and` / `or` / `xor` / `not` to any depth, so an entity can describe a shape as precisely as needed:

  ```yaml
  infer:
    - and:
        - kind: { own: { is: { equals: ArrowFunction } } }
        - or:
            - calls: { any: { targetEntity: { equals: action } } }
            - kind: { descendants: { any: { is: { equals: AwaitExpression } } } }
        - not:
            calls: { any: { targetEntity: { equals: pureFunction } } }
  ```
- `where` (optional) — the entity's HOME: where its code may be declared. Omitted = the `location` filters of `infer` (the common case, written once). Code of the entity declared outside every home is reported with the place it belongs.
- `actions` (optional) — an open map of what may be done with code of this entity and by whom: `import`, `export`, `call`, `mutate`, `read`, `typeImport`, or any name with `of:`. Each entry is `{ where, of?, scopeAccess? }`.

### Before writing a rule: an entity and a node

Most architecture laws are not rules. They are answers to two questions the tree and the entities already ask:

- **"What is this piece?"** is an entity. Write it once, by facts (`infer`), and the order of the `entities` list states which kind wins when several match.
- **"Where does this kind live?"** is a node with an `entity:` on it (or on one of its children). A piece declared anywhere else is reported with the home it belongs to — the finding, the destination and the fix come for free.
- **"Who may use whom?"** is an `actions.import` list. It is also the picture: a box that imports nothing but its own kind is a leaf, a box that imports the leaf is the layer above it.
- **"How is it reached without an import?"** is `scopeAccess`. The pattern of a store reached through `getStore()` / `getRoot()`: data a component is *given* (a theme, a store, a locale) is never imported by the code that renders with it — the entity's `actions.import` lists only the places that mount the provider and pass the object in, and the `read` action's `scopeAccess` names the way in for everyone else (`useTheme()` inside a component, the styled block's callback recognised by its parameter's TYPE). An import below those places is then not a new rule to write: it is a relation the action refuses, and the finding names both the refusing list and the chains.
- **"Who is the consumer — a folder or a kind of code?"** An action's `where` names entities and nodes, never a path. `apps/**`, `packages/*/report/**`, `src/main.tsx` spell a place; the place will move, the law will not. TypeScript is silent about an import from a "wrong" folder — that silence is exactly what the architecture states. So the consumer gets a name first: the code that mounts `<ThemeProvider theme={…}>` is a `themeProvider` entity (as the root store is a `rootStore`), an application's entry is an entity or a node, and the action lists `{ entity: themeProvider }`. Moving `report/` or `native/` then changes the tree — one `parent:` line — and no action.

  ```yaml
  entities:
    - slug: theme                      # data a component is GIVEN: never imported by the code that renders
      infer: [{ kind: { initializer: { origin: { equals: defineTheme } } } }]
      actions:
        import: { where: [{ entity: theme }, { entity: themeProvider }, { entity: testCode }] }
        read:
          where: [{ entity: atom }, { entity: molecule }, { entity: organism }]
          scopeAccess:
            - { scope: function, type: styled-components.DefaultTheme }   # ({ theme }) => theme.colors.x
            - { scope: function, entity: [atom, molecule, organism], segments: [useTheme] }  # useTheme().colors.x
    - slug: themeProvider                 # the one place a theme is imported and passed in
      # the mount is a COMPONENT that renders the provider — the import-source
      # specifier decides nothing — or the MODULE that imports it (a file's
      # `imports` are the module's facts); judged where the NAME is declared
      # (`declaring:`), so the theme package's barrel is the same import
      infer:
        - or:
            - framework:                 # the COMPONENT that RENDERS it
                component: { equals: true }
                jsx: { any: { tag: { in: [ThemeProvider, ThemeProviderWrapper] } } }
            - imports:                   # …or the MODULE that imports it
                any:
                  source: { in: [styled-components, styled-components/native] }
                  imported: { any: { equals: ThemeProvider } }
        # …plus the two branches of this repository: `declaring: { equals:
        # packages/styles/ThemeProviderWrapper.tsx }`, and `framework.links` for
        # the wrapper rendered under another name.
    # …a token table (colors, zIndexes) is a theme's private table: imported by
    # `theme` alone, reached by everything else as `theme.colors.x`.
  ```
  A component that imports a theme is then not a new rule: it is a relation the action refuses, and the finding lists the places that may import and the chains a component uses instead. `props.theme` is NOT one of the chains: a component that receives the palette as a prop relays it through its signature and cannot be used outside a provider that passes it.

  **The edge of the relation: a library import has no target in the tree.** A
  component that imports `ThemeProvider` from `styled-components` names no file the
  architecture can point at — the edge is external, and the relation engine judges
  only edges that land on the repository's own code. A law about a library symbol
  is therefore a rule over the `imports` file fact, not an action:
  `no-theme-mount-in-a-component` is the one this repository writes. `imported` is
  matched, not `named` — `import { ThemeProvider as TP }` renames the binding,
  never the symbol.

A rule is for the rest: a value that must not be typed, a file that must not grow, a name that must not repeat. A rule that only says "this kind of code sits in that folder" or "this kind may not import that kind" duplicates what the entities and the nodes say — and unlike them it cannot be read off the tree.

The shape, in names that are not any project's:

```yaml
entities:
  # Asked first: the composition layer is also "a component that renders components".
  - slug: organism
    infer: [{ framework: { component: { equals: true } } }, { location: { node: screens } }]
    actions: { import: { where: [{ entity: organism }, { entity: screen }] } }
  - slug: molecule
    infer: [{ framework: { component: { equals: true } } }, { framework: { links: { any: { module: { isSet: true } } } }]
    actions: { import: { where: [{ entity: molecule }, { entity: organism }] } }
  - slug: atom
    infer: [{ framework: { component: { equals: true } } }, { not: { framework: { links: { any: { module: { isSet: true } } } } } }]
    actions: { import: { where: [{ entity: atom }, { entity: molecule }, { entity: organism }] } }

nodes:
  - slug: ui
    name: ui
    parent: packages
    children:
      - { name: atoms, entity: [atom, sharedTypes] }
      - { name: molecules, entity: [molecule, sharedTypes] }
      - screens
  - slug: screens
    name: screens
    parent: ui
    entity: [organism, handler, state]
```

An atom found under `molecules/` is a finding that names `atoms/`; a molecule that imports an organism is a finding with the exact import; nothing else had to be written. The same two lists, read from the other end, are the dependency graph of the overview: what imports what, and what nothing imports.

## Rules

An **rule** is a per-file rule. Fields:

- `id` — unique name.
- `where` (optional) — the SAME `where` the code entities use: globs (with the placeholders below), `{ node: slug }`, `{ entity: slug }` (a bare string naming an entity works too), or a filter over the file facts (`{ imports: { any: … } }`). Empty/omitted = all files.
- `ignore` (optional) — the same, inverted: the rule does not apply there.
- `when` (optional) — a gate: a plain filter over the file facts (the same filter language as `rule`/`must`, run through the shared `matches` engine). The file facts include `entities` (the flat list of entity names present) and `candidates` (the entity-enriched candidate facts, each carrying `entity`, `parentEntity`, and `calls[].targetEntity`). Example: `when: { entities: { any: { equals: orchestrator } } }` gates on "an orchestrator is present"; `when: { candidates: { any: { entity: { equals: pureFunction }, parentEntity: { equals: orchestrator } } } }` gates on "a pure function nested in an orchestrator". Omitted = no gate.
- `infer` (optional) — list of filters; a finding when a filter **matches** the file facts. **The same key and the same filter language as an entity's `infer`** — only what a match means differs: in an entity it says "this code IS that entity", here it says "this file breaks the rule". The filter is asked of the **file** first; when the file answers, the finding is about the file. When it does not, the SAME filter is asked of every **candidate** in that file, and the matching candidate supplies the `{what}` / line of the finding. There is no list of "which facts exist where" — the facts answer for themselves. The report can name the offending values (`{violations}`): for a top-level field written as `{ every: <sub> }` (also behind a `not:`), the items of that fact's list that fail it.
- That is the ONLY check. "This must be true" is the same filter under `not:` — the language already has `and`/`or`/`xor`/`not` at any depth, so a second key would be a second way to say one thing.
- `dedupeBy` (optional) — WHERE the findings are counted, written with the same `where` entries the entities use: `[{ node: backend-feature }]` reports once per feature folder, a glob once per matched folder, a filter once per the file's own folder. File-level findings are then reported once per distinct place across the run, so a per-folder rule fires once per folder instead of once per file.
- `report` (optional) — the finding text. A rule with a `report` and no checks of its own is its own finding (it applies to every matching file).
- `children` (optional) — nested rules, evaluated with the same file facts.

Old keys fail with the name to use instead: `except` → `ignore`, `forbid`/`rule` → `infer`, `assert` → `infer`, `must` → `infer: [{ not: … }]`. None of them had a meaning of its own: `assert` was `infer` with the offending values named, `must` was the same filter read backwards.

Not every law is a shape of code. One is worth spelling out, because it is the only thing this
repo states about a file's SCOPE: **at module scope there are only constants.** A `let`/`var`
bound at module level is a store that outlives every call and hides its writers from the reader;
bound inside a function or a block it is ordinary local work and no business of the architecture.
That is a rule and not an entity — no piece becomes "the thing", so there is nothing to
classify — and it is written over two facts the engine already has:

```yaml
- id: no-hidden-store
  infer:
    - and:
        - mutable: { equals: true }
        - kind: { ancestors: { none: { is: { in: [Block, CaseClause, ModuleBlock, …] } } } }
```

`mutable` is true for a declaration in a `let`/`var` list, and `kind.ancestors` says what the
declaration sits inside — no ancestor that opens a scope means module scope. A function's own
`let` has the `Block` (or the declaration) above it and is never asked. The same two facts are
what the unclassified-piece report uses: code the rule owns is code the entity checks do not
accuse of having no entity, so one law produces one finding.

## The filter engine

Every `infer` / `where`-by filter uses one grammar ([entities/queries.ts](entities/queries.ts)). A filter is:

- an **object of entries** — AND of all entries;
- a **list of filters** — AND of all sub-filters;
- `null` / omitted — always passes.

Each entry is either an **operator** or a **field** of the item — one field at a time, on every fact:
`{ name: { equals: "x" } }` → `item.name` must pass it; `{ kind: { own: { is: { in: […] } } } }` → `item.kind.own.is` must. There is no shorthand for a structured fact.

Scalar operators: `equals`, `not`, `lt`, `lte`, `gt`, `gte`, `in`, `notIn`, `contains`, `startsWith`, `endsWith`, `isSet`, `setEquals`, `matches`.

List operators (list values only; a missing/non-list field simply fails the filter): `length`, `every`, `any`, `none`, `where` (`{ filter, by }` — narrows the list, then applies `by`).

Composition: `or` — a list of filters; passes when **any** sub-filter passes.

`$`-prefixed values reference another fact in scope: `{ equals: "$name" }` compares the field to the candidate's own `name`.

## Facts

A relation is a **runtime** dependency: `import type` is not one (nothing is bound at runtime), so an adapter may name a type of the code it must not import. Type-only imports are a relation of their own — `typeImport` — so a project can allow one and forbid the other: `import` says "this code runs against that file", `typeImport` says "this code names a shape from it".

**File facts** (the target of file-level rule filters): `lines` (the file's lines, as **one array** — `lines[0]` is the first, `lines.length` the count), `imports` (one list for every way a module is brought in: `[{form, source, resolved, typeOnly, named, defaultName?, namespaceName?, line, piece}]` — `form` is `statement` / `require` / `dynamic`, `named` carries local binding names, `resolved` is the repo-relative path after alias expansion, `piece` names the function a `require` sits in), `exports` (one list for every way code leaves the module: `[{form, named, from, source, name, line, piece}]` — `form` is `named` / `namespace` / `star` / `default` / `equals` / `commonjs`), `location` (WHERE the file is — the one place fact: `location.path`, `location.dir`, `location.fileName`, `location.files` — the folder's own files, so the count is `{ location: { files: { length: { gt: 7 } } } }`), `kind` (the file's own node and every node below it — see the `kind` fact), `candidates` (the function-like / variable-declaration facts, each entity-enriched), `entities` (the flat list of entity names present).

**The `kind` fact** — one shape for every structural question about a node, so a rule never needs a second vocabulary. `kind` holds six facets, and every facet answers with the SAME descriptor `{ is: <ts-morph kind>, …extras }`:

| facet | is |
| --- | --- |
| `own` | the node itself |
| `parent` | its syntax parent (may be a `Block` or a `VariableStatement` — syntax, not meaning) |
| `ancestors` | every enclosing node up to the file |
| `children` | its direct children |
| `siblings` | its siblings |
| `descendants` | everything below it, flat (`depth: 0` = a direct child; extras: `snippet`, `nested`, `type` on `as` expressions, `members` on object literals) |
| `initializer` | for a declaration, the value it is initialised with: `{ is, origin, members }` (`origin` is the leftmost identifier chain: `t.model` in `t.model({…})`, and `is` is `CallExpression`) |

Every facet is the same descriptor — `{ is, name, line }` plus what that node has on top — and they all take the same filters — `{ is: { equals: "ClassDeclaration" } }`, `{ is: { in: [...] } }`, a nested filter, everything in `entities/queries.js`. A structured fact is always addressed through its fields — `kind: { own: { is: { in: [...] } } }`, `kind: { parent: { is: { notIn: [...] } } }` — so `kind` never looks different from any other fact. Because the facets are one list of node descriptors, `kind.initializer` is NOT a separate concept: it is the same descriptor, one level down.

**Candidate facts** (one entry per function-like node / class / variable declaration) — a piece of code is described with four things and nothing else:

| fact | what it holds |
| --- | --- |
| `location` | where it IS: `location.path` (the file) and `location.piece` (the piece it is nested in — `null` = module scope). `{ location: { piece: { isNull: true } } }` reads "at module scope", and `{ location: { node: … } }` matches the path |
| `lines` | the lines it spans, as ONE array: start, everything inside, end (`lines[0]`, `lines.length`) |
| `parameters` | `[{ name, type, typeFile }]` — `typeFile` is the file that declares the parameter's type, resolved by the checker |
| `calls` | `[{ kind, origin, action, module, target, forwardsAllParams, targetEntity }]` — running somebody's code |
| `assignments` | `[{ line, target, method, value, via, module, onThis, type, param, local, relation }]` — every write, in one fact. `via` is `assign` / `call` / `delete` / `freeze` / `seal`; `value` is the root identifier written into; `module` is the other module whose value it is; `onThis` marks `this.x`; `type` is the file declaring the written value's type; `param` says the root is one of this function's parameters. `relation` is the ONE classification of the write — `mutate` (somebody else's value), `assign` (a value that was handed in or is declared in the repo) or `null` (the piece's own local, which no entity has a say in) |
| `returns` | `[{kind, exprKind, origin, members}]` — the value it yields |
| `kind` | what it is, what is around/below it, and how it is SPELLED: `own` / `parent` / `ancestors` / `children` / `siblings` / `descendants`, plus `modifiers` (`["export", "abstract", "const"]` — the words as written, for every kind of declaration), `decorators` (`[{ name, full, line }]`), `assertion` (`as const` / `satisfies X`) and `disposable` (`using`) |
| `name`, `kind`, `entity` | what it is CALLED, what it IS, and the entity it got |

Plus, for a declaration: `exported` (is it written with `export`), `mutable` (may the binding be reassigned — `let`/`var`), `extends`, `implements`, `members`, `constructorParams` for classes, `references` / `implementations` (the checker's answer, not the tree's), and `file` (the facts of the file it lives in).

**`imports` and `exports` are the FILE's — a piece never answers with them.** Those two facts belong to the file as a whole, so an `imports` filter describes the MODULE: `{ imports: { any: { source: { equals: "styled-components" } } } }` in an entity's `infer` says "the file that brings the provider in", and classification asks it of the file, never of the `const` beside the render (`code-entities/classify.ts`). A candidate still carries its file as `file`, so a PIECE can be judged by what its file brings in — explicitly: `{ file: { imports: { any: { source: { equals: "vscode" } } } } }` is "this function depends on the IDE API, so it is a host adapter, not a helper". That spelling reads the candidate's own `file` fact directly and is the only form a piece answers with. Everything else (`kind`, `name`, `calls`, …) is the piece's own either way. The PLACE question is the same for both subjects: a candidate is judged at its file's `location`.

**A name is judged where it is DECLARED, not at the module that passes it on.** `import { codeEditor } from "@md/styles"` names `packages/styles/index.ts`, but the file that declares `codeEditor` is `packages/styles/themes/editor.ts` — and that is the file a relation is about. So every import and re-export fact carries the answer:

- `imports[].imported` — the names as the target module writes them (`import { X as Y }` gives `X`: an alias renames the binding, never the symbol);
- `imports[].declaring` / `exports[].declaring` — one entry per name, the file that DECLARES it, or `null` when the chain does not answer;
- `exports[].original` — the name before `as`.

The chain (`entities/ast/export-chain.ts`) follows `exports[].from` hop by hop, through aliases, exactly as `imports[].resolved` is resolved. It stops at a CYCLE and at the budget `barrelDepth` (the rule option, the CLI's `--barrel-depth`, 8 unless one is given — a TOOL setting: where a name is judged is the law, not a per-repo knob) — both answer `null`, and the edge then stays on the module file, which is what every relation did before the chain existed.

An import edge is SPLIT by declaring file: one edge per file a name came from, carrying the names that came from it, and the module edge remains only for the names that stayed or never resolved. So a filter may say what a barrel is for:

```yaml
infer:
  - imports:
      any:
        declaring: { any: { startsWith: "packages/styles/themes/" } }   # a theme really came along
```

`imports[].declaring` is also what lets `themeProvider` be recognised through the theme package's barrel (`declaring: { any: { equals: packages/styles/ThemeProviderWrapper.tsx } }`), not only by the library specifier.

**The `framework` namespace** holds every fact a reader that is NOT the TypeScript AST contributes — the component readings (`framework.jsx`, `framework.props`, `framework.forwarded`, `framework.handler`, `framework.links`, `framework.component`, `framework.id`), the style readings (`framework.css`, `framework.tailwind`) and the test reading (`framework.test`). One namespace, one branch per reader; the chapter [Facets — one namespace, several readers](#facets--one-namespace-several-readers) is the whole of it.

`framework.links` is what the component readers put there: one entry per component a piece RENDERS — `{ name, module }`, where `module` is the file that declares the rendered component and `null` means "this same file". It is the composition graph: `entities/ast/depth.ts` walks it to build the call-depth chain (how deep a piece sits inside other pieces), entity infer reads it (`{ framework: { links: { any: { module: { isSet: true } } } } }` — "it renders an imported component, so it is a molecule, not an atom"), and the report draws it. Without an import map — a walk that was handed no `importMap` — the list is EMPTY, never guessed.

**One walk over one file.** Loading the syntax, collecting the candidates, attaching the readers' facts (`framework.*` — the component, style and test readings — and the depth chain), reading the file's facts and classifying them is a single function — `code-entities/walk.ts` `walkFile(file)` — and its one context names everything a consumer may say: `rel`, `arch`, `repoRoot`, `repoFiles`, `aliases`, `project`, `sf`, `text` (the editor's buffer), `usage` (the checker facts), `record` (keep template positions, register no capability) and `depth`. The CLI pipeline, the editor/ESLint project index and the report's entity cards call it and nothing else: the order of the steps is the engine's, so the same file classifies the same way everywhere. (Before, each of the three assembled the steps by hand — which is how the cards came to classify a molecule as an atom: they never handed the framework facet an import map.)

Everything a piece DOES is a **relation** (`entities/kinds.js`), and the eight relations are the whole vocabulary: `import`, `export`, `declare`, `call`, `mutate`, `assign`, `read`, `typeImport`. There is no second way to say "it writes" or "it is exported".

A call's `target` is a **location**, the same interface `allowedFrom` uses: `{ path, name }`, where `path` is the module the callee was imported from (only bare-identifier calls carry one — `store.doX()` names a member, not an imported symbol). So a call destination is addressed exactly like anything else in the architecture:

```yaml
# "a function that calls something living in the actions node"
infer:
  - calls:
      any:
        target:
          location: { node: backend-feature-actions }
```

`targetEntity` is the same question answered in entity vocabulary: the entity whose home covers the target's location — the `entity:` a node declares for that path. An ambiguous location yields `null` — the engine never guesses.

`nested` is set on function-like / loop descendants: `true` when nested inside another function-like node. A descendant is the same descriptor as every other `kind` facet, one level deeper (`depth`).

## Facets — one namespace, several readers

The engine knows TypeScript. It does not know React, Vue, Angular, styled-components, Tailwind or Vitest — and it must not: a project that uses none of them pays nothing, and a project that uses two gets both readings of the same file without a second mode, a second config or a second pass. A **facet** is the module that knows: a reader of the same AST that says what its own world calls the things it sees.

Every one of them writes into the SAME place. A candidate carries ONE namespace for facts that are not the AST's own — `framework` — and a reader owns a branch of it:

| branch | written by | answers |
| --- | --- | --- |
| `framework.id` | the component readers (`react`, `vue`, `angular`) and the test reader | whose reading this is: `react` / `vue` / `angular` / `test` |
| `framework.component`, `framework.props`, `framework.forwarded`, `framework.jsx`, `framework.handler` | the component readers | what the piece renders and hands down |
| `framework.links` | the component readers | the components it renders (`{ name, module }`) — the composition graph |
| `framework.css.templates` | the style facet (`css/`) | the CSS a tagged template holds |
| `framework.tailwind.classes` | the style facet (`css/`) | the class list a class attribute holds, each class already read as a utility |
| `framework.test` | the test reader (`frameworks/test/`) | which runner the file was written for, and what it declares |

A rule therefore names the reading, never the reader: `framework.css.templates`, `framework.tailwind.classes`, `framework.test.runner`. There is no second facade beside `framework` — not `css` on the candidate, not `test` at the top, not `framework2`. A fact that is not the AST's is reachable at exactly one path, so a filter written once keeps working when the reader behind it changes.

### The registry — `frameworks/index.ts`

A framework module lives in `frameworks/<id>/index.ts` and exports a `FrameworkFacet`:

```ts
interface FrameworkFacet {
	id: string;                                    // the word `framework.id` carries
	applies(ctx: FacetContext): boolean;           // the cheap gate: read the path / the text
	enrich(candidates: Candidate[], ctx: FacetContext): Candidate[];
	classAttributes?: string[];                    // `className`, `class` — the words a class list is written into
}
```

`REGISTRY` is the list — `react`, `vue`, `angular`, `test` — and adding a framework is one module plus one entry, with no change to the engine, to the pipeline or to the report. `applies` is asked first and answers from the path or the text (`/\.(tsx|jsx)$/` or a JSX tag for `react`); only a file that applies is enriched, so a `.ts` helper pays one predicate.

**`classAttributes` is the reason the style facet can stay framework-blind.** A class list is written into `className` in React and `class` in a template; the css facet does not spell either word — it asks the registry for the union and reads the attribute the reader named. The vocabulary stays with the framework that owns it.

**The style facet is deliberately NOT in the registry.** `css/` reads structure, not a framework — a tagged template is a tagged template in a `.ts`, a `.tsx` or a `.vue` file — so it is a facet in the sense that matters (a separate reader writing into `framework.*`) without being a module the registry dispatches to: no `applies` gate could narrow it, and it must run for every file it can read. It writes `framework.css` / `framework.tailwind` and never `framework.id`: a file is `react` because a component reader said so, not because it holds CSS.

### `framework.css` and `framework.tailwind` — the style reading

A template becomes a fact when its SUBSTITUTED text reads as CSS — `${…}` is replaced by blanks and the result goes through the CSS grammar (`css/syntax/css/gate.ts`), so SQL, JSON and prose in a tagged template stay unread whatever the tag is called. The one exception is a body with NO text left: `` css`${({ $fullWidth }) => ($fullWidth ? "width: 100%" : "")}` `` substitutes to blanks, which gives the grammar nothing to recognise, yet is a style block all the same (its declarations live inside the interpolation). For that case only, and only when the tag is a styled-components word (`css`, `styled`, `styled.*`, `keyframes`, `createGlobalStyle`, `injectGlobal`), the tag decides — see `css/syntax/styled/tags.ts`. A `css`-tagged sentence is still a sentence; a blank `styled.div` is still a style block.

| fact | holds |
| --- | --- |
| `framework.css.templates[]` | `tag`, `line`, `startLine`, `comment` (the doc above the declaration), `declarations[]`, `rules[]`, `literals[]`, `vars[]`, `exprs[]` — the whole document reading, plus the blank's index back to the expression it quoted |
| `framework.tailwind.classes[]` | one entry per class token: `raw`, `variants`, `utility`, `base`, `value`, `arbitrary`, `negative`, `known` (`true` / `false` / `null` when this class list cannot be judged), `properties`, `line` |

`known` is the Tailwind engine's answer to "is this a utility this project's config knows", so the fact a rule reads is `{ framework: { tailwind: { classes: { any: { known: { equals: true } } } } } }` — "a second styling system is in use here" — and the rule above it needs no vocabulary of its own.

### `framework.test` — the test reading

A test file is a file that imports a test API from a module that RUNS it, or calls one:

| fact | holds |
| --- | --- |
| `framework.test.runner` | `vitest` (`import { it } from "vitest"`) or `jest` (`from "@jest/globals"`), `null` when nobody was imported |
| `framework.test.cases` | `it` / `test` calls (`it.each([...])(…)` is ONE case) |
| `framework.test.asserts` | `expect` calls |
| `framework.test.hooks` | the hooks the file installs, by name (`beforeEach`, …) |
| `framework.test.snapshots` | `toMatchSnapshot` / `toMatchInlineSnapshot` — counted as assertions too |
| `framework.test.mocks` | `vi.*` / `jest.*` mock calls |

**A TYPE-only import is a TypeScript reading, not a test.** `import type { Mock } from "vitest"` binds nothing at runtime, so the file is not a test file however the type is used; `import { type Mock, describe } from "vitest"` IS one, because a value came along. That is the same rule the engine applies to `import` vs `typeImport`, spelled once in the reader (`hasValueBinding`).

The facts are the FILE's — a test file is a test file in every piece it declares, the way the vue and angular gates attach their base to every candidate — which is what lets an entity be defined on what a file DOES instead of where it lives:

```yaml
# architecture.yaml — a test file is test code because a runner was read,
# not because it sits in a `tests/` folder
- slug: testCode
  infer:
    - framework: { test: { runner: { isSet: true } } }
    - framework: { test: { cases: { gt: 0 } } }
    - framework: { test: { asserts: { gt: 0 } } }
    - location: { path: { matches: "**/*.test.ts*" } }
```

The location branches stay — a fixture under `tests/` is test code whether or not it calls anything — but they are no longer the only way in.

### One candidate, several readers

A `.tsx` test renders components AND runs tests, so two readers write the same candidate. They do not fight: `attach()` (`frameworks/facet.ts`) MERGES into `framework`, never replaces it, so the react reading keeps `jsx`/`props` and the test reading sits beside it as `framework.test`. `framework.id` names the file's reading deterministically — the component readers run before the test reader, so a component reading wins, and the test reader writes `test` only where nobody else spoke.

**A reader that throws is isolated, and reported once.** `applies` and `enrich` are each wrapped, so a broken facet cannot take a file's analysis down with it: the file keeps every other fact it had, and the run prints one notice — `test facts are incomplete for a/card.tsx: <reason>` — instead of a stack trace per file. A reader is a guest: it may add facts and may fail, but it may never edit the AST facts or hide a file from the rules.

### The rules are the point

None of this is metadata for its own sake: the facts exist so an architecture can be stated in them. The same namespace answers all three kinds of question —

```yaml
# "a style block that is not documented" — the style reading
- candidates: { any: { framework: { css: { templates: { any: { comment: { isNull: true } } } } } } }

# "a colour written as a literal instead of a token" — the style reading
- framework: { css: { templates: { any: { literals: { any: { kind: { in: [dimension, hash, number] } } } } } } }

# "a test that pins no output" — the test reading (both lines in one mapping = AND)
- framework:
    test:
      cases: { gt: 0 }
      snapshots: { equals: 0 }

# "a legacy styling system in a styled-components repo" — the Tailwind reading
- framework: { tailwind: { classes: { any: { known: { equals: true } } } } }
```

## Report

`report` is `null`, a string, or `{ message, fix }`. Both fields support multiline Markdown. `{name}` placeholders are substituted: path vars (`{file}`, `{basename}`, `{dir}`), every scalar of `location` (`{fileName}`, `{files}`), captures from `where` / node names, and match context (`{what}` — the matched candidate's name, `{snippet}`, `{lines}`, `{files}` — an array fact reports its length, …).

### What a finding says

A finding is written for someone who has to ACT on it, so it carries the same
information the graph does — never a choice between two half-answers:

| Part | What it names |
|---|---|
| the message | the offending line, the rule that fired, and everything the rule DOES allow — a closed folder lists its declared children, an action lists the entities and the concrete folders that may do it, a feature lists the files it must own |
| the destination | when the offending code has an entity with a declared home, that home resolved for this file (`packages/utils`, `apps/backend/grammar/controller.ts`), so "move it" means one path, not "somewhere" |
| the mechanisms | for an action with `scopeAccess`, the chains that may reach the same code WITHOUT an import — `getRoot(…)`, `self.root`, `parent.get(…)` — the same words the config uses |
| `How to fix` | one instruction per offending line, naming the exact file or folder to move to — and **nothing at all** when the architecture cannot prove a destination: then the message alone says where this code must not live |

Which home answers is decided, not guessed: a home in the file's own BRANCH wins
(`src/alpha/actions/**` says nothing about a file in `src/beta`; a
`{kebab-case}` segment matches the file's own instance), and among those the
closest one. When no home is in the file's branch — an entity allowed in several
unrelated packages — the home declared FIRST answers, so **the order of the
nodes that declare an entity is its priority list**: put the canonical home first,
the permissive ones (examples, tests) last.
| the config file | every instruction names the file the architecture was actually loaded from (`architecture.yaml`, or whatever `--config` pointed at) — never a hardcoded default |

When the architecture genuinely has no answer (an entity with no declared home, in
a folder the tree does not declare), the finding says exactly that and names the
single edit that gives it one — it does not offer an "either … or".

### Where the wording lives — `report/errorTypes/`

The engine observes and decides **facts**. The report turns facts into
**language**, once, for every consumer (the CLI text, the linter message, the
interactive overview). No module outside `report/errorTypes/` writes a sentence
about a finding.

```
report/errorTypes/
  index.js            public surface: describe(), renderToken(), ids
  decision-maker.js   the only decision maker: which kind of finding, what to say,
                      what can be done, and WHERE the code belongs
  vocabulary/
    ids.js            the ids both sides use (the report and the picture)
    verbs.js          "imports" / "import" / "mutation"
    phrases.js        a fact → a phrase, a subject, a reason
    places.js         entity → box, name → node, an entity's declared home
  types/
    wrongAction.js    a relation the architecture forbids
    wrongPlacement.js the code is in the wrong place (move, or split)
    unknownEntity.js    nothing declares this kind of code here
    fileContents.js   the finding judges the file itself
  codes/
    structure.js      structure.* — "this entry does not belong in this folder"
```

### Where a move goes — `decision-maker.js` → `decide()`

A destination is a **decision**, not a lookup: it is decided by the **code entity**
and confirmed by the tree. The percentage is a `0..1` confidence:

| Source | Question it answers | Weight |
|---|---|---|
| `declared` | does the tree call this file that entity (its owner node's entities)? | 0.45 |
| `inferred` | did the engine infer that entity from the code itself? | 0.30 |
| `named` | does a home of that entity name this file? | 0.13 |
| `hostable` | can a real node instance host that home today? | 0.07 |
| `branch` | is that home in the file's own top branch? | 0.05 |

`permits` is **not** a weight — it is a **gate**: the rule is "everything not
allowed is forbidden", so a place where the relation is still forbidden is not a
destination at all, whatever the other signals say. A permission says the move
would be legal; it never says the move is right (`testCode` may call an action,
and that says nothing about where production code belongs).

A candidate also needs a known code entity (`declared` or `inferred`) and at least
two sources (`MIN_EVIDENCE`) with **confidence ≥ 0.5**. When nothing qualifies,
no move is offered — the finding's repair is the removal, which is the honest
answer for "this entity may not do this here".

One output format for every candidate, so the text and the picture read the
same numbers:

```js
{ entity, node, path, confidence, tier, reason, signals, contributions,
  evidence, thresholds, weights }
```

Each type answers three questions and nothing else:

| Export | Question |
|---|---|
| `classify(ctx, places)` | is this finding of my kind, and what are the facts? |
| `message(story, ctx)` | the sentence to print — `null` keeps the engine's |
| `fixes(story, ctx)` | **a list** of repairs, cheapest first |

`fixes` is always a list because a broken rule usually has more than one honest
answer. A forbidden relation, for example, can be repaired by removing the
usage, by moving the code into an entity that may do it, or by widening the rule in
the architecture — printing only the first one is how a report ends up saying
"Delete it." about a file that is perfectly placed.

**The engine emits tokens, not prose.** A refused relation travels as

```js
{ code: "relation.forbidden",
  fact: { kind: "typeImport", resolved: "…/document/type.ts" },
  subject: { pieces: [], entities: ["constants"], plural: false },
  why: { code: "allowed", entities: ["storeModel", …], targetNode: "sharedTypes" },
  via: null }
```

`phrases.js` renders the sentence from it, `wrongAction.js` renders the
repairs, the picture renders the arrow. The node→node edges carry the same
structured `fact` (no words), so the AST layer cannot disagree with the report
about what the code did.

`report/user-report/src/graph/` is the picture side, one representation per id —
`representation/wrongAction.js` (one crossed-out arrow, no marks on the boxes),
`wrongPlacement.js` (✕ here, ✓ there), `unknownEntity.js` (one crossed box),
`fileContents.js` (the box, unmarked). `graph/decision.js` picks the one that
draws the story; `graph/ids.js` and `graph/words.js` import the ids and the
verbs from `report/errorTypes/`, so a label can never drift from a sentence.

### The modules, in one table

| Path | What it owns |
|---|---|
| `entities/ast/` | reading code: imports, calls, writes, declarations → **facts** |
| `entities/kinds.js` | a fact → an **edge** (`{ path, line, piece, entity, fact, what }`) |
| `entities/tree/` | **where** files may live: `build.js` (nodes → path variants + entity homes), `match.js` (a path → its node, and whether that node is real there), `entries.js` (walking a path, reporting undeclared entries) |
| `nodes/` | `children.ts`, `child-entities.ts`, `similar.ts`; the home lookup lives in `entities/location/homes.ts` |
| `nodes/finally/` | the built-in structure rule, four questions in four files: `required.js` (is this folder an instance of its node?), `queries.js` (does this file match a child's query?), `relations.js` (does this file reach code it may not?), `emit.js` (one finding per decision) |
| `report/errorTypes/` | **the words**: message, repairs, and the ids the picture uses |
| `report/user-report/` | the interactive overview: data → JSON → React |


### `--overview` (interactive HTML)

`--overview [path]` writes one self-contained HTML file (no server, no network, no sidecar assets) that renders the architecture as a browsable model:

| Screen | What it answers |
|---|---|
| **Overview** | counts, findings by category, orphan files, the most important violations |
| **Architecture tree** | every declared node, the entities that may live in it, the arrows that touch it, and its findings as links. Each row carries a coloured dot per action it takes part in — the same colours the Graph uses |
| **Graph & code entities** | the entities list and the selected entity's card on the left (how it is inferred, a real example, what may be done with it); the canvas on the right draws that entity's boundary as **folders** — boxes are declared nodes, arrows are the actions the entity declares, one filter button per action (`all` by default). Clicking a folder opens its boundary in both directions |
| **Code entities** | how each entity is inferred, where it may live, what may be done with it, and real matches from this repo with code snippets |
| **Rules** | each cross-cutting rule rewritten as plain conditions (`lines > 200`, `rule ≠ action`), with `where` / `ignore` named by kind |
| **Findings** | every violation with its message, **the boundary it crossed**, why it matters, and the fix |

The graph is **folder → folder**, never entity → entity: the boxes are the declared
nodes (labelled by path). Every action reads the same way: **`a ──kind──▶ b`**
means *code in `a` is `<kind>`ed inside `b`* — the arrow follows the dependency,
from the code that is imported or used into the code that imports or uses it. So
`store.ts ──import──▶ controller.ts` is the controller importing the store,
`store.ts ──call──▶ actions` is an action reading the store, and
`feature/store.ts ──import──▶ store.ts` is the main store composing the feature
one. The edge exists because `entity.actions.<kind>.where` says who may do it
and the target entity's `where` says which folders that code lives in. Selecting a
entity draws every arrow it takes part in, from either side: what may be used
inside its code, and where its own code may go.

Nothing on the canvas overlaps another thing on the canvas. An arrow never
crosses a box: a step to the next column runs inside the empty strip between the
two columns, anything else leaves and enters horizontally and travels in a lane
outside the band of boxes — and every vertical run gets its own lane inside its
strip, so two arrows never share a line. Every action between the same two
folders keeps its OWN arrow and its own label — `import` and `call` are
different facts, and only `call` carries the reach mechanisms, so one merged
line would claim a single rule where there are two. An action a folder may do to
itself is a `↻ kind · entity` badge on the folder, because a loop arcing back into
its own box is exactly the kind of thing that used to be unreadable.

Each arrow is labelled where it stands — one line per action, plus, for an action
that declares `scopeAccess`, the chains that reach the same code without an
import (`via getRoot(…), getParent(…)`, `self.root, parent.get(…)`). The column
strip is sized to the widest of those labels, so the words are on the picture
itself and never need a separate legend to be understood.

`same: true` edges are drawn only inside one instance of a repeating node
(feature A's action may import feature A's store, never B's). A rule that names
an entity living in BOTH a container and its children — `{ entity: storeModel }` on a
store — declares that pair twice, and is drawn once, pointing into the
container: every child store reaches the main store, never the other way round.
A rule that names a glob or a filter cannot be drawn as a folder arrow and is
listed under the canvas instead of being invented.

The UI lives in `report/user-report/`:

- `data/` — builds the JSON payload (nodes, the access graph, entities, rules, findings)
- `src/screens/` — Overview, Architecture tree, Graph, Code entities, Rules, Findings
- `src/components/` — folder-access graph (SVG), tree, before/after cards, entity detail
- `src/highlight.ts` — syntax highlighting for the code panels
- `src/generate/` — **derives** the docs from the config: `inferToYaml`, allowed/forbidden import lines
- `build/bundle.ts` — reads the build-time bundle from `dist/` (see below); falls back to compiling `src/` with esbuild in a dev workspace

Nothing in the report is hardcoded per project — there is no vocabulary about
specific entities, rules or folders anywhere in the code. Titles come from the
configured messages, conditions from the configured `rule` blocks, and the
good/bad examples from the entities' `actions.*.where` plus real paths. Findings carry
the engine's own structured `data.violations` (kind + target node), so the UI
never parses message text. The same build documents any repository.

### Prebuilt overview bundle

The `--overview` page inlines a React app. It is compiled at **package build
time**, not on first use: `scripts/build-report-bundle.mjs` runs the same esbuild
config and writes `dist/report/user-report/build/bundle.prebuilt.js`, which is
shipped inside `dist/`. The published CLI therefore never needs `esbuild`, React
or `styled-components` at runtime — they are `devDependencies`.

Contributors running from source without a build still get overviews: when the
asset is missing, `getBundle` compiles `src/` on the fly and caches it in
`os.tmpdir()`. Only that dev fallback resolves esbuild. `pnpm build` = `tsc`
followed by `prebuild:report`; run the workspace build (`turbo build` / `pnpm -r
run build`) so `@md-code/sections` (which owns the code-diff board) is compiled
before packages that bundle its view.

## Limitations and known debt

- **`--index off` is slow, by design.** It is a whole-repo parse: measured 2:09.9 cold and ~2 GB peak RSS on this repository (1 786 files). Warm, with an index, the same run is ~9 s. The index is not an optimisation you may skip casually; it is what makes the editor path usable.
- **`usage: index` is an approximation.** It counts identifiers in the text, so two same-named declarations are indistinguishable; 2.65 % of the per-candidate answers differ from the type checker on `packages/**`, and 88 findings change. `references` rules get less trustworthy, not slower-to-compute.
- **Only the CLI warms the index.** The rule never builds it; it reports the cold sentence and, once per workspace, starts `pnpm index:warm` in the background. On a machine where the root script does not exist (a published install outside a monorepo) the warm request fails quietly and the file stays unchecked until you run the CLI.
- **The index is per-file and content-keyed, never semantic.** A change to `architecture.yaml` is not part of any file's stamp; the sections record the architecture's own fingerprint, so editing the file invalidates the facts wholesale, but editing it while the editor runs is not watched — restart the ESLint server.
- **No auto-fix, no warning severity.** Every finding is an ESLint `error` and every repair is prose; moves are described, never applied.
- **The rule writes one file.** `exportPath` HTML only, and it is rewritten whenever the set of findings changes (debounced during the run, once at exit) — a CI run that lints many packages writes the page once, at the end.
- **`dist/main.js` has no entry guard.** `node dist/main.js` exits 0 silently; the executable entry is `dist/bin/follow-architecture.js`.
- **The overview's dev fallback resolves esbuild.** When the prebuilt bundle is missing, the page is compiled on the fly and cached in `os.tmpdir()`; only that path needs the bundler.
- **No catalogs.** `--check` compares findings, not a record set, so there is no `--check`-style catalog staleness gate and nothing to regenerate besides the index.

## Scripts

Package scripts (`pnpm --filter @md-code/follow-architecture <script>` from the repo root; each script runs in the package folder):

| Script | Runs |
| --- | --- |
| `build` | `clean` → `tsc -p tsconfig.json` → `prebuild:report` (bundles the `--overview` page) |
| `clean` | Removes `dist/` |
| `prebuild:report` | `node scripts/build-report-bundle.mjs` |
| `typecheck` | `tsc -p tsconfig.json --noEmit` |
| `test` | `vitest run` |
| `lint` | `eslint .` |
| `format` | Prettier `--write` over the package's `ts/tsx/js/jsx/css/json` |
| `format:check` | The same globs with `--check` |
| `lint:products` | `ESLINT_BIN="$PWD/node_modules/.bin/eslint"; cd ../.. && NODE_OPTIONS=--max-old-space-size=13312 LINT_OVERVIEW=0 "$ESLINT_BIN" --config packages/follow-architecture/eslint.products.config.mjs packages apps` — the whole workspace linted ONCE with uu/eu/cu/fa registered as ESLint rules, findings in the console. Turbo task `lint:products`; the root `pnpm lint` runs it after the per-package lints |
| `lint:products:overview` | the same run with `LINT_OVERVIEW=1`: the console output is identical, and each product also writes its page under `reports/`. Turbo task `lint:products:overview`; the root `pnpm lint:overview` runs it |
| `overview` | `node dist/bin/follow-architecture.js --overview architecture-overview.html` — reads the package's own `architecture.yaml`, so it only runs where that file exists (this repo has it at the root) |

Repo-root commands:

| Command | Runs |
| --- | --- |
| `pnpm test:packages` | `turbo test --filter=./packages/*` — the test suite of every package |
| `pnpm check:all` | `turbo run build typecheck lint test format:check` |
| `pnpm lint` | `turbo run lint` (every package's own ESLint, stylelint and tsc) and then `turbo run lint:products --filter=@md-code/follow-architecture` — the four products as ESLint rules over `packages` and `apps`. Findings go to the console; a finding in either phase exits non-zero |
| `pnpm typecheck` | `turbo run typecheck` |
| `pnpm format:check` | Prettier `--check` over `packages/**/*.{ts,tsx,js,jsx,css,json}` |
| `pnpm index:warm` | `node scripts/index-warm.mjs` — writes `.turbo/md-code/file-index.jsonl` for the workspace (log: `.turbo/md-code/index-warm.log`) |
| `pnpm lint:overview` | the same two phases with `lint:products:overview` — identical console output, plus `reports/utils-overview.html`, `reports/entities-overview.html`, `reports/component-overview.html` and `reports/architecture-overview.html` |

To run the CLI against a real architecture file, point `--config` at it:

```sh
node packages/follow-architecture/dist/bin/follow-architecture.js --config architecture.yaml --overview architecture-overview.html
```

`pnpm lint:overview` (root) does exactly this for all four products.

## Tests

```sh
pnpm --filter @md-code/follow-architecture test   # vitest run
pnpm test:packages                                # every package's suite
```

## Version

`0.3.0` — package `follow-architecture`, Apache-2.0, Node `>=18`, ESLint peer `>=8.40.0`.

## License

[Apache License 2.0](./LICENSE)
