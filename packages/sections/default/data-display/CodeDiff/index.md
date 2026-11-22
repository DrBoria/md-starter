```jsx
import { CodeDiff } from "./CodeDiff";
import { gitBoard } from "./demo/git-board";
import { itemsBefore, itemsAfter } from "./demo/fixtures/git-items";

const board = gitBoard(itemsBefore, itemsAfter);

<div style={{ border: "1px solid currentColor", borderRadius: 8, overflow: "hidden" }}>
  <CodeDiff
    columns={board.columns}
    ribbons={board.ribbons}
    corridors={[120]}
    sync={[{ columns: board.columns.map((c) => c.id), axis: "xy" }]}
    config={{
      foldUnconnected: true,
      diffContext: 3,
      boardHeight: "420px",
      selectable: true,
    }}
  />
</div>
```

The same board with its own data and word-level anchors:

```jsx
import { CodeDiff } from "./CodeDiff";

const columns = [
  {
    id: "left",
    fold: false,
    rows: [
      { id: "1", plate: "1", text: "function clampValue(n, lo, hi) {" },
      { id: "2", plate: "2", text: "  if (n < lo) return lo;" },
      { id: "3", plate: "3", text: "  if (n > hi) return hi;" },
      { id: "4", plate: "4", text: "  return n;" },
      { id: "5", plate: "5", text: "}" },
    ],
  },
  {
    id: "right",
    fold: false,
    rows: [
      { id: "1", plate: "1", text: "function boundNumber(value, min, max) {" },
      { id: "2", plate: "2", text: "  if (value < min) return min;" },
      { id: "3", plate: "3", text: "  if (value > max) return max;" },
      { id: "4", plate: "4", text: "  return value;" },
      { id: "5", plate: "5", text: "}" },
    ],
  },
];

const ribbons = [
  {
    id: "sig",
    tone: "changed",
    label: "signature",
    ends: [
      { column: "left", rows: ["1"] },
      { column: "right", rows: ["1"] },
    ],
    anchors: [
      { column: "left", line: "1", from: 9, to: 19, duplicate: { column: "right", line: "1", from: 9, to: 20 } },
      { column: "right", line: "1", from: 9, to: 20, duplicate: { column: "left", line: "1", from: 9, to: 19 } },
    ],
  },
  {
    id: "body",
    tone: "duplicate",
    label: "body",
    ends: [
      { column: "left", rows: ["2", "3", "4", "5"] },
      { column: "right", rows: ["2", "3", "4", "5"] },
    ],
  },
];

<div style={{ border: "1px solid currentColor", borderRadius: 8, overflow: "hidden" }}>
  <CodeDiff
    columns={columns}
    ribbons={ribbons}
    corridors={[120]}
    config={{ foldUnconnected: false, boardHeight: "320px" }}
  />
</div>
```

Standalone (the board's own preset), exactly like the original package:

```jsx
import { Board, defaultTheme } from "./CodeDiff";
import { gitBoard } from "./demo/git-board";
import { itemsBefore, itemsAfter } from "./demo/fixtures/git-items";

const board = gitBoard(itemsBefore, itemsAfter);

<div data-parity="standalone" style={{ background: defaultTheme.paper, color: defaultTheme.text, fontWeight: 400, lineHeight: "normal" }}>
  <Board
    theme={defaultTheme}
    columns={board.columns}
    ribbons={board.ribbons}
    corridors={[120]}
    sync={[{ columns: board.columns.map((c) => c.id), axis: "xy" }]}
    config={{ foldUnconnected: true, diffContext: 3, boardHeight: "70vh", selectable: true }}
  />
</div>
```
