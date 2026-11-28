```tsx
import { Prose } from "@md-code/sections/default/report/Prose/index.js";

<Prose>
  <PlainText $tone="dim">{note}</PlainText>
</Prose>;
```

The report's prose zone. A report screen is a page of DATA: the report zone
(`styles/themes/zones/report.ts`) resolves the `font.family.text` role to the
monospace stack and `font.family.title` to the sans one, so a plain-text atom —
`PlainText` and anything else that reads the `text` role — comes out in
monospace. A sentence ABOUT the data (a note under a panel, a legend line, the
explanation of a threshold) is prose, not data: this provider nests the zone with
both font roles resolved to the zone's own `title` family (README §6, "one
situation, one nested provider"), so the atoms inside keep reading
`theme.font.family.text` and still land in the sans face.

The provider renders no element of its own: it only changes the theme the
subtree reads, exactly like `Panel` changes the paper.

Use `Prose` around every block of running text on a report screen, and keep it
away from data: paths, util names, scores, signatures, table cells and column
captions stay outside it and keep the monospace face of the zone.
