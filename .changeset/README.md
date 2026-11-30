# Changesets

This folder is managed by [changesets](https://github.com/changesets/changesets).
It records the intent to release one or more workspace packages.

## Workflow

1. Describe the change — `pnpm changeset` (or add a `.md` file here by hand).
2. Apply the version bumps — `pnpm version-packages` (`changeset version`).
3. Commit the bumped manifests + changelog files.
4. Publish — `pnpm release` (runs `pnpm build && changeset publish`).

Publishing is **never** part of this phase. `changeset version` and
`changeset publish` are run by the repository owner.

## Configuration choices

- `access: "public"` — every published package is public on the npm registry.
- `baseBranch: "master"` — the repository default branch. Feature work happens
  on short-lived branches (e.g. `refactor/design-system`) and lands on `master`.
- `commit: false` — changeset files are committed manually, never by the tool.
- `linked: [["@md-code/styles", "@md-code/components", "@md-code/sections"]]` — these three
  packages are released as one family: an `@md-code/components` release that depends
  on a new `@md-code/styles` must not ship a stale styles version. `linked` keeps
  their versions aligned (all start at `0.0.0`, first release `0.1.0`).

`@md-code/utils` is deliberately **not** linked: it is already on its own `1.x`
line, and a linked group forces every member up to the highest resulting
version (which would drag `styles`/`components`/`sections` to `1.1.0` on the
first release instead of `0.1.0`). It is a plain dependency of `components`
and `sections`, so `updateInternalDependencies: "patch"` rewrites the internal
range when it changes. If the whole family should eventually share one version
line, lower `@md-code/utils` to `0.0.0` and add it back to `linked`.

The `@md-code/*` tool packages (`code-diff`, `follow-architecture`,
`*-uniqueness`) version independently and are already published.

The architecture plan (`../blabla.md` §13) recommends avoiding `fixed`/`linked`
unless there is a business reason. The reason here: the three `@md/*` UI
packages share one internal dependency graph (`components` → `styles`,
`sections` → `components` + `styles`) and are announced/tested together, so a
coordinated version line avoids intra-family peer drift. If the packages ever
diverge, drop the `linked` entry.
