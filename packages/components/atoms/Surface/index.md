```jsx
import { Surface } from "@md-code/components/surface";

<Surface heading="Findings" actions={<span>136</span>}>
  <p>Rows go here.</p>
</Surface>;
```

With `$status` the card takes the left stripe in that status key's content ink:

```jsx
<Surface heading="Findings" $status="danger">
  <p>Rows go here.</p>
</Surface>;
```

The surface paints itself with the theme it is inside. A caller that needs the
card on another surface value passes that zone theme, and only that box switches:

```jsx
<Surface heading="Findings" theme={panelTheme}>
  <p>Rows go here.</p>
</Surface>;
```
