# VISUAL ACCEPTANCE CRITERIA — unified for ALL 3 eslint-rule reports (utils-uniqueness, entities-uniqueness, component-uniqueness) + follow-architecture overview.

User-mandated; machine-checkable in browser (`isPointInFill` / `getBoundingClientRect` probes), NOT element counts.
Exported from the previous agent session's memory (`memory/repo/visual-acceptance-criteria.md`) so the laws survive the editor migration.

## Geometry (corridor between code columns)
1. ONE ribbon mechanism: green (one-sided) = SAME closed path/waist/slot as red; only difference = second end is a thin tip in an EMPTY inter-line gap on the opposite column, HUGGING the opposite block (gap above its first row if member above, below its last row if below). Never mid-air, never below code, never over a row. No private stub geometry.
1b. USER REFINEMENT (2026-11-23, arrows screenshot): green runs STRICTLY PARALLEL to the red lane of the SAME BLOCK — its tip enters the inter-line gap IMMEDIATELY adjacent to that block's boundary row (directly above its first / below its last matched row). NO folded rows, NO other rows, NO large vertical gap between the green tip and the red block it belongs to. Its plateau slot sits NEXT TO the red lane's slot of that block, not in a distant part of the corridor.
2. Lanes PARALLEL, never through each other: plateau = middle 60% of corridor, disjoint packed slots (bounded: within lane span ± rowHeight; shrink thickness, never staircase/dive). Max 2 fills at any corridor point (3 absolute ceiling in edge zones); each ribbon ≥70% of its corridor area NOT covered by later fills.
3. Adjacent matched rows GLUE into one block/segment in ALL tabs (step ≤1 both sides); different heads stay separate; a gap of only break-rows still one lane with %.
3b. USER LAW, TWO SEPARATE AXES (2026-11-24):
  AXIS 1 — PAIRING (horizontal, left↔right): a correspondence is valid iff the two rows' TEXT is identical (normalized), or an engine fact for heads/types. Positional k-th↔k-th cross-text pairing FORBIDDEN.
  AXIS 2 — GLUING (vertical, between consecutive valid pairs): adjacent valid pairs whose RIBBON CAPTIONS are the same text/category MUST glue into ONE lane = ONE ribbon block = ONE caption. The identity that commands gluing is the CAPTION identity, NOT the identity of consecutive source rows. Never glue across different captions.
3e. ACCEPTANCE MUST ASSERT BOTH AXES on every rule/tab: (a) every multi-row segment's pairs are cross-identical (axis 1); (b) NO two adjacent lanes share the same caption text (axis 2); (c) one caption per glued block.
3g. WALL LAW (owner 2026-11-25, supersedes "Algorithm A" windows/reorder/cap): unit ≠ block. A ribbon-unit = ONE fact (own id/ends/hover — grouping never touches it; in-row highlights unchanged). A block = PURE VISUAL SUGAR. WALL = walk every unit's REAL row interval of the corridor (both columns, ONE vertical axis) top-down; neighbours stay in one wall while fewer than RIBBON.WallGapRows (=2) rows between them are uncovered by ANY unit (interleaved other-key lanes are NOT a gap; a fold hiding count rows adds count-1 uncovered). BLOCK = all units of one wall with the same key (label+tone; different % = different key; null label never groups). No windows, no reorder, no cap, no modes. Blocks of one wall divide it evenly top-down by first row; every unit of a block gets the ABSOLUTE plateau centre (MeasureArgs.plateau). Caption budget k = max(withGap, withoutGap). Band NEVER grows. Verified eu mst=3 blocks (was 10), cart=2 (was 3), metadata values=1 (was 2), releaseGate values=2, uu clamp↔bound=5 blocks all captioned. Commit e5ab1ff.
3h. ONE-ALPHA + HOVER-SOURCE LAWS (owner 2026-11-25, "свечение сливается"; commits b52672c + c808efd). TRANSLUCENT FILLS NEVER STACK: every shape of one colour in a corridor lives in ONE `<g data-paint="color@alpha" opacity>`; shapes carry the bare colour (`splitAlpha`). A block's flat body is painted ONCE (`data-block-plateau`); its units paint only SLEEVES (`sleevePath`). Measure with real pixels (rasterize SVG→canvas; 1 red layer over board = rgb(63,42,49), 2 layers = rgb(94,52,58)) — NOT with bounding boxes. HOVER SOURCE: hovering a CODE ROW/WORD lights ONLY that unit (its sleeves, its words, its twin) AND its own THIN LANE through the block body (`[data-unit-lane]`, one rowHeight, centred in the slot); hovering the block BODY/CAPTION lights the WHOLE block and paints NO word highlights. Block hotness = `hotBlock` (from `hoverSourceOf`), never `hotRibbon`. Three hover channels: row/word → unit; sleeve → unit; body/caption → whole block.
3f. USER FINAL LAW (2026-11-24): ONE GENERIC COLUMN RULE, in EVERY column of the board (code, snapshots, match, tree — ANY): adjacent rows with IDENTICAL normalized text (100% — 99% is DIFFERENT) MERGE into ONE row/part of that column. This lives in the column component itself (`columns/merge.ts`), keyed ONLY on row-text identity+adjacency; no knowledge of tab/report/position/semantics. Acceptance: identical adjacent rows unmerged in ANY column = violation; different-text rows merged = violation.
3c. USER LAW (2026-11-24): a ribbon NEVER breaks inside a 100%-matched range. Word/range correspondence is computed IN THE COLUMN, not by gluing marks at board level.
3d. USER LAW (2026-11-24): NO ribbon path or caption pixel above the first row / below the last row of the board. Packer slots HARD-CLAMPED to [first row top, last row bottom]; overflow shrinks thickness, never escapes.
4. Captions: EVERY segment labeled; clamped to corridor width (truncate … + <title>); ZERO pixels over code; ZERO caption-caption overlap; captions in TOP layer; glyph box (~14px) fits inside its slot.

## Hover (one-chain rule)
5. Idle: ZERO outlines/strong marks.
6. Hover a word → ONLY the narrowest-anchor chain lights. Hover a row → most-specific ribbon naming it. Hover caption/connector → same chain.
6b. ONLY the piece you point at lights, in EVERY tab and EVERY rule. (a) RIBBON/caption/connector → that ribbon's WHOLE chain. (b) WORD → the lane whose NARROWEST anchor covers that word + the twin range opposite. (c) `ABC` in `const ABC` → the exact declaration lane marking `ABC`. (d) TREE ROW → that block's lane only, never the enclosing func block. (e) GROUP HEADER → its members.
7. char offset for word anchors = parser column space (row TEXT only, plate excluded).
8. Return-lane marks = the return EXPRESSION range only, never the whole .then-chain body.

## Text content & bounds
12. NO REDUNDANT TEXT in captions: never write what the reader sees in code. Captions carry only the category name and the % when partial.
13. TEXT NEVER CROSSES ITS BOUNDS anywhere (code cells, tree cells, captions, legends, counters). Ellipsis/clamp inside own cell.

## Verification protocol
9. Nothing counts until personally browser-verified: pixel probes + screenshots idle AND hover, on ALL 4 tabs (Signature/Structure/AST/Control flow) of a representative pair + a crowded pair.
9b. BOTH FOLD STATES (folded AND revealed) — ribbons identical and behaving identically in both states.
10. Rebuild chain after any src edit: sections tsc+vite → 3 bundles → overviews → reload page. Stale bundle = old UI.
11. Weights default: sig .2 / struct .3 / ast .35 / cf .25 (sum 1.1, normalized).
