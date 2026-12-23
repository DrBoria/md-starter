# Screenshots

Captures of the tool reports, used as previews in the root [`README.md`](../../README.md) and
in the package READMEs. All taken on 2026-11-29 from this repository.

| File | What is on it | Date |
| --- | --- | --- |
| `fa-overview.png` | `@md-code/follow-architecture` — the Overview tab of the report built 2026-11-29 3:20:37 PM (1620 files scanned, 35 nodes, 27 entities, 21 rules, 1070 findings) | 2026-11-29 |
| `fa-graph.png` | `@md-code/follow-architecture` — the Graph View of the `theme` entity (`#/graph?entity=theme`, 25 entities · 112 relations): each box lists its relations as rows with their counts, the trunk leaves the box edge; same 3:20:37 PM build | 2026-11-29 |
| `uu-overview.png` | `@md-code/utils-uniqueness` — summary of a run over `packages/utils` (1621 files, 9561 app utils vs 200 canonical, 127 findings) | 2026-11-29 |
| `cu-overview.png` | `@md-code/component-uniqueness` — summary of a run over components, molecules and sections (1602 files, 469 app components vs 120 canonical, 34 findings) | 2026-11-29 |
| `eu-overview.png` | `@md-code/entities-uniqueness` — summary of a run over `packages` (1705 files, 1833 entities, 1847 findings) | 2026-11-29 |

Each capture is a 1600×1000 PNG taken with the headless Chromium shell
(`--window-size=1600,1000`, device scale factor 1) after the report finished rendering.
The two Follow Architecture captures were taken from `.artifacts/fa-ribbons2/overview-1601.html`
(the 3:20:37 PM build, the tree layout), not from the older `reports/architecture/overview.html`.
