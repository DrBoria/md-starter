# cold-warm

What this sheet proves: a COLD pass builds the index and answers; a WARM pass
over the same folder — the index the cold pass wrote kept in place — answers the
same.

`a.ts` and `b.ts` hold two interfaces of one shape. The first run is cold: no
`node_modules/.cache/md-code/index.sqlite` exists, the shell builds the index
and reports the duplicate. The second run is warm: the index is still there, so
the shell reuses it and reports the same duplicate.

Expected: the SAME `duplicate` findings on the cold and the warm pass, one per
copy, at each declaration line. Driven by `tests/references.test.ts` (the
`cold-warm/index-kept-on-second-pass` case runs both passes and compares them).
