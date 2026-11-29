# follow-architecture

ESLint rule + CLI that validates code against a declarative architecture. The plugin
knows nothing about your project — everything (paths, names, rules, fixes) lives in
`architecture.yaml`.

It collects **facts** from the AST (ts-morph, plus one reader per non-TypeScript
language) and evaluates **filters** (Keystone-GraphQL-style) against them. There are
no named rule kinds and no semantic predicates inside the plugin: all law lives in
the YAML.

Three chunks are what you AUTHOR, and each one answers a different question about
the same files — they do not mix:

| chunk | YAML key | folder | answers |
| --- | --- | --- | --- |
| nodes | `nodes` | [nodes/](nodes) | where files may live, what names they may have, and which entity each child holds |
| entities | `entities` | [code-entities/](code-entities) | what a piece of code *is* (atom, handler, theme, barrel, …) and what may be done with it — never where it lives |
| rules | `rules` | [rules/](rules) | what a file may contain |

`aliases` maps import sources to repo paths so the three can resolve imports; it is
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

Everything else in this repository is the engine that answers those questions — it
carries no project knowledge.

## Install

```sh
npm install --save-dev @md-code/follow-architecture
```

| Package | Where it comes from | Why |
| --- | --- | --- |
| `@md-code/utils` | `dependencies` | shared repo-root, walk and index helpers (installed for you) |
| `ts-morph`, `@typescript-eslint/parser` | `dependencies` | every file is read with the TypeScript compiler API |
| `js-yaml`, `minimatch`, `remeda` | `dependencies` | the architecture file, the globs, the pipeline |
| `postcss`, `postcss-scss`, `postcss-selector-parser`, `postcss-value-parser`, `stylis`, `css-tree`, `tailwindcss` | `dependencies` | the CSS and class-list facts (a styles contract can be part of the architecture) |
| `highlight.js` | `dependencies` | code panels in the `--overview` page |
| `eslint` | peer `>=8.40.0` | the rule is an ESLint rule; bring your own ESLint |

Node `>=18`. The interactive overview ships prebuilt inside `dist/`: React,
`styled-components`, `@md-code/sections` and `esbuild` are `devDependencies` here and
are never needed by a published install.

Minimal configuration — one ESLint rule, one YAML file:

```js
// eslint.config.js
const followArchitecture = require("@md-code/follow-architecture");

module.exports = [
	{
		files: ["**/*.ts", "**/*.tsx"],
		plugins: { "md-code": followArchitecture },
		rules: {
			// The option is the architecture file's path, relative to the repo root.
			// The rule walks up from each linted file to find it, so the same config
			// works in any package of a monorepo.
			"md-code/follow-architecture": ["error", { config: "architecture.yaml" }],
		},
	},
];
```

`require("@md-code/follow-architecture")` **is** the plugin (`{ meta, rules }`); there
is no `flatConfig` helper to call, and no per-project code in the package.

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
node packages/follow-architecture/dist/bin/follow-architecture.js --config architecture.yaml --check
node packages/follow-architecture/dist/bin/follow-architecture.js --config architecture.yaml --overview
```

Run the `bin/` entry, not `dist/main.js`: `main.js` is the module the `bin` script
calls — `node dist/main.js` exits 0 and prints nothing.

A full walk of this monorepo can exhaust Node's default heap, which is why the
package's own product-lint script raises it
(`NODE_OPTIONS=--max-old-space-size=13312` in `lint:products`).

## Command line

```sh
follow-architecture [--config <path>] [--cwd <dir>] [--ext <.ext>]... [--ignore <glob>]...
                    [--ignore-dir <name>]... [--files <path>]... [--out <path>] [--overview [path]]
                    [--index <path|off>] [--usage <checker|index>]
                    [--barrel-depth <n>] [--check]
```

| Flag | Meaning |
| --- | --- |
| `--config <path>` | The architecture file. Default `architecture.yaml` |
| `--cwd <dir>` | Where the scan begins, and the anchor `--config` is resolved against |
| `--ext <.ext>` | Add a source extension (repeatable, on top of the built-in list) |
| `--ignore <glob>` | Repo-relative glob not read (repeatable) |
| `--ignore-dir <name>` | Do not enter this folder (repeatable, any depth) |
| `--files <path>` | Check only this file or folder (repeatable). The tree is still walked, so imports resolve across it |
| `--out <path>` | Write the text report here; without it the report goes to stdout |
| `--overview [path]` | Write the self-contained HTML overview; alone it writes `architecture-overview.html` at the repo root |
| `--index <path\|off>` | Where the run's index lives, or `off` for a run that neither reads nor writes one |
| `--usage <checker\|index>` | Who answers `references`: the type checker (default, exact) or an occurrence index (cheaper, approximate) |
| `--barrel-depth <n>` | How many barrels a name may pass through while the run looks for the file that DECLARES it (default `8`, integer ≥ 1) |
| `--check` | Exit 1 when there is at least one finding |
| `--help`, `-h` | Print the usage line |

There is no `--roots`: the scan starts at the repo root (or `--cwd`); `--ignore`,
`--ignore-dir` and `--ext` narrow what is walked, and `--files` narrows what is
checked. A flag that takes a value consumes the next argument; `--overview` alone
takes none. The scan scope is the TOOL's, never the YAML's.

### Exit codes

| Code | Meaning |
| --- | --- |
| `0` | The run finished and (with `--check`) no finding was produced |
| `1` | `--check` and at least one finding, an unreadable/invalid `architecture.yaml`, or an internal crash |

Without `--check` findings never change the exit code — the CLI is a report
generator; the ESLint rule is what fails a build. A config mistake prints one
sentence naming what the file claims and what it may claim instead; anything else
prints `follow-architecture: the run failed for a reason that is not in the
architecture` with its stack.

### Which paths are relative to what

| Value | Resolved against |
| --- | --- |
| `--config`, `--cwd` | the process working directory |
| `--out` | the process working directory |
| `--overview` | the **repo root** (the directory of the resolved `--config`, or `--cwd` when given) |
| `--index`, rule option `indexPath` | the repo root (absolute paths used as given) |
| rule option `exportPath` | the repo root |
| `--files`, `--ignore`, `--ignore-dir` | the repo root |

The repo root is where the architecture file lives — the SAME anchor the ESLint rule
uses — so `--config ../arch.yaml` scans the repo that file describes. An explicit
`--cwd` overrides that anchor. The root is canonicalised (`fs.realpathSync`) before
it becomes a path, so the index, its header and every absolute path in it agree even
when the same directory is reachable under a symlinked spelling.

### `--config` discovery

`--config <path>` is the only way to name the architecture file; the default is
`architecture.yaml` in the working directory. The file may be YAML or JSON
(`architecture.yaml`, `architecture.yml`, `architecture.json`) — the same file the
ESLint rule reads through its `config` option, and which file was loaded is visible
in the report and in every finding.

## `architecture.yaml`

Four keys, nothing else:

| Key | Answers | Chapter |
| --- | --- | --- |
| `aliases` | which repo path an import specifier names | [Aliases](#aliases) |
| `entities` | what a piece of code IS | [Code entities](#code-entities) |
| `nodes` | where code lives | [Nodes](#nodes) |
| `rules` | conditions a file must satisfy | [Rules](#rules) |

An unknown key — at the top level or inside an entry — is a config error that names
the allowed keys with their meanings, never a silent no-op.

Abridged from this repository's own file (every key shown is real; the comments and
the middle of each list are cut):

```yaml
aliases:
  "@md-code/components": packages/components
  "@md-code/styles": packages/styles/index.ts

entities:
  - slug: barrel
    name: barrel
    infer:
      - exports:
          length: { gt: 0 }
          none:
            or:
              - form: { in: [equals, commonjs] }
              - and:
                  - form: { equals: default }
                  - from: { isSet: false }
      - kind:
          descendants:
            none: { is: { in: [FunctionDeclaration, ArrowFunction, ClassDeclaration, VariableDeclaration] } }
      - location: { fileName: { equals: index } }
    actions:
      import: { where: [{ node: root }] }
      mutate: { where: [{ entity: testCode }] }
      declare: { where: [{ entity: barrel }] }
    report:
      description: "A barrel re-exports a module's surface and declares nothing of its own; it is named `index` and a folder has one."

nodes:
  - slug: components-atoms
    name: atoms
    parent: components
    children:
      - "{PascalCase}"
      - { name: index.ts, entity: barrel }

rules:
  - id: no-hidden-store
    infer:
      - mutable: { equals: true }
        kind:
          ancestors: { none: { is: { in: [FunctionDeclaration, Block, CaseClause, ModuleBlock] } } }
        report:
          code: rewrite
          description: "`{what}` is a module-scope `let`/`var`: a store that outlives every call."
          fix:
            message: "Make it a `const`, or move the changing value into the function that owns it."
```

### Placeholders

A `{…}` in a path pattern is a **capture**, written IN the convention it asks for —
the convention is read off the name, so there is no list of known ones:

| write | matches |
| --- | --- |
| `{kebab-case}`, `{feature-name}` | `todo-list` (any `-`-joined lowercase name) |
| `{snake_case}` | `todo_list` |
| `{UPPER_CASE}` | `MAX_RETRIES` |
| `{FEATURE-NAME}` | `TODO-LIST` |
| `{camelCase}`, `{myCase}` | `todoList` |
| `{PascalCase}`, `{Name}` | `TodoList` |
| `{Mixed_Name}` (states no convention) | anything but `/` — it captures and enforces nothing |

A placeholder may share a segment with literal text, so a test file is declared next
to the code it tests: `{kebab-case}.spec.ts` matches `todo-list.spec.ts` and not
`todoList.spec.ts`; inside a segment, dots and other text are literal.

## Nodes

A **node** is a place in the tree: a folder, or a file. Nodes reference each other by
`slug`; a node's path is its parent's path + its `name`. `name` may be a path
template (`packages/components/atoms`, `atoms/{PascalCase}`) and may start with `@`, which makes
it an alias specifier instead of a segment — `name: "@md-code/components"` puts the
node at the package's folder wherever the alias points.

| Key | Meaning |
| --- | --- |
| `slug` | the node's identifier, named by `parent` and by children |
| `name` | the path segment or path template this node matches |
| `parent` | the node this one sits under — one slug, or a list of them (one variant per parent) |
| `children` | the names, patterns and nodes this folder declares |
| `entity` | which entities this place is a home for (the whole folder, `**`) |
| `required` | whether this node must exist for its parent to be an instance |
| `report` | what to say when this node's structure is broken |

Any other key is an error, not a silent no-op.

### Closed lists

A node closes exactly what it declares, and nothing else:

| declared | the node is closed to |
| --- | --- |
| `children:` only | those NAMES — an entry it does not declare is reported with the place it belongs to |
| `entity:` only | those KINDS — names are free, and a piece of another kind is reported with the home it belongs to |
| both | both: the names, and the kinds of what they hold |
| neither | nothing — a folder that only passes structure through |

That is the whole of what a flag used to spell: the list you write is the close. Both
answers are needed because they catch different mistakes — a molecule in `atoms/` is
the `entity:` list's finding, a stray file beside the atoms is `children:`'s. A piece
no entity describes is left to the entity checks: silence there is the absence of a
question, not permission. The deepest matching node wins, so a nested node's list
governs its own folder.

A node may also carry `required: true`, which makes the folder an instance of the
node only when the node itself is present.

### Children

Each entry of `children` is either a name template (`"*.d.ts"`, `"{PascalCase}"`,
`atoms`) or a spec:

| Key | Meaning |
| --- | --- |
| `name` | the child's name or path pattern |
| `node` | borrow another declared node's own pattern |
| `entity` | which entities this child is a home for |
| `required` | the child must be present, or the folder is not this node |
| `forbidden` | the child must be absent |
| `query` | a filter over the file's facts that recognises the child, whatever it is called |
| `report` | what to say when this child's rule is broken |

A name without an extension is a folder, with an extension a file. Real entries from
this repo:

```yaml
- slug: components-atoms
  name: atoms
  parent: components
  children:
    - "{PascalCase}"                    # one folder per atom
    - { name: index.ts, entity: barrel }

- slug: components-atom
  name: "{PascalCase}"
  parent: components-atoms
  entity: [atom, barrel, styleBlock, data, pureFunction, class, constant, sharedTypes, handler, state, testCode]
```

`atoms/` declares its children and nothing else, so an undeclared folder beside the
atoms is a finding; an
atom's own folder declares the kinds it may hold, so a molecule inside it is a
finding. `query` is how a file is routed when its NAME says nothing: a file that
matches the child's query but sits elsewhere is told the folder it belongs to.

A missing `required` child makes the folder "not an instance of that node" — reported
once per folder, not per file, and no entity destinations are invented inside it.

## Code entities

An **entity** says what a piece of code IS, by facts. It never says where the code
lives: that is the tree's job, and keeping the two apart is what lets a folder move
without touching a law.

An entity carries `slug`, `name`, `infer`, `actions` and `report` — and no location.

### A piece of code, not a file

`infer` runs over the **candidates** in a file: functions (declarations, arrows,
expressions, methods, accessors), classes, variable declarations, type declarations,
and the file's comments. Each candidate carries its own entity, so one file holds
several at once: `styles.ts` is a `styleBlock` beside a `constant`, `Header.tsx` is an
`atom` beside a `handler`.

`infer` is a list in PRIORITY order: the first entry that matches wins. In this repo
`handler` comes before `pureFunction`, because a function value has no name of its
own and would otherwise also match "a declared, named function". An entity without
`infer` is never inferred.

Two subjects are the FILE, not a piece:

- **`barrel`** — a file that declares nothing of its own and only re-exports (by
  name, by namespace, wholesale, or as a default that hands on an imported binding).
  It is a place, not a piece, so it is read from the file's `exports` and `kind`.
- **`entry`** — a module that only wires: it imports what a package offers and calls
  it at the top level, declaring nothing. `bin/*.ts` is the case; a file that declares
  anything at all is not an entry.

A module entity has no `name` and no `lines`, and no finding ever names it. That is
why `imports` and `exports` describe the MODULE: an `imports` filter in `infer` says
"the file that brings the provider in", and it is asked of the file, never of the
`const` beside the render. A repo that wants a PIECE judged by what its file brings in
says so explicitly — `{ file: { imports: { any: { source: { equals: "vscode" } } } } }`
— which reads the candidate's own `file` fact.

`.vue` / `.svelte` single-file components are parsed too: only the `<script>` block is
handed to the parser and every other line is blanked, so reported line numbers still
match the file in the editor.

### The forms

These are this repo's form entities (yours are whatever you declare — the engine has
no vocabulary of its own):

| entity | what the code is | recognised by |
| --- | --- | --- |
| `pureFunction` | a DECLARED, NAMED function: `function f() {}`, a method, or an arrow bound by `const f = …` | declaration kind + a name |
| `handler` | a function VALUE: a JSX attribute, a call argument, an object property, a returned closure | its position, or a `use*` call, or an `on…`/`handle…` name |
| `class` | a class declaration, or a class expression bound to a name | `kind.own.is` + `name` |
| `styleBlock` | `const Box = styled.div`…`` — the style half of a component | a `VariableDeclaration` carrying `framework.css.templates` |
| `data` | an object or array literal a module keeps (a thresholds map, a column list) | initializer kind |
| `sharedTypes` | an interface, a type alias, or an ambient `export const x: T;` in a `.d.ts` | declaration kind + no initializer |
| `constant` | a module-scope name for a VALUE: a literal, an alias, a computed value, a `keyframes` tag | `mutable: false` + initializer kind (a function initializer belongs to the form entities above) |
| `state` | the value a state factory returns (`createContext(…)`, `t.model(…)`) | initializer origin |
| `atom` / `molecule` / `section` | the UI layers: renders no component / renders imported components / composes molecules for one place | `framework.component`, `framework.links` |
| `theme` | the one object carrying every token table | initializer origin, or an object literal with the token groups |
| `testCode` | test code — by what it DOES, not only where it sits | `framework.test.*`, or a path |

A pure function and a handler are not two layers of one thing: the first is code you
can call by name, the second exists only where it was passed to. The FORM is the
whole definition — whether a function writes or returns is what the code DOES, not
what kind of code it is.

### `infer`

A list of filters, ANDed. An entry may also be a bare STRING naming another entity —
`infer: [action, { lines: { gt: 5 } }]` means "code that is an action AND longer than
5 lines" — so entities compose with no extra keyword. Filters nest to any depth:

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

### `actions`

`actions` is an open map of the EIGHT relations, and nothing else exists: `import`,
`export`, `declare`, `call`, `mutate`, `assign`, `read`, `typeImport`. Each entry is
`{ where, except?, of?, scopeAccess? }`; any other key is an error.

- `where` — who may do it: a list of `where` entries (below).
- `except` — where the allowance stops: the same entries, subtracted.
- `of` — the fact class this action is checked against, when the name is your own
  (`emit: { of: call }`), so an event-driven design needs no engine change.
- `scopeAccess` — how the code is reached WITHOUT an import: see below.

A `where` entry is one of:

| entry | means |
| --- | --- |
| `{ entity: x }` | a file that DECLARES that entity — the only entry that names a KIND rather than a place |
| `{ entity: x, same: true }` | …in the same instance of a repeating node (feature A's action, never feature B's) |
| `{ entity: x, via: import }` | …that HOLDS it from an import rather than reaching it through an object tree |
| `{ node: slug }` | any file under that declared node |
| `{ template: "…" }` | a path built from the tree |
| `"packages/ui/**"` | a glob (a bare string that names a declared entity is an entity reference instead) |
| `{ imports: { any: … } }` | any filter over the file's facts |

The `where` mechanism is the SAME one rules use for their `where` / `ignore`
(`entities/location/where.ts`, one matcher, the same facts), and the same one that
decides a destination in the report. Paths themselves live in `nodes`, so a `where`
never restates a folder.

A piece no entity describes is granted nothing: every relation it makes is refused,
and the finding names that piece.

### The model: entities, homes and the owner of a name

The schema describes a DESIGN SYSTEM, and it does so in one direction: an entity file
states only what a kind of code may do, and everything else about that code is a rule —
a rule speaks as a finding, never as a wall. Nothing about a form is a boundary, so a
form's every relation is open; what is NOT open is a rule (`no-classes`, `atom-hooks`,
`pure-function-in-atom`), and the same holds for a styled block outside an atoms home
(`styled-block-outside-atoms`) or a CSS string spelled in TypeScript (`no-css-strings`).

The sixteen entities are the vocabulary of that design system: `barrel`, `testCode`,
`entry`, `themeProvider`, `atom`, `theme`, `styleVariables`, `themeTokens`, `state`,
`handler`, `pureFunction`, `sharedTypes`, `section`, `molecule`, `apiRequest`,
`constant`. Location is how a piece is RECOGNISED for the three UI kinds — an `atom` is
a styled/css template host or a component under `atoms/`, `textures/` or `shared/`; a
`molecule` is code under `molecules/`; a `section` is code under `packages/sections`,
`apps/` or a product's `report/` — and the order of the entities is the priority: the
first claim wins, so `state` and `handler` are recognised before the UI kind a folder
would give them.

A piece whose entity has a home but does not sit in it is a FINDING (one per entity per
file): the code is right, its address is not, and the report names the address.

**An edge is judged by the OWNER of the name it carries.** An atom that imports `Card`
imports a MOLECULE — not "every entity that happens to have a home in that folder". The
declaring file is asked which entity the name belongs to (`nodes/finally/name-owner`),
at most four re-export hops; when the name cannot be followed — a side-effect import, a
namespace import, a name the chain lost — the folder's entities answer and ANY refusal
is enough, because the name is not there to say which entity the reader meant. An owner
that declares nothing for that relation is not an answer either (silence is not a wall
for code the schema never spoke about), so the folder answers in its place.

### `scopeAccess`

Data a component is GIVEN — a theme, a store, a locale — is never imported by the code
that renders with it. `actions.import` lists only the places that mount the provider
and pass the object in; `scopeAccess` lists the chain roots through which everyone
else reaches the same code, with the SHAPE of the root spelled out:

```yaml
read:
  where: [{ entity: atom }, { entity: molecule }, { entity: section }, { entity: styleBlock }]
  scopeAccess:
    - { scope: function, type: styled-components.DefaultTheme }              # ${(value: DefaultTheme) => value.colors.x}
    - { scope: function, entity: [atom, molecule, section], segments: [useTheme] }   # useTheme().colors.x
    - { scope: object, segments: [theme] }                                   # theme.colors.x
```

- `scope` is `function`, `object` or `method` — the spelling of the root.
- `type` — the door IS a type, and it is the PARAMETER'S TYPE that makes the function
  one, never the name it is spelled with: `${(value: DefaultTheme) => …}` and
  `${({ theme }) => …}` are the same door. The value is `module.Type`; a bare
  `DefaultTheme` is an error, because two packages may each declare one. An entry
  with a `type` needs no `segments`.
- `entity` — the door belongs to code of these entities only (the hook inside a
  component, not inside a helper). An entry with an `entity` still spells its
  `segments`.

An import below those places is then not a new rule to write: it is a relation the
action refuses, and the finding names both the refusing list and the chains.

### The theme law

The pattern in full, from this repo: a theme is handed in at the root and read
through the provider, never imported by the code that renders with it.

```yaml
- slug: theme
  infer:
    - kind: { own: { is: { equals: VariableDeclaration } } }
    - or:
        - kind: { initializer: { origin: { in: [defineTheme, withStatuses] } } }
        - and:
            - kind: { initializer: { is: { equals: ObjectLiteralExpression } } }
            - kind: { initializer: { members: { where: { filter: { name: { in: [colors, shadows, zIndex, …] } }, by: { length: { gte: 8 } } } } } }
  actions:
    import:
      where: [{ entity: theme }, { entity: themeProvider }, { entity: barrel }, { entity: testCode }]
    read:
      where: [{ entity: theme }, { entity: atom }, { entity: molecule }, { entity: section }, { entity: styleBlock }, { entity: testCode }]
      scopeAccess:
        - { scope: function, type: styled-components.DefaultTheme }
        - { scope: function, entity: [atom, molecule, section, themeProvider], segments: [useTheme] }
  report:
    description: "A theme is the design context of a situation: a component never imports it — it reads the theme it was given."
    fix:
      message: "Delete the import: read `theme` in the styled block's callback or call `useTheme()`."
```

Three consequences, all of them free:

- a component that imports a theme is a refused relation, not a rule to write;
- `props.theme` is NOT one of the chains — a component that receives the palette as
  a prop relays it through its signature and cannot be used outside a provider;
- token tables (`colors`, `zIndexes`) are private to themes: only a theme imports
  one, everyone else reads it as `theme.colors.section`.

The edge of the relation: a library import has no target in the tree. A component
importing `ThemeProvider` from `styled-components` names no repo file, and the
relation engine judges only edges that land on the repository's own code. A law about
a library symbol is therefore a RULE over the `imports` fact — that is exactly
[`no-theme-mount-in-a-component`](#no-theme-mount-in-a-component) below.

## Aliases

The `aliases` block gives an import specifier a place in the repo — and the SAME one
function answers every other place the architecture names files, so a specifier is
never written twice and never resolved two different ways.

```yaml
aliases:
  "@md-code/components": packages/components      # a FOLDER: everything under it is the package
  "@md-code/styles": packages/styles/index.ts          # an ENTRY FILE: the package still lives in its folder
```

One alias function answers four consumers, and nothing else reads `aliases`:

1. **the import resolver** — `facts.imports[].source`: `@md-code/components/logo` →
   `packages/components/atoms/Logo/index.tsx` (the subpath goes through the package's `exports`);
2. **node `name`s and `children`** — a name that starts with `@` is an alias
   specifier:

   ```yaml
   - slug: components
     name: "@md-code/components"     # the node IS the package folder, wherever the alias points
   ```

3. **rule `where` / `ignore`** — a glob that starts with `@` is expanded:
   `ignore: ["@md-code/components/**"]` reads as `packages/components/**`;
4. **`location` filters** — every string inside a `location` subtree:
   `location: { path: { startsWith: "@md-code/styles/" } }`.

A trailing `/` is a PREFIX and keeps its slash; `@pkg/*` means every public source of
that package; an alias with several places expands to a `{a,b}` brace alternation in a
glob. A string that starts with `@` and names no alias is a **config error**, not
silence — without it the pattern would match nothing and the rule would quietly never
fire. A filter's other strings are values, not places: `equals: "@angular/core"` stays
as written.

### Where a subpath points

The value of an alias is a folder or an entry file. A subpath is read from there:

- **a package that publishes folders** (`@pkg/button` with `"@pkg": packages/pkg`) is
  `packages/pkg/button` — folder subpaths are folders, exactly as the path reads;
- **a package that publishes SUBPATHS** (`exports` in its `package.json`, like
  `@md-code/components/chip`) has no such folder. The subpath goes through the
  manifest: `exports["./chip"].types` names the build artifact, and the SOURCE is the
  scanned file whose path ends with that artifact's tail. `typesVersions` is read the
  same way when `exports` has no answer, and a subpath the manifest does not describe
  falls back to the plain folder reading.

When a subpath's manifest entry exists but no scanned file mirrors it, the run says so
once instead of silently resolving nothing.

A manifest's `exports` is only consulted when the run knows the scanned files, which
is the import resolver's case. Config-time consumers (nodes, rules, filters) are read
before the repo is scanned, so they get the folder reading — which is why a package
that publishes only subpaths is aliased to its FOLDER.

## Rules

A **rule** is a per-file condition. Fields:

| Key | Meaning |
| --- | --- |
| `id` | the rule's identifier, used by findings and `dedupeBy` |
| `where` | the code the rule applies to: the same `where` entries entities use; omitted = all files |
| `ignore` | the code it does NOT apply to — the same entries, inverted |
| `when` | an extra gate: a plain filter over the file facts; the rule runs only when it matches |
| `infer` | filters that, when they MATCH, are the violation |
| `report` | what to say: a string, or a spec (below) |
| `dedupeBy` | the place findings are counted once per (a `where` entry) |
| `children` | nested rules, evaluated with the same file facts |

Any other key is an error naming the allowed keys. There is no legacy-key mapping and
no second check key: "this must be true" is the same filter under `not:`.

Two subjects: the filter is asked of the **file** first; when the file does not
answer, the SAME filter is asked of every **candidate** in it, and the matching
candidate supplies the `{what}` and the line of the finding. That is why a rule about
a module reads `imports` and a rule about a function reads `kind`.

`dedupeBy` counts findings per place instead of per file: `dedupeBy: [{ node: feature }]`
reports a per-folder rule once per feature folder, and a glob once per matched folder.
File-level findings are then reported once per distinct place across the run.

### Before writing a rule: an entity and a node

Most architecture laws are not rules. They are answers to two questions the tree and
the entities already ask:

- **"What is this piece?"** is an entity. Write it once, by facts (`infer`), and the
  order of the `entities` list states which kind wins when several match.
- **"Where does this kind live?"** is a node with `entity:` on it (or on one of its
  children). A piece declared anywhere else is reported with the home it belongs to —
  the finding, the destination and the fix come for free.
- **"Who may use whom?"** is an `actions.*.where` list. It is also the picture: a box
  that imports nothing but its own kind is a leaf, a box that imports the leaf is the
  layer above it.
- **"How is it reached without an import?"** is `scopeAccess`.
- **"Who is the consumer — a folder or a kind of code?"** An action's `where` names
  entities and nodes, never a path. `apps/**` spells a place; the place will move, the
  law will not.

A rule is for the rest: a value that must not be typed, a file that must not grow, a
name that must not repeat. A rule that only says "this kind of code sits in that
folder" or "this kind may not import that kind" duplicates what the entities and the
nodes say — and unlike them it cannot be read off the tree.

The order is therefore fixed — **entity → home → allowance → rule last**, in names
that are not any project's:

```yaml
entities:
  # 1. WHAT it is, by facts. Asked first: a panel is also "a component that renders
  #    components", so the composition layer comes before the leaf.
  - slug: panel
    infer:
      - framework: { component: { equals: true } }
      - framework: { links: { any: { module: { isSet: true } } } }
    # 3. WHO may use it: a panel may be rendered by another panel or by a screen.
    actions:
      import: { where: [{ entity: panel }, { entity: screen }] }
  - slug: tile
    infer:
      - framework: { component: { equals: true } }
      - not: { framework: { links: { any: { module: { isSet: true } } } } }
    actions:
      import: { where: [{ entity: tile }, { entity: panel }] }

nodes:
  # 2. WHERE each kind may be declared. One line to move a folder, and no action
  #    changes.
  - slug: ui
    name: ui
    parent: packages
    children:
      - { name: tiles, entity: [tile] }
      - { name: panels, entity: [panel] }

rules:
  # 4. Only what the two above cannot say: a tile may not take more than three props.
  - id: small-tiles
    where: [{ entity: tile }]
    infer:
      - framework: { props: { length: { gt: 3 } } }
    report:
      code: rewrite
      description: "`{what}` is a tile with {n} props: a tile takes what it renders, not a bag."
      fix: { message: "Pass the object the tile needs, or let it read what it needs itself." }
```

A tile declared under `panels/` is a finding that names `tiles/`; a tile importing a
screen is a finding with the exact import; nothing else had to be written. The same
two lists, read from the other end, are the dependency graph of the overview: what
imports what, and what nothing imports.

### `no-hidden-store`

Not every law is a shape of code. One is worth spelling out, because it is the only
thing this repo states about a file's SCOPE: **at module scope there are only
constants.** A `let`/`var` bound at module level is a store that outlives every call
and hides its writers from the reader; bound inside a function or a block it is
ordinary local work.

That is a rule and not an entity — no piece becomes "the thing", so there is nothing
to classify — written over two facts the engine already has:

```yaml
- id: no-hidden-store
  infer:
    - mutable: { equals: true }
      kind:
        ancestors: { none: { is: { in: [FunctionDeclaration, MethodDeclaration, ArrowFunction, FunctionExpression, Constructor, GetAccessor, SetAccessor, Block, CaseClause, ModuleBlock, ForStatement, ForOfStatement, ForInStatement, WhileStatement, DoStatement, ClassDeclaration, ClassExpression] } } }
      report:
        code: rewrite
        description: "`{what}` is a module-scope `let`/`var`: a store that outlives every call, is writable from every importer and is invisible in every signature that reads it."
        fix:
          message: "Make it a `const` — a value computed once, at load — or move the changing value into the function that owns it (a local) or into a state container the UI reads."
```

`mutable` is true for a declaration in a `let`/`var` list, and `kind.ancestors` says
what the declaration sits inside — no ancestor that opens a scope means module scope.
A function's own `let` has its `Block` above it and is never asked.

### `proper-values`

The style reading is what makes a design-token law expressible. This rule asks the
CSS each component reads to RESOLVE against the provider (the theme) it was handed:

```yaml
- id: proper-values
  where: [{ entity: atom }, { entity: molecule }, { entity: section }]
  ignore: ["packages/**/tests/**", "**/*.test.*"]
  infer:
    # a) the provider's value is wrong for the property (the CSS grammar rejects it)
    - framework:
        css:
          templates:
            any:
              declarations:
                any:
                  resolution:
                    resolvedValues:
                      any:
                        valid: { equals: false }
      report:
        code: rewrite
        description: "`{what}` resolves `{prop}` to `{value}` in provider `{provider}`, which the CSS grammar rejects."
        fix:
          message: "Fix the THEME value or the property the component feeds it to — do not hardcode a value."
```

The other two branches are the same shape: a FIXED path some provider does not carry
(`resolution.unresolved.kind: absent` — the provider is incomplete, not the
component), and any part that never reaches a concrete value.

### `no-theme-mount-in-a-component`

The law about a LIBRARY symbol, which is a rule because the import has no repo target:

```yaml
- id: no-theme-mount-in-a-component
  where: [{ entity: atom }, { entity: molecule }, { entity: section }]
  infer:
    - imports:
        any:
          source: { in: [styled-components, styled-components/native] }
          imported: { any: { equals: ThemeProvider } }
      not:
        or:
          - location: { path: { contains: "/tests/" } }
          - location: { fileName: { matches: "*.test.*" } }
      report:
        code: remove
        description: "`{basename}` imports `ThemeProvider` — a component mounts no theme."
        fix:
          message: "Delete the import and the `<ThemeProvider>` it renders: read the theme in the styled block's callback or call `useTheme()`."
```

`imported` is matched, not `named` — `import { ThemeProvider as TP }` renames the
binding, never the symbol.

### Report specs

`report` is a string, or an object whose fields the report and the picture share:

| field | meaning |
| --- | --- |
| `description` (or `message`) | the finding sentence |
| `fix` | the repair sentence, or `{ message, location }` |
| `code` (or `ask`) | the repair kind the picture labels: `move`, `remove`, `rewrite`, `merge`, `split`, `delete`, `declare`, `create`, `add`, `rules`, or your own |
| `path`, `place`, `to`, `from` | the boxes the repair points at, when a rule states them itself |

`{…}` placeholders are substituted: path vars (`{file}`, `{basename}`, `{dir}`),
scalars of `location` (`{fileName}`, `{files}`), captures from node names, and match
context (`{what}` — the matched candidate's name, `{n}`, `{snippet}`, `{violations}` —
the items of a list fact that fail an `every`).

## The filter engine

Every `infer`, `when` and `where`-by filter uses one grammar
([entities/queries.ts](entities/queries.ts)). A filter is:

- an **object of entries** — AND of all entries;
- a **list of filters** — AND of all sub-filters;
- `null` / omitted — always passes.

Each entry is either an **operator** or a **field** of the item — one field at a time,
on every fact: `{ name: { equals: "x" } }` → `item.name` must pass it; `{ kind: { own:
{ is: { in: […] } } } }` → `item.kind.own.is` must. Dotted keys are paths into a
nested fact.

| group | operators |
| --- | --- |
| scalar | `equals`, `not`, `lt`, `lte`, `gt`, `gte`, `in`, `notIn`, `contains`, `startsWith`, `endsWith`, `isSet`, `matches` |
| null / empty | `isNull`, `isEmpty` |
| list | `length`, `at`, `every`, `any`, `none`, `where` (`{ filter, by }` — narrows the list, then applies `by`), `unique` |
| composition | `and`, `or`, `xor`, `not` |
| place | `location` — asks the path question with the location vocabulary |

A missing or non-list field simply fails the operator. `$`-prefixed values reference
another fact in scope, dot-paths included: `{ equals: "$name" }` compares the field to
the candidate's own `name`.

## Facts

A relation is a **runtime** dependency: `import type` is not one (nothing is bound at
runtime). Type-only imports are a relation of their own — `typeImport` — so a project
can allow one and forbid the other: `import` says "this code runs against that file",
`typeImport` says "this code names a shape from it".

### File facts

| fact | holds |
| --- | --- |
| `lines` | the file's lines as ONE array (`lines[0]` is the first, `lines.length` the count) |
| `imports` | `[{ form, source, resolved, typeOnly, named, defaultName?, namespaceName?, line, piece, imported, declaring }]` — `form` is `statement` / `require` / `dynamic` |
| `exports` | `[{ form, named, from, source, name, line, piece, declaring, original }]` — `form` is `named` / `namespace` / `star` / `default` / `equals` / `commonjs` |
| `location` | where the file is: `path`, `dir`, `fileName`, `files` (the folder's own files) |
| `kind` | the file's own node and every node below it |
| `candidates` | the entity-enriched candidate facts |
| `entities` | the flat list of entity names present |
| `reads` | `[{ module, what, line, piece }]` — whole member paths (`a.b.c`, `a["b"]`) whose root belongs to another module, i.e. a read that is not a call |

`location` is the ONE place fact, in every subject: `{ location: { files: { length: {
gt: 7 } } } }` is "this folder holds more than seven files", and `{ location: { piece:
{ isNull: true } } }` is "at module scope".

### The `kind` fact

One shape for every structural question about a node, so a rule never needs a second
vocabulary. A node descriptor is `{ is, name?, line?, …what that node has }`, and
every facet takes the same filters:

| facet | is |
| --- | --- |
| `own` | the node itself |
| `parent` | its syntax parent (may be a `Block` or a `VariableStatement` — syntax, not meaning) |
| `ancestors` | every enclosing node, up to the file |
| `children` | its direct children |
| `siblings` | its siblings |
| `descendants` | everything below it, flat (`depth: 0` = a direct child; extras: `snippet`, `nested`, `type` on `as` expressions, `members` on object literals) |
| `initializer` | for a declaration, the value it is initialised with: `{ is, origin, members }` (`origin` is the leftmost identifier chain — `t.model` in `t.model({…})`) |
| `chain` | the links the engine followed to reach this piece (calls and rendered components) — `kind.chain.length` is the depth a `no-props-drilling` rule asks about |

Beside them, the SPELLING of the node: `modifiers` (`["export", "abstract", "const"]`),
`decorators` (`[{ name, full, line }]`), `assertion` (`as const` / `satisfies X`) and
`disposable` (`using`).

### Candidate facts

A piece is described with its own facts and nothing else:

| fact | holds |
| --- | --- |
| `name`, `entity` | what it is called and what it got |
| `location` | `path` (the file) and `piece` (the piece it is nested in — `null` = module scope) |
| `lines` | the lines it spans, as ONE array |
| `parameters` | `[{ name, type, typeFile, optional, rest, bindings }]` — `typeFile` is the file declaring the type, resolved by the checker |
| `calls` | `[{ kind, origin, action, module, target, receiverOnly, bare, arguments, targetEntity }]` — `target` is `{ path, name }` |
| `assignments` | `[{ line, target, method, value, via, module, onThis, type, param, local, relation }]` — every write in one fact; `via` is `assign` / `call` / `delete` / `freeze` / `seal`, and `relation` is the ONE classification: `mutate` (somebody else's value), `assign` (a value handed in or declared in the repo) or `null` (the piece's own local) |
| `returns` | `[{ kind, exprKind, origin, members }]` |
| `branches` | `[{ is, line }]` — the branching the piece contains |
| `kind` | the facets above |
| `exported`, `mutable` | is it written with `export`; may the binding be reassigned (`let`/`var`) |
| `extends`, `implements`, `members`, `constructorParams` | classes |
| `references`, `implementations` | the checker's answer, not the tree's |
| `file` | the facts of the file it lives in |

A call's `target` is a **location**, the same interface `where` entries use, so a call
destination is addressed like anything else:

```yaml
# "a function that calls something living in the utils node"
infer:
  - calls:
      any:
        target:
          location: { node: utils }
```

`targetEntity` is the same question in entity vocabulary: the entity whose home covers
the target's location. An ambiguous location yields `null` — the engine never guesses.

### `imports`, `exports` and `declaring`

A name is judged where it is DECLARED, not at the module that passes it on. `import {
codeEditor } from "@md-code/styles"` names the package's `index.ts`, but the file that
declares `codeEditor` is the theme file — and that is the file a relation is about. So
every import and re-export fact carries the answer:

- `imports[].imported` — the names as the target module writes them (`import { X as Y }`
  gives `X`: an alias renames the binding, never the symbol);
- `imports[].declaring` / `exports[].declaring` — one entry per name, the file that
  DECLARES it, or `null` when the chain does not answer;
- `exports[].original` — the name before `as`.

The chain ([entities/ast/export-chain.ts](entities/ast/export-chain.ts)) follows
`exports[].from` hop by hop, through aliases. It stops at a CYCLE and at the budget
`barrelDepth` (the rule option, the CLI's `--barrel-depth`, `8` unless given — a TOOL
setting: where a name is judged is the law, not a per-repo knob). Both answer `null`,
and the edge then stays on the module file.

An import edge is SPLIT by declaring file: one edge per file a name came from, and the
module edge remains only for the names that stayed or never resolved. So a filter may
say what a barrel is for:

```yaml
infer:
  - imports:
      any:
        declaring: { any: { startsWith: "packages/styles/themes/" } }
```

### The `framework` namespace

Every fact a reader that is NOT the TypeScript AST contributes lives in ONE namespace,
`framework`, with one branch per reader. A rule names the reading, never the reader.

`framework.links` is the composition graph: one entry per component a piece RENDERS —
`{ name, module }`, where `module` is the file that declares the rendered component and
`null` means "this same file". Without an import map the list is EMPTY, never guessed.

## Facets

The engine knows TypeScript. It does not know React, Vue, Angular, styled-components,
Tailwind or Vitest — and it must not. A **facet** is the module that knows: a reader of
the same AST that says what its own world calls the things it sees.

| branch | written by | answers |
| --- | --- | --- |
| `framework.id` | the component readers, and the test reader where nobody else spoke | whose reading this is: `react` / `vue` / `angular` / `test` |
| `framework.component`, `framework.props`, `framework.forwarded`, `framework.jsx`, `framework.handler` | the component readers | what the piece renders and hands down; `handler` marks a piece referenced by an event attribute |
| `framework.links` | the component readers | the components it renders — the composition graph |
| `framework.css.templates` | the style facet ([css/](css)) | the CSS a tagged template holds |
| `framework.tailwind.classes` | the style facet | the class list a class attribute holds, each class read as a utility |
| `framework.test` | the test reader ([frameworks/test/](frameworks/test)) | which runner the file was written for, and what it declares |

A rule therefore says `framework.css.templates` or `framework.test.runner` whatever
read it. There is no second facade beside `framework` — not `css` on the candidate, not
`test` at the top — so a filter written once keeps working when the reader behind it
changes.

### The registry

A framework module lives in `frameworks/<id>/index.ts` and exports a `FrameworkFacet`:

```ts
interface FrameworkFacet {
	id: string;                                    // the word `framework.id` carries
	applies(ctx: FacetContext): boolean;           // the cheap gate: read the path / the text
	enrich(candidates: Candidate[], ctx: FacetContext): Candidate[];
	classAttributes?: string[];                    // `className`, `class` — the words a class list is written into
}
```

`REGISTRY` ([frameworks/index.ts](frameworks/index.ts)) is the list — `react`, `vue`,
`angular`, `test` — and adding a framework is one module plus one entry, with no change
to the engine, the pipeline or the report. `applies` is asked first and answers from the
path or the text; only a file that applies is enriched.

`classAttributes` is why the style facet can stay framework-blind: a class list is
written into `className` in React and `class` in a template, and the css facet asks the
registry for the union instead of spelling either word.

The style facet is deliberately NOT in the registry: `css/` reads structure, not a
framework — a tagged template is a tagged template in a `.ts`, a `.tsx` or a `.vue`
file — so no `applies` gate could narrow it. It writes `framework.css` /
`framework.tailwind` and never `framework.id`.

### The style reading

A template becomes a fact when its SUBSTITUTED text reads as CSS — `${…}` is replaced
by blanks and the result goes through the CSS grammar — so SQL, JSON and prose in a
tagged template stay unread whatever the tag is called. The one exception is a body
with no text left (`` css`${({ $wide }) => …}` ``): for that case only, and only when
the tag is a styled-components word, the tag decides.

| fact | holds |
| --- | --- |
| `framework.css.templates[]` | `tag`, `line`, `startLine`, `comment` (the doc above the declaration), `declarations[]`, `rules[]`, `literals[]`, `vars[]`, `exprs[]` — the whole document reading |
| `framework.tailwind.classes[]` | one entry per class token: `raw`, `variants`, `utility`, `base`, `value`, `arbitrary`, `negative`, `known`, `properties`, `line` |

`known` is the Tailwind engine's answer to "does this project's config know this
utility", so a rule about a second styling system needs no vocabulary of its own. A
declaration also carries its RESOLVED value: `resolution.resolvedValues` (the
provider's answer for a theme token) and `resolution.unresolved` (a path no provider
declares).

### The test reading

A test file is a file that imports a test API from a module that RUNS it, or calls one:

| fact | holds |
| --- | --- |
| `framework.test.runner` | `vitest` or `jest`, `null` when nobody was imported |
| `framework.test.cases` | `it` / `test` calls (`it.each([...])(…)` is ONE case) |
| `framework.test.asserts` | `expect` calls |
| `framework.test.hooks` | the hooks the file installs, by name |
| `framework.test.snapshots` | `toMatchSnapshot` / `toMatchInlineSnapshot` — counted as assertions too |
| `framework.test.mocks` | `vi.*` / `jest.*` mock calls |

A TYPE-only import is a TypeScript reading, not a test: `import type { Mock } from
"vitest"` binds nothing at runtime, so the file is not a test file however the type is
used; `import { type Mock, describe } from "vitest"` IS one, because a value came along.
That is the same rule the engine applies to `import` vs `typeImport`.

The facts are the FILE's, which is what lets an entity be defined on what a file DOES
instead of where it lives:

```yaml
- slug: testCode
  infer:
    - or:
        - location: { path: { matches: "**/*.test.ts*" } }
        - framework: { test: { runner: { isSet: true } } }
        - framework: { test: { cases: { gt: 0 } } }
```

### One candidate, several readers

A `.tsx` test renders components AND runs tests, so two readers write the same
candidate. They do not fight: `attach()` ([frameworks/facet.ts](frameworks/facet.ts))
MERGES into `framework`, never replaces it, so the react reading keeps `jsx`/`props`
and the test reading sits beside it as `framework.test`. `framework.id` names the
file's reading deterministically — the component readers run before the test reader.

A reader that throws is isolated, and reported once: `applies` and `enrich` are each
wrapped, so a broken facet cannot take a file's analysis down with it — the file keeps
every other fact it had, and the run prints one notice instead of a stack trace per
file. A reader may add facts and may fail, but it may never edit the AST facts or hide
a file from the rules.

### One walk over one file

Loading the syntax, collecting the candidates, attaching the readers' facts, reading
the file's facts and classifying them is a single function —
[`walkFile`](code-entities/walk.ts) — and one context names everything a consumer may
say: `rel`, `arch`, `repoRoot`, `repoFiles`, `aliases`, `project`, `sf`, `text` (the
editor's buffer), `usage` (the checker facts), `record` and `depth`. The CLI pipeline,
the editor's project index and the report's entity cards call it and nothing else, so
the same file classifies the same way everywhere.

## Report

A finding is written for someone who has to ACT on it, so it carries the same
information the graph does:

| part | what it names |
| --- | --- |
| the message | the offending line, and everything the rule DOES allow — a closed folder lists its declared children, an action lists the entities and the folders that may do it |
| the destination | when the offending code has an entity with a declared home, that home resolved for this file, so "move it" means one path |
| the mechanisms | for an action with `scopeAccess`, the chains that reach the same code WITHOUT an import |
| `How to fix` | one instruction per offending line, naming the exact file or folder — and nothing at all when the architecture cannot prove a destination |
| the config file | every instruction names the file the architecture was actually loaded from |

Which home answers is decided, not guessed: a home in the file's own BRANCH wins, and
among those the closest one. When no home is in the file's branch, the home declared
FIRST answers — so **the order of the nodes that declare an entity is its priority
list**.

### Where the wording lives

The engine observes and decides **facts**; the report turns facts into **language**,
once, for every consumer (the CLI text, the linter message, the interactive overview).
No module outside `report/errorTypes/` writes a sentence about a finding.

```
report/errorTypes/
  index.ts             public surface: describe(), renderToken(), ids
  decision-maker.ts    the only decision maker: which kind of finding, what to say,
                       what can be done
  destinations.ts      where a move goes, and how sure the report is
  finding-type.ts      the interface each finding type implements
  vocabulary/
    ids.ts             the ids both sides use (the report and the picture)
    verbs.ts           "imports" / "import" / "mutation"
    phrases.ts         a fact → a phrase, a subject, a reason
    places.ts          entity → box, name → node, an entity's declared home
  types/
    wrongAction.ts     a relation the architecture forbids
    wrongPlacement.ts  the code is in the wrong place (move, or split)
    unknownEntity.ts   nothing declares this kind of code here
    fileContents.ts    the finding judges the file itself
  codes/
    structure.ts       structure.* — "this entry does not belong in this folder"
```

Each type answers three questions and nothing else:

| export | question |
| --- | --- |
| `classify(ctx, places)` | is this finding of my kind, and what are the facts? |
| `message(story, ctx)` | the sentence to print — `null` keeps the engine's |
| `fixes(story, ctx)` | **a list** of repairs, cheapest first |

`fixes` is a list because a broken rule usually has more than one honest answer: a
forbidden relation can be repaired by removing the usage, by moving the code, or by
widening the rule — printing only the first is how a report says "Delete it." about a
file that is perfectly placed.

**The engine emits tokens, not prose.** A refused relation travels as

```js
{ code: "relation.forbidden",
  fact: { kind: "typeImport", resolved: "…/document/type.ts" },
  subject: { pieces: [], entities: ["constants"], plural: false },
  why: { code: "allowed", entities: ["theme"], targetNode: "sharedTypes" },
  via: null }
```

`phrases.ts` renders the sentence from it, `wrongAction.ts` renders the repairs, the
picture renders the arrow.

### Where a move goes

A destination is a **decision**, not a lookup: it is decided by the code entity and
confirmed by the tree. The confidence is a `0..1` number built from five sources:

| source | question | weight |
| --- | --- | --- |
| `declared` | does the tree call this file that entity (its owner node's entities)? | 0.45 |
| `inferred` | did the engine infer that entity from the code itself? | 0.30 |
| `named` | does a home of that entity name this file? | 0.13 |
| `hostable` | can a real node instance host that home today? | 0.07 |
| `branch` | is that home in the file's own top branch? | 0.05 |

`permits` is **not** a weight — it is a **precondition**: the law is "everything not
allowed is forbidden", so a place where the relation is still forbidden is not a
destination at all, whatever the other signals say. A candidate also needs a known
code entity (`declared` or `inferred`) and at least two sources with confidence ≥ 0.5.
When nothing qualifies, no move is offered and the repair is the removal.

### The modules

| path | what it owns |
| --- | --- |
| [entities/ast/](entities/ast) | reading code: imports, exports, calls, writes, declarations, comments → **facts** |
| [entities/kinds.ts](entities/kinds.ts) | a fact → an **edge** (`{ path, line, piece, entity, fact, what }`); the eight relations |
| [entities/tree/](entities/tree) | **where** files may live: `build.ts` (nodes → path variants + entity homes), `match.ts` (a path → its node, and whether that node is real there), `entries.ts` (walking a path, reporting undeclared entries) |
| [nodes/](nodes) | `children.ts`, `child-entities.ts`, `similar.ts`; the home lookup lives in [entities/location/homes.ts](entities/location/homes.ts) |
| [nodes/finally/](nodes/finally) | the built-in structure rule: `required.ts` (is this folder an instance of its node?), `queries.ts` (does this file match a child's query?), `relations.ts` (does this file reach code it may not?), `entities.ts` (does its kind fit the node?), `emit.ts` (one finding per decision) |
| [rules/](rules) | a rule's own keys: `normalize.ts`, `name.ts`, `vars.ts`, `list-vars.ts`, `index.ts` (the evaluation) |
| [report/errorTypes/](report/errorTypes) | **the words**: message, repairs, destinations, the ids the picture uses |
| [report/user-report/](report/user-report) | the interactive overview: data → JSON → React |

### The overview page

`--overview [path]` writes one self-contained HTML file (no server, no network, no
sidecar assets) that renders the architecture as a browsable model:

| screen | what it answers |
| --- | --- |
| **Overview** (`SummaryScreen`) | counts, findings by category, orphan files, the most important violations |
| **Architecture tree** (`TreeScreen`) | every declared node, the entities that may live in it, the arrows that touch it, and its findings |
| **Graph & code entities** (`GraphScreen`) | the entities list and the selected entity's card (how it is inferred, a real example, what may be done with it); the canvas draws **one box per code entity** and the relations the scan actually saw between entities |
| **Rules** (`RulesScreen`) | each rule rewritten as plain conditions (`lines > 200`, `rule ≠ action`), with `where` / `ignore` named by kind |
| **Findings** (`FindingsScreen`) | every violation with its message, the boundary it crossed, why it matters, and the fix |

### The graph screen

The canvas is **entity → entity**: one box per code entity (`data record`, `handler`,
`atom`, `theme`, `barrel`, …), with the paths it may be met at listed inside. The
selected entity's box is **always drawn**, even when no relation touches it, and then
the screen says so in words — “No relation touches `data record` in this scan: nothing
it declares is read, called or imported by another entity, and the architecture
declares no rule for it either.” There is never an unexplained empty canvas.

The arrows are the relations the scan **judged**, not only the rules the config
declares: `import`, `export`, `declare`, `call`, `mutate`, `assign`, `read`,
`typeImport`, aggregated **per entity pair** — one arrow per kind, from, to. An arrow
points from the code that **does** the thing to the code it does it to —
`molecule ──import──▶ atom` means *the molecule's code imports the atom's code* —
and hovering it prints the sentence and the `file:line` the scan read it from.

How to read one arrow:

| on the arrow | what it means |
| --- | --- |
| the kind and **`×N`** | `N` places in the scan do exactly this — the number is the count, not a guess |
| red, dashed, `✕` and `×N` red | the architecture **refuses** these `N` places — the same arrows the Findings screen reports |
| faint dashed | the config **declares** the relation but this scan never saw it — a rule without code behind it |
| hover | the exact sentence of the first place, with its `file:line` (`imports \`src/x.ts\`` — `src/reader.ts:2`) |
| click a box | opens that entity (`#graph?entity=<slug>`) |

The arrows do not carry the labels — the **kinds** do, and only ONE box carries the
numbers: the selected entity's. Every arrow of one kind at one box is ONE **ribbon**:
its arrows share one port on the box and one lane in the strip between the columns, so
they run together and fan out only where they land. One ribbon per (box, side, kind),
and one **pill per relation kind on the selected entity's box** — `typeImport ×127 · ✕93`
(every place of that kind at the entity, both ways, and how many of them are refused),
`✕ import ×2` (red: every one of them refused) — and no arrow has a label of its own.
**The other boxes carry no counts**: a `typeImport ×11` repeated on every barrel, class
and constant the entity reaches says nothing the one pill does not — the details are in
the foot caption on hover, which names the boxes the pill reaches
(`atom · typeImport ×127 · ✕93: barrel ×11, class ×10, constant ×10, +8 more`). The
ribbons of a box stand in the order of the kind chips (`declare`, `export`, `import`,
`call`, `read`, `typeImport`…), so a ribbon sits where its chip sits. Pointing at a pill
lights every arrow of its kind at that box; pointing at a kind **chip** does the same for
the ribbons of that kind at the selected entity.

The default canvas is calm on purpose: one arrow per (source, target, kind) — an
observed relation and a declared hint about the same pair are one solid wire, a dashed
one means declared and never once observed — drawn as a hairline at a third opacity.
Refused arrows stay off the canvas until their own kind is pointed at (the pill already
counts them), and the kind under the pointer comes forward while the rest fades.

The badge over the canvas counts what is drawn (`N entities · M relations`), the kind
chips filter the arrows without losing the entity you selected (an empty filter says
which filter is empty and how many relations it hides), and **Show all entities** draws
every box. When nothing at all is left to draw, the chip row hides itself.

The data behind it is `access.observed`: one entry per kind + from + to with `count`
(places seen), `broken` (how many of them were refused) and `sample` (`{ file, line,
sentence }` of the first place). The engine fills it while it judges the relations —
`report/observed.ts` per file, republished idempotently — and the report merges it with
the declared arrows (`declared: true`, no `count` when never seen) in
`report/user-report/data/graph-entities.ts`, so the page can tell “declared but not
observed” from “observed and broken” from “observed and allowed”.

Nothing in the report is hardcoded per project: titles come from the configured
messages, conditions from the configured filters, examples from real paths. Findings
carry the engine's structured `data.repair`, so the UI never parses message text.

### Prebuilt bundle

The page inlines a React app compiled at **package build time**, not on first use:
`scripts/build-report-bundle.mjs` writes `dist/report/user-report/build/bundle.prebuilt.js`,
which ships inside `dist/`. A published CLI therefore never needs `esbuild`, React or
`styled-components` at runtime.

Contributors running from source without a build still get overviews: when the asset is
missing, the bundle is compiled on the fly and cached in `os.tmpdir()`. `pnpm build` =
`clean` → `tsc` → `prebuild:report`; run the workspace build so `@md-code/sections`
(which owns the code-diff board) is compiled before the packages that bundle its view.

## The ESLint rule

Rule name: **`md-code/follow-architecture`**, severity `error` in the config above
(`meta.type: "problem"`). It is the same engine as the CLI: same architecture file,
same facts, same wording — a finding the CLI prints is a diagnostic the editor
underlines, on the line the violation starts at.

| Option | Type | Default | Meaning |
| --- | --- | --- | --- |
| `config` | `string` | `architecture.yaml` | The architecture file's path |
| `configs` | `object` | — | Tool config paths (`tailwind.config.js`, an SCSS entry): key → path, read once per run |
| `include` | `string[]` | — | Only files matching these globs are checked |
| `exts` | `string[]` | the built-in list | Source extensions, added to `.ts`, `.tsx`, `.js`, `.jsx`, `.mts`, `.cts`, `.vue`, `.svelte` |
| `similarity` | `number` | `0.6` | Threshold for the "similar file" facts |
| `barrelDepth` | `integer ≥ 1` | `8` | How many barrels a name may pass through before the name stays on the module |
| `ignoreDirs` | `string[]` | the tool's list | Folder names not entered, added to `node_modules`, `.git`, `dist`, `reports`, `.turbo`, … |
| `ignores` | `string[]` | — | Repo-relative file globs skipped, added to the tool's list |
| `exportPath` | `string \| false` | `reports/architecture-overview.html` | Where the rule writes its HTML overview; `false` turns it off |
| `indexPath` | `string \| false` | `.turbo/md-code/file-index.jsonl` | The shared file index; `false` turns the index gate off |
| `usage` | `"checker" \| "index"` | `checker` | Who answers `references` |
| `warmIndex` | `boolean` | `true` | `false` never starts a background `pnpm index:warm` |

The option may also be a bare string (`["error", "architecture.yaml"]`), which is the
same as `{ config: "architecture.yaml" }`. There is no `root` option: the rule anchors
the repo on the file being linted (`findRepoRoot(dirname(filePath))`, then the working
directory), which is the only value that is right both in an editor that starts the
ESLint server in a package directory and in a root-level CLI run. The schema rejects
unknown option keys.

**What is linted.** The same two default lists the CLI uses — `IGNORE_DIRS` and
`IGNORE_PATHS` from `ignore.ts` (published as `@md-code/follow-architecture/ignore.js`) —
plus `ignoreDirs` / `ignores`, then `include` narrowing. Both lists are additive, and
neither is private to this tool: `packages/eslint/base.js` spreads `IGNORE_PATHS` into
its global `ignores`, which is why a lint run and a scan run skip the same files. They
name what they skip (`apps/**`, `packages/api/**`, `scripts/**`, `**/*.js`, …) and say
nothing about tests, so this package's own tests are in the lint area like any other
file — a test that breaks a law the architecture describes is reported, and the
user-report source and `tests/cli/` are named in `ignore.ts` as deliberately kept.

**What the editor shows.** One diagnostic per finding: the finding's message, then
`How to fix:` and the named repairs when the decision maker has any. Findings from a
file's own facts, from peer files and from the accumulated verdicts all arrive this
way. On a cold workspace the first line of every file is one sentence (see [Index](#the-rule-reads-the-index-never-builds-it)) and
nothing else is reported for that file.

**What the rule writes.** Exactly one file: the HTML overview at `exportPath`, the same
self-contained page `--overview` produces, accumulated across every linted file and
flushed when the run ends — debounced while the run continues, one last write on
process exit. It never writes the index (that is the CLI and `pnpm index:warm`), never
writes Markdown, and never edits a source file. `exportPath: false` runs the rule with
no writes at all.

## Index

A run keeps what it read in one index file (`.turbo/md-code/file-index.jsonl`, or
`--index <path>`): per file, plain-data facts and the verdicts, so the next run reads
the files that changed and the answers it already had. `--index off` neither reads nor
writes it.

Each record has four sections — `fa` (the slimmable facts), `fa-peers` (the
candidates), `fa-out` (the verdicts) and `fa-usage` (the `references` answers) — and
every section value carries the stat of the file it was computed from. The record's own
mtime/size say whether the FILE changed, which is what the write path needs; the
value's stamp says whether *that* section still describes the file, so a section
written by another tool cannot make this one look fresh. A value without a stamp is
read as stale once. Fingerprints are the tool identity (package version, the
fact-changing option values, a content hash of `dist/`) plus the file's own mtime and
size: bumping the package or changing an option makes every section stale once, exactly
like editing a file does.

The one fact a file cannot answer about itself is `references` — who uses a published
name is a statement about every other file. It has two sources:

| `--usage` / option `usage` | how it is answered | exactness |
| --- | --- | --- |
| `checker` (default) | the type checker, on one project over the whole repository, once per run (`fa-usage` in the index) | what TypeScript says: the declaration a use actually binds to |
| `index` | identifiers counted in the repo's text (`ts.createScanner`): per name, per file, member positions (`a.foo`) counted apart from value positions | an approximation: it cannot tell two same-named declarations apart |

`usage: index` is much faster cold and answers differently: a name no module imports
reads as used because some other module writes the same name, and `this.value` is
missed because a member is counted from its occurrences after a dot. Use it when the
`references` rules are advisory and a cold run must be quick; keep `checker` when a
finding about an unused export has to be true. The same choice exists in the ESLint
rule, so an editor session and a CLI run can be compared like for like.

Editing `architecture.yaml` is not watched by the editor: restart the ESLint server
(`ESLint: Restart ESLint Server`) after changing it.

### The rule reads the index, never builds it

Before the rule reads or parses anything it asks the index whether this workspace can
answer right now: the file's record (`fa`), the pieces of other files a code entity
names (`fa-peers`) and the verdicts of files the run did not revisit (`fa-out`) must
all be present, current, and recorded by this build of the tool. When they are not — a
fresh clone, a fresh pull, an edited `architecture.yaml` — the rule reports one
sentence on the first line,

> the architecture index is not built or is out of date for this workspace; run
> `pnpm index:warm` — this file is not checked until then

and starts `pnpm index:warm` once in the background for the whole workspace, so the
next pass is answered from the index. No file is walked, no project is opened, nothing
is written. Option `warmIndex: false` keeps the message but never starts the run;
`indexPath: false` turns the gate off with the index itself and checks the file in a
project of its own closure, as the command line does without an index.

### Warming the index

`pnpm index:warm` (repo root) runs `scripts/index-warm.mjs`: it reads the rule options
from `packages/eslint/products.js` — the same file the editor loads — so the warm run
asks for the same sections, with the same fingerprints, that the editor later reads.
It writes `.turbo/md-code/file-index.jsonl`,
logs to `.turbo/md-code/index-warm.log`, and takes a lock
(`.turbo/md-code/index-warm.<label>.<hash>.lock`, 30 min TTL) so concurrent editors and
CI cannot run it twice. `node scripts/index-warm.mjs --root <dir> --verbose` does the
same for one root.

There is no `cache` option — the index *is* the cache, and every section it holds is a
pure function of the file's content and the architecture.

## Outputs

| Flag | File | Default |
| --- | --- | --- |
| `--out <path>` | Markdown text report | none — the report goes to stdout |
| `--overview [path]` | self-contained HTML page | `architecture-overview.html`, resolved against the repo root |
| — | HTML overview from the ESLint rule | `exportPath`, default `reports/architecture-overview.html`; `false` turns it off |

`--check` turns either CLI run into a CI gate: the same findings, exit code 1 when
there is at least one.

The Markdown report is `renderReport`:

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

There is no catalog file: the package produces a report, not a record set, so
`exportPath` is the only output path a rule can name. The shared index is written by
the CLI and by `pnpm index:warm` only, and is a cache — never an input you are
expected to edit.

## Limitations and known debt

- **No auto-fix, no warning severity.** Every finding is an ESLint `error` and every
  repair is prose; moves are described, never applied.
- **The rule writes one file.** `exportPath` HTML only, rewritten when the set of
  findings changes (debounced during the run, once at exit). It never writes Markdown
  and never touches a source file.
- **Only the CLI and `pnpm index:warm` build the index.** The rule reports the cold
  sentence and, once per workspace, starts `pnpm index:warm` in the background. Where
  the root script does not exist (a published install outside a monorepo) the request
  fails quietly and the file stays unchecked until the CLI runs.
- **The index is per-file and content-keyed.** The architecture's own fingerprint is
  part of every section, so editing the YAML invalidates the facts wholesale — but a
  running editor is not watching the file; restart the ESLint server.
- **`usage: index` is an approximation.** It counts identifiers in the text, so two
  same-named declarations are indistinguishable. `references` rules get less
  trustworthy, not slower to compute.
- **A run without an index is a whole-repo parse**: minutes and gigabytes on a
  monorepo this size (`--index off`, and the editor without an index). With a warm
  index the same run is seconds. The index is not an optimisation to skip casually.
- **`dist/main.js` has no entry guard.** `node dist/main.js` exits 0 silently; the
  executable entry is `dist/bin/follow-architecture.js`.
- **The overview's dev fallback needs esbuild.** When the prebuilt bundle is missing the
  page is compiled on the fly and cached in `os.tmpdir()`; only that path resolves the
  bundler.
- **No catalogs, no `--check` staleness gate for anything but the index.** Findings are
  compared, not a record set, so there is nothing else to regenerate.

## Scripts

Package scripts (`pnpm --filter @md-code/follow-architecture <script>`; each runs in the
package folder):

| Script | Runs |
| --- | --- |
| `build` | `clean` → `tsc -p tsconfig.json` → `prebuild:report` |
| `clean` | removes `dist/` |
| `prebuild:report` | `node scripts/build-report-bundle.mjs` |
| `typecheck` | `tsc -p tsconfig.json --noEmit` |
| `test` | `vitest run` |
| `lint` | `eslint .` |
| `format` | Prettier `--write` over `**/*.{ts,tsx,js,jsx,css,json}` |
| `format:check` | the same globs with `--check` |
| `lint:products` | ESLint with `--config packages/follow-architecture/eslint.products.config.mjs` over `packages`, `NODE_OPTIONS=--max-old-space-size=13312`, `LINT_OVERVIEW=0` — the products as rules, findings in the console |
| `lint:products:overview` | the same run with `LINT_OVERVIEW=1`: identical console output, and each product also writes its page under `reports/` |
| `overview` | `node dist/bin/follow-architecture.js --overview architecture-overview.html` (needs an `architecture.yaml` in the current folder) |
| `prepublishOnly` | `build` → `vitest run --no-file-parallelism` |

Repo-root commands:

| Command | Runs |
| --- | --- |
| `pnpm test:packages` | `turbo test --filter=./packages/*` |
| `pnpm check:all` | `turbo run build typecheck lint test format:check` |
| `pnpm lint` | `turbo run lint` (every package's own lint, with the product rules off), then `turbo run lint:products --filter=@md-code/follow-architecture` |
| `pnpm lint:overview` | the same two phases with `lint:products:overview` — identical console output, plus one `reports/*-overview.html` per product |
| `pnpm typecheck` | `turbo run typecheck` |
| `pnpm format:check` | Prettier `--check` over `packages/**/*.{ts,tsx,js,jsx,css,json}` |
| `pnpm index:warm` | `node scripts/index-warm.mjs` — writes the workspace index (log: `.turbo/md-code/index-warm.log`) |

To run the CLI against a real architecture file, point `--config` at it:

```sh
node packages/follow-architecture/dist/bin/follow-architecture.js --config architecture.yaml --overview architecture-overview.html
```

## Tests

```sh
pnpm --filter @md-code/follow-architecture test   # vitest run
pnpm test:packages                                # every package's suite
```

The suite is the engine's contract: the filter operators, the config errors, the tree,
the facets and the report. `tests/readme.test.ts` holds this document against the built
`dist/`: every `--flag` the CLI accepts, every rule option the schema accepts, every
command example it can run, every `@md-code/*` subpath it names, and the Install table
against `package.json`.

## Version

`0.3.0` — package `follow-architecture`, Apache-2.0, Node `>=18`, ESLint peer `>=8.40.0`.

## License

[Apache License 2.0](./LICENSE)
