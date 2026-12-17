# removed-file

What this sheet proves: a file REMOVED between passes is dropped from the
corpus, and the answer after the removal is the answer the removal implies.
No stale row survives: the pass that reads the folder after the file is gone
does not report the missing file and does not report the survivor as a
duplicate of nothing.

`a.ts` and `b.ts` hold two interfaces of one shape — the duplicate pair. The
first pass reports the duplicate on `a.ts`. The second pass runs over the same
folder after `b.ts` is removed: `a.ts` has no peer, so no `duplicate` is
reported on it, and no message is printed for `b.ts` either.

Expected: ONE `duplicate` finding on `a.ts` on the first pass, and NOTHING on
the second pass. Driven by `tests/references.test.ts` (the `removed-file` case
removes `b.ts` between the two passes and asserts the survivor is no longer a
duplicate).
