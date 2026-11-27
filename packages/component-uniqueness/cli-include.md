# Component duplicates (component-level funnel)

Scanned 1 app file(s), 1 app component(s) against 109 canonical component(s).

Found 1 duplicate component(s) and 0 similar component(s).

## Error (confidence ≥ error threshold) (1)

| Id | Local component | Location | Canonical | Canonical location | Confidence | Top signal | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `duplicate:packages/component-uniqueness/tests/duplicates/FullBadgeDup.tsx#FullBadgeDup=>packages/component-uniqueness/tests/NOT_duplicates/Badge.tsx#Badge` | FullBadgeDup | `packages/component-uniqueness/tests/duplicates/FullBadgeDup.tsx:3` | Badge | `packages/component-uniqueness/tests/NOT_duplicates/Badge.tsx:3` | 0.48 | Structure | Replace `FullBadgeDup` with `Badge` from `packages/component-uniqueness/tests/NOT_duplicates/Badge.tsx` — they are the same component. |

### Why each one matched

- **FullBadgeDup** — `FullBadgeDup` duplicates canonical `Badge` — 0.48 (49%) confidence. Use the canonical component instead.
  scores  Structure 100%  ·  Styles 33%  ·  Behavior 0%  ·  Accessibility 0%  ·  Framework 0%  ·  Name 35%
  Structure  100%  structure (tree)
    chain 4/4  ·  quality 100%  ·  CSS agreement 100%
    matched nodes  span, svg, circle, span
  Styles  33%  styles (1/1 properties agree across 3 node pair(s))
    span  font-size: var(--text-xs)
  Accessibility  0%  1 shared a11y token(s)  (1↔1)
    shared  aria-hidden:true
  Name  35%  FullBadgeDup ↔ Badge
    match  fuzzy-name  ·  word overlap 0%
  **Fix** — Replace `FullBadgeDup` with `Badge` from `packages/component-uniqueness/tests/NOT_duplicates/Badge.tsx` — they are the same component.
