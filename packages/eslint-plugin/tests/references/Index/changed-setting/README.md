# changed-setting

What this sheet proves: the index is NOT rebuilt when a SETTING changes. A
changed setting must not re-read a file and must not rebuild the stored graph;
it only runs the rule's workflow again over the stored data.

`a.ts` and `b.ts` hold two interfaces of one shape. The first run answers the
duplicate with the default setting. The second run widens the rule's
`entitiesFolder` option — a changed setting. The index the first pass wrote is
kept, so the second pass does not rebuild it; it runs the workflow again over the
same stored data and answers the same.

Expected: ONE `duplicate` finding on `a.ts` at its declaration line on both
passes. Driven by `tests/references.test.ts` (the `changed-setting` case runs
the default pass and a widened-setting pass over the same folder and compares
them).
