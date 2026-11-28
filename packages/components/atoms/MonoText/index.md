A path, an id or a fragment printed so it reads as source, not prose: the
zone's `text` role is monospace, and long ids wrap instead of stretching the
card. `$tone` picks the ink: the section content (default) or one of the zone's
two chrome inks for a secondary fragment — `dim` for a value that is merely
secondary, `faint` for the quietest fragment, the path under a name.

## Props

| prop    | type                             | meaning                                                    |
| ------- | -------------------------------- | ---------------------------------------------------------- |
| `$tone` | `"default" \| "dim" \| "faint"` | section ink (default), or the zone's dim / faint chrome ink |
| `$size` | `"regular" \| "small"`           | the body step (default) or the dense step of a table row   |
| `as`    | `React.ElementType`              | the element it prints as (default `code`); `p` for a paragraph of source text |

## Example

```jsx
import { MonoText } from "@md-code/components/mono-text";

<>
  <MonoText>src/parser.ts:42</MonoText>
  <MonoText $tone="dim">0.00</MonoText>
  <MonoText $tone="faint" $size="small">
    src/parser.ts:42
  </MonoText>
</>
```

## Tokens read

`font.family.text`, `font.sizes.regular`, `font.sizes.small`,
`colors.sectionContent`, `colors.status.dim.content`, `colors.status.faint.content`.
