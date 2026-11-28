```jsx
import { ScorePanel } from ".";

<ScorePanel
  heading="Why this score"
  status="danger"
  value={0.82}
  valueLabel="confidence"
  thresholds={[
    { label: "high", value: 0.62 },
    { label: "low", value: 0.4 },
  ]}
  parts={[{ key: "name", label: "name", score: 0.9, weight: 0.4, contribution: 0.36, applied: true }]}
  notes={[{ text: "the same name was already declared", status: "warn" }]}
  action={{ mark: "Fix.", text: "use the existing declaration" }}
/>
```

The full reading of a score: the value and its caption, the thresholds it is
read against, one row per part (its score, weight and share, with the facts
behind it), the sentences that explain the number and what to do about it.

All numbers arrive computed; the panel formats them (`0.82` → `0.82 (82%)`) and
never recomputes. `valueLabel` captions the number (`score` by default) and
`action.mark` opens the final sentence — both are words, so the caller supplies
them. Every colour is a key of the zone's `colors.status` map.

For the compact form — one chip per part — use `@md-code/components/score-pills`.
