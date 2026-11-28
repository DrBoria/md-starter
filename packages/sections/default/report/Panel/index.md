```tsx
import { Panel } from "@md-code/sections/default/report/Panel/index.js";

<Panel heading="Findings (136)" actions={<span>sorted by confidence</span>}>
  <FindingsTable data={data} />
</Panel>;
```

The report's card: a `Surface` on the panel zone — the raised surface of a
report screen. It takes the surface's own props (`heading`, `actions`,
`$status`, `children`) and adds nothing; the theme it nests is the report's
paper, decided here and nowhere else in the section.

Use `Panel` for every raised box on a report screen. A screen never imports
`Surface` directly, so the paper of the whole report is one edit in this folder.
