```jsx
import { ScorePills } from ".";

<ScorePills
  items={[
    { key: "name", label: "name", value: 0.82, status: "accent" },
    { key: "body", label: "body", value: 0.41, status: "warn" },
  ]}
/>
```

The compact form of a score: one chip per part, showing the part's short label
and its value with two decimals. Use it where a full `@md-code/components/score-panel`
does not fit — a table row, a card corner.
