A compact inline pill naming a short fact, or a filter that toggles. It reads
one `colors.status` pair of the nearest zone: the pair's background as the tint,
its content as the label ink, its paint as the ring. Without `$status` it falls
back to the zone's neutral `edge` chrome. `$active` is the chosen state (the
zone's highlight pair) — it shows a state, never a colour of its own.
`as="button"` makes it a control: a `<button type="button">` that takes every
button attribute.

## Props

| prop        | type                | meaning                                                      |
| ----------- | ------------------- | ------------------------------------------------------------ |
| `$status`   | `string`            | a key of the zone's `colors.status` map; tints and inks the pill |
| `$nowrap`   | `boolean`           | keep the label on one line inside a wrapping row              |
| `$active`   | `boolean`           | the chosen pill: `colors.highlighted` / `colors.highlightedContent` |
| `as`        | `"span" \| "button"`| a label (default) or a control                                |

## Example

```jsx
import { Chip } from "@md-code/components/chip";

<>
  <Chip>Neutral</Chip>
  <Chip $status="danger">Error</Chip>
  <Chip $status="warn" $nowrap>
    Slow
  </Chip>
  <Chip as="button" $active onClick={() => pick("all")}>
    all (12)
  </Chip>
</>
```

## Tokens read

`colors.status[*].background | .content | .paint`, `colors.status.edge`,
`colors.highlighted`, `colors.highlightedContent`, `colors.sectionContent`,
`colors.section`, `border.size`, `border.radius`, `font.sizes.small`,
`font.weight.title`, `font.spacing`, `offsets.elementContent`.
