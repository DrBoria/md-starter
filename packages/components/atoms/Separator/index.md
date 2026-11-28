A horizontal rule: one complete border-size tall, spaced by the section rhythm
and painted in a muted 25% mix of the section content colour — the shared muted
line every zone uses for a neutral break (the baseline's viking gradient plus
diamond decoration had no contract field).

A caller that knows the meaning of the block it separates names a status key
instead, and `$dashed` turns the rule into the hairline between the entries of a
list.

## Props

| prop      | type      | meaning                                                                 |
| --------- | --------- | ----------------------------------------------------------------------- |
| `$status` | `string`  | a key of the zone's `colors.status` — the rule's ink, else the muted 25% mix |
| `$dashed` | `boolean` | dashed hairline in the inner element rhythm (a list entry) instead of a solid section break |

## Example

```jsx
import { Separator } from "@md-code/components/separator";

<>
  <Separator />
  <Separator $dashed $status="edge" />
</>;
```

## Tokens read

`colors.sectionContent`, `colors.status.<key>.content`, `border.size`,
`offsets.section`, `offsets.elementContent`.
