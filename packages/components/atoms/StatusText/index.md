A word the page paints by meaning: the zone's title weight over the ink of the
status the caller names, so a name and the mark it explains share one colour
(README §3.4). Use it for the label that must agree with a colour — a signal
name above a swatch, a lens beside its chip — instead of passing a colour in.

## Props

| prop      | type          | meaning                                                              |
| --------- | ------------- | -------------------------------------------------------------------- |
| `$status` | `string`      | a key of the zone's `colors.status` — the text's ink, else `colors.sectionContent` |
| `children`| `ReactNode`   | the word                                                            |

## Example

```jsx
import { StatusText } from "@md-code/components/status-text";

<>
  <StatusText $status="warn">Structure</StatusText>
  <StatusText>Signature</StatusText>
</>;
```

## Tokens read

`colors.sectionContent`, `colors.status.<key>.content`, `font.weight.title`.
