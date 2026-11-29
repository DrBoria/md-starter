```jsx
import { CodeView } from ".";
import { ThemeProvider } from "styled-components";
import { codeEditor } from "@md-code/styles";

const sample = `export const sum = (a: number, b: number): number => {
  return a + b;
};`;

<ThemeProvider theme={codeEditor}>
  <CodeView code={sample} lang="typescript" />
</ThemeProvider>
```

A titled snippet shows the head caption above the scrollable body:

```jsx
import { CodeView } from ".";
import { ThemeProvider } from "styled-components";
import { codeEditor } from "@md-code/styles";

const sample = `interface User {
  id: string;
  name: string;
}`;

<ThemeProvider theme={codeEditor}>
  <CodeView title="src/models/user.ts" code={sample} lang="typescript" max="220px" />
</ThemeProvider>
```

A bad/good pair uses the theme's `colors.status` map: `tone="bad"` and
`tone="good"` paint the frame and the ✓/✗ mark from those status pairs.

```jsx
import { CodeView } from ".";
import { ThemeProvider } from "styled-components";
import { codeEditor } from "@md-code/styles";

const before = `const total = items.reduce((a, b) => a + b);`;
const after = `const total = items.reduce((a, b) => a + b, 0);`;

<ThemeProvider theme={codeEditor}>
  <div style={{ display: "grid", gap: "1rem" }}>
    <CodeView title="before" tone="bad" code={before} lang="typescript" note="Initial value missing: throws on an empty list." />
    <CodeView title="after" tone="good" code={after} lang="typescript" note="Seed the accumulator with 0." />
  </div>
</ThemeProvider>
```

Matched lines tint the exact ranges (relative to the snippet's first line) and
title them with `why`:

```jsx
import { CodeView } from ".";
import { ThemeProvider } from "styled-components";
import { codeEditor } from "@md-code/styles";

const snippet = `function clamp(n: number, lo: number, hi: number) {
  if (n < lo) return lo;
  if (n > hi) return hi;
  return n;
}
const value = clamp(input, 0, 100);`;

<ThemeProvider theme={codeEditor}>
  <CodeView
    title="inferred: clamp"
    code={snippet}
    lang="typescript"
    matched={[
      { from: 1, to: 2, why: "guards the input range" },
      { from: 5, to: 5, why: "call site" },
    ]}
  />
</ThemeProvider>
```
