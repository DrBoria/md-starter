A link that is just text on a surface: the browser follows the `href`, so it
works in any app, with no router behind it. The ink is the section content
colour, or the status the caller names (`$status`); the underline alone says
"link", and the hover is whatever the zone puts in
`effects.interaction.hover`. A caller whose block already reads as links — a
list of names, a panel action — passes `$underline={false}`: the rest state is
then plain text and only the hover changes.

Use `atoms/Link` instead inside a Next.js application — that one is
`next/link` and navigates through the router.

## Props

| prop      | type                      | meaning                                                       |
| --------- | ------------------------- | ------------------------------------------------------------- |
| `href`    | `string`                  | the target; every other anchor attribute passes through        |
| `$status` | `string`                  | a key of the zone's `colors.status` — the link's ink, else `colors.sectionContent` |
| `$underline` | `boolean`              | underline at rest (default `true`); `false` keeps only the zone's hover |
| `children`| `ReactNode`               | the link text                                                  |

## Example

```jsx
import { TextLink } from "@md-code/components/text-link";

<>
  <TextLink href="#/pair?id=f1">open diff →</TextLink>
  <TextLink href="#/group?id=g1" $status="accent">open pair →</TextLink>
  <TextLink href="#/group?id=g2" $underline={false}>a name in a list</TextLink>
</>
```

## Tokens read

`colors.sectionContent`, `colors.status.<key>.content`, `border.radius`,
`animation.speed.fast`, `animation.easing.standard`,
`effects.interaction.hover`.
