# changed-island

What this sheet proves: a file that changed on disk makes its whole island stale;
the pass re-reads those files only and leaves the rest of the stored graph
untouched. The answer after the change is the answer the change implies.

`a.ts` and `b.ts` hold two interfaces of one shape — the duplicate pair.
`lead.ts` imports `a.ts`, so `lead.ts`, `a.ts` and `b.ts` are one island. When
`lead.ts` changes, the whole island is stale and the pass re-reads those three
files; the pair in `a.ts`/`b.ts` is re-normalized and answers the same.

Expected: ONE `duplicate` finding on `a.ts` at its declaration line. Driven by
`tests/references.test.ts` (the `changed-island` case runs the sheet and a
second pass over the same folder — the index kept — and compares them).
