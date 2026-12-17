# outside-root

What this sheet proves: a file OUTSIDE the folder ESLint was started from is
processed, never dropped, when the config states it.

`app/` is the lint root. Its `eslint.config.cjs` names the sibling folder as the
rule's corpus (`{}` spreads no folder restriction and the `files` list names
`../ext/**/*.ts`), so `ext/canon.ts` is part of the corpus even though it sits
above the root. `ext/node_modules/x.ts` and `ext/dist/y.ts` are the same shape
but sit under the external folder's own ignores — they must not be reported, and
the canon file is a peer, never a finding of its own.

Expected: ONE `duplicate` finding, on the copy in `app/a.ts` at its declaration
line; nothing on `ext/canon.ts`, nothing under `ext/node_modules` or `ext/dist`.
Driven by `tests/references.test.ts` (the run starts in `app/`).
