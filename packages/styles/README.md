# Styles — typed styles and themes

> The global definition of styles in the application: the theme contract
> (`types.ts`), the themes (`themes/`), `ThemeProviderWrapper` and the CSS
> variables behind media queries. All global/reusable styles live here.

This document is the contract. The `STYLES` block of the repo-root
`architecture.yaml` enforces it on every ESLint run: what is written here is
what the linter demands from `packages/components`, `packages/sections`,
`apps` and this package itself.

---

## 1. Philosophy: code stores logic, not values

A developer translates the customer's thoughts into the machine's language.
Copying numbers and colours out of Figma into variables loses the context the
designer had when inventing them. A month later nobody remembers why this gap
is `9px` and not `8px`, or why the shadow is exactly `0 4px 8px`.

Rules:

1. **A variable is a meaning or an equation, not a value.**
   Not `offset-1 = 8px` but `offsets.betweenElements` — "the gap between
   elements". Not `9px` but a dependency like `screenWidth - columnWidth * 2`
   from which 9px falls out by itself. If a value can be derived from others,
   it is not stored — it is computed.
2. **Rhythm.** Every offset is a multiple of one number (`basicOffset` in
   `themes/offsets.ts`). `basicOffset` itself is only the origin point and is
   never used in components. Components use semantic offsets only: `page`,
   `section`, `betweenElements`, `elementContent`.
3. **Media queries live in one place.** `ThemeProviderWrapper` (`MediaProvider`)
   declares the CSS variables (`--offset-section`, `--height-header`, …) and
   overrides them per device. A component writes
   `padding: ${offsets.elementContent}` once — without a single `@media`.
   Device differences are theme data
   (`variables.offsets.*.{mobile,tablet,desktop}`), not component code.

   ```diff
   - Not
   ```

   ```jsx
   const Button = styled.button`
     @media (min-width: ${screens.mobile.width}px) {
       padding: ${offsets.elementContent.mobile};
     }
     @media (min-width: ${screens.tablet.width}px) {
       padding: ${offsets.elementContent.tablet};
     }
     @media (min-width: ${screens.desktop.width}px) {
       padding: ${offsets.elementContent.desktop};
     }
   `;
   ```

   ```diff
   + But
   ```

   ```jsx
   const Button = styled.button`
     padding: ${offsets.elementContent};
   `;
   ```

4. **No magic numbers.** A number in a component that the theme has never
   heard of is lost context. Either it is derived by a formula from existing
   variables, or it is a new meaning that belongs in a theme (see §7 — first
   check whether it is a theme, not a variable).

## 2. A theme is a logical construct, not "dark/light"

A theme here is **not a user colour preference**. A theme is a complete design
context for a situation a component finds itself in. Same system, same
components, but:

- **Patient discharge summary** (`paper`): a paper surface, a handwriting
  font, ink and blot effects on the text (`sectionContent`), highlighted
  rows. The same theme is used by the print component — and that is all.
- **Appointment page** (`minimal`): a flat background, strict lines, a plain
  readable font, black text, minimal buttons. Nothing extra, so the patient
  is not overloaded.

A component is configured **once**: it knows only the theme contract
(entities, offsets, fonts, effects). All the painting — offsets, fonts,
colours, shadows, silhouettes — comes from the theme. Switching themes
requires no component edits: a `ThemeProvider` is nested around the zone and
overrides the theme for the whole subtree.

The provider hands its `theme` prop down **as is**: a theme is a COMPLETE
`ThemeInterface`, never a patch, and nothing is merged — not with `baseTheme`,
not with an outer theme (`<provider> = <complete ThemeInterface>`). A variant is
written where it is defined (`{ ...baseTheme, … }`, or by spreading the token
tables of `themes/tokens/`), not as a partial object handed to a provider.

One case is **not** a theme: a **status** (`failed`, `approval`, …). A status
is an application-owned meaning, not a design context for a zone. But a theme
is a complete design context, so statuses are **not** one global palette for
the whole app either: **each theme carries its own** `colors.status` map
(§3.4), and a component resolves a status key against the theme of its nearest
`ThemeProvider`. A status never becomes a nested `ThemeProvider` of its own.

**The main law: as FEW variables as possible, but MORE themes.**
A new visual variant is a new theme (or a nested `ThemeProvider`), never a new
variable in the contract. The narrower the contract, the easier components
are to test (§8).

## 3. Entities: zones of application, not appearance

### 3.1. What an entity is

An entity is a **zone where styles apply**: a surface that has content on it.
Every entity is a **pair**:

- `entity` — the surface itself (background, shape, shadow, border);
- `entityContent` — what sits ON it (text, icons).

The pair is inseparable: **everything placed on `X` is painted with
`XContent`**. Content never picks its own colour and never sets its own
background. A surface never sets text colour directly — only through its
pair.

### 3.2. Naming rules

An entity name answers **WHERE it is used**, not WHAT it looks like.

Forbidden:

- `color-red-1`, `color-red-2`, `blue-500` — appearance instead of a zone;
- `color-brand`, `color-primary`, `color-secondary` — abstractions that do
  not say where to apply them;
- `small / medium / large`, `soft / strong` for zones — intensity scales
  instead of a zone (where is `small` and where is `medium`?);
- duplicates of one zone under several names (`overlay`, `overlayActive`,
  `overlayBackground` — one entity smeared over three variables).

A name is allowed only if a real page/component zone exists that cannot be
expressed by the existing entities or by a theme.

### 3.3. Entity catalog (the minimum)

| Entity | Surface (`entity`) | Content (`entityContent`) | Zone of application |
|---|---|---|---|
| `section` | background of a section/page/card | the main text and icons on it | any section: page, card, form, cell |
| `highlighted` | the accent surface | content on the accent | selection, active element, primary action, selected row |
| `overlay` | the layer above the page | content on that layer | dimming/backdrop under a modal or a drawer; **one** entity, not three |

That is the whole colour contract: two working pairs (`section`,
`highlighted`) and one service zone (`overlay`).

`disabled` is **not an entity** but a state (§4.3): a modifier of any zone,
described by `effects.interaction.disabled`. There is no
`disabled/disabledContent` pair in the contract (§5.1).

**Statuses are not entities either.** `error`, `warning`, `success`, `info` and
any other meaning the product invents are **application vocabulary**, not a
zone: they are keys of the optional open `colors.status` map each theme fills
in (§3.4). The catalog never grows a status row.

### 3.4. Where statuses, labels and other "meaning colours" go

The old `warningBackground / errorBackground / successBackground /
labelBackground …` tokens are **deleted**: they were a legacy hardcode where
every new status demanded new contract variables and a new `switch` in every
component (`Badge`, `Button`). Statuses now live **only** in each theme's open
`colors.status` map (§5.1), and `styles` ships **zero** status names.

A status is **not a variable and not an entity**. A status is a **meaning the
consuming application owns**. The styles package knows **zero status names**:
no status key called `error`, `warning`, `success` or `info` exists anywhere in
`packages/styles` — not in the contract, not in a theme, not in code (the old
`errorBackground`-style tokens are deleted, §5.1; they were never keys of the
status map). The vocabulary belongs to the application, not to the design
system.

The contract gives one **open, optional** map on **every theme**
(`ThemeInterface<TStatus extends string = string>`, §5.1):

```ts
colors: {
  // …
  status?: Partial<Record<TStatus, { background: string; content: string }>>;
}
```

A theme is a complete design context (§2), so the map is configured **per
theme, once for that theme** — not once for the whole application. Each theme
translates its own vocabulary into pairs; two themes of the same app may name
and paint statuses differently:

```ts
// viking theme — viking's own keys and palette
status: {
  approval: { background: '…', content: '…' },
  success:  { background: '…', content: '…' },
  failed:   { background: '…', content: '…' },
}

// liquidGlass theme — its own vocabulary, its own palette
status: {
  ok:      { background: '…', content: '…' },
  error:   { background: '…', content: '…' },
  pending: { background: '…', content: '…' },
}
```

Every zone `ThemeProvider` therefore receives **its own** map: the styleguide
demo builds one map per theme in
`components/theme-editor/demoStatusTheme.ts` and never injects one global map
into all themes.

A component reads that map in **one line** and knows no names:

```tsx
background: ${({ $status = "", theme }) =>
  theme.colors.status?.[$status]?.background ?? theme.colors.section};
color: ${({ $status = "", theme }) =>
  theme.colors.status?.[$status]?.content ?? theme.colors.sectionContent};
```

No `switch`, no `case`, no status type in the component. A new status is a new
key in that theme's map — **zero component edits** (§7).

#### The `StatusPair` channels, and zone chrome

A `StatusPair` carries **two required** channels — `background` (the surface of
the status) and `content` (the ink ON it) — plus **two optional zone channels**:
`hot` (the focused wash of the ONE chain under the pointer, painted uniformly)
and `paint` (the wash behind a standing text mark of this status). A theme that
omits them lets the component derive or fall back: `hot` → `content`, `paint` →
the zone's `highlighted` accent. They are optional so **every existing theme
compiles unchanged**; they are the per-palette, hand-tuned channels a plain zone
does not need.

A **zone theme** may also declare **chrome keys** in its own status map — e.g. a
code board's `edge` / `dim` / `faint` / `ribbon` muted greys. These are the
zone's **own vocabulary** ("zone themes carry their own subset", above), not
application meanings: the component reads them as fixed keys with a fallback to
the zone pair. This keeps hand-tuned chrome pixel-exact without inventing a
contract field — §7.3's derive-don't-store applies only when a value IS
derivable, and hand-tuned per-palette greys are not.

#### Typed statuses: per-theme keys, compile-time checks

Open by default, **narrowable** by the consuming application: a status key the
current theme does not declare is then a TypeScript error instead of a silent
fallback.

```ts
// @md-code/styles — the contract is generic over its status keys
export interface ThemeInterface<TStatus extends string = string> {
  colors: { status?: Partial<Record<TStatus, StatusPair>> };
}

/** Keys a given theme type declares; `string` when un-narrowed. */
export type StatusKeyOf<TTheme> = TTheme extends {
  colors: { status?: infer TStatusMap };
}
  ? keyof NonNullable<TStatusMap> & string
  : string;

/** App-wide form: the keys the app declared on `DefaultTheme`. */
export type ThemeStatusKeys = StatusKeyOf<DefaultTheme>;
```

The application declares its vocabulary **once** by augmenting
`styled-components`; components type their props through `StatusKeyOf<TTheme>`
and therefore accept exactly the app's keys:

```ts
// application styled.d.ts
declare module 'styled-components' {
  export interface DefaultTheme extends ThemeInterface<AppStatus> {}
}
```

```ts
// components — generic over the theme type, open by default
export type ButtonTone<TTheme extends DefaultTheme = DefaultTheme> =
  | 'active' | 'passive' | StatusKeyOf<TTheme>;
export interface BadgeProps<TTheme extends DefaultTheme = DefaultTheme> {
  $status?: StatusKeyOf<TTheme>;
}
```

- **The library stays open.** `TStatus = string`, so `@md-code/styles` and every
  app that does not augment `DefaultTheme` compile with any status string —
  the keystone template keeps compiling untouched.
- **An augmented app gets its own union.** Unknown keys fail: in the
  styleguide, `tone="doesNotExist"` / `$status="doesNotExist"` are errors.
- **Per-zone narrowing.** `DefaultTheme` is app-wide (the union of the app's
  themes), so a zone binds the components to its own theme type instead:
  `Badge<TTheme>` inside a generic `Zone<TTheme>` wrapper — a key from another
  theme is then an error in that zone. Proof, compiled with
  `@ts-expect-error` so an unused directive fails the build:
  `apps/_template-styleguide/types/status-typing.test.tsx`.

Rules:

- **The map is open by default.** Any key is legal until the app narrows
  `DefaultTheme`; a component never declares which keys exist. Props are typed
  `StatusKeyOf<DefaultTheme>`, which is `string` for an un-augmented app.
- **The map is optional.** A theme without statuses is a valid theme
  (`baseTheme` ships `status: {}`); every component then paints the plain zone
  pair.
- **Fallback is the zone.** A missing key is not an error at runtime: the
  element is painted as the zone it stands on (`section` / `sectionContent`).
- **Zone themes carry their own subset.** A nested theme of a zone (a code
  block, a patient card, a print surface) declares its own status map with
  only the keys that zone can show; keys it omits fall back to that zone's own
  colours. Same components, different status palettes per zone — no new
  variables, no new components.
- **One source per theme.** A theme's map is the single place its statuses are
  defined, so a key looks the same in every zone of that theme by
  construction: one source, zero copies across components. Another theme of
  the same app may paint the same key differently (that is the design
  context); a nested zone theme overrides its own subset only. A status that
  must look **absolutely identical** everywhere is declared in the theme's map
  and nested zones do not override it.
- **Never in `styles`.** This package ships no status key. A status key added
  here would make the design system the owner of the application's
  vocabulary — exactly the hardcode this section removes.

`tone` stays as **syntactic sugar** where it already exists (`Button`). A tone
is either one of the two contract meanings — `active` → the `highlighted`
pair, `passive` → the `section` pair — or a key looked up in the same map:
`tone="negative"` reads `colors.status?.negative` of the **nearest theme**. The
component does **not** define what "negative" means; that theme's map does. An
absent tone key falls back to the zone pair. `Badge`'s `$status` is the same
lookup under another prop name.

`label …` and `overlayActive` go the same way: the active state of a backdrop
is a **state**, described in `effects.interaction` (§4.3), not stored as a
separate colour; a "label" surface is a zone theme, not a new pair.

## 4. CSS properties split: entity / entityContent / states / layout

Every CSS property belongs to exactly one category. The category decides
where the value comes from and who may set it. TypeScript checks which FIELDS
a theme declares; whether the VALUE a field holds is legal CSS is checked by
the architecture linter's generic resolver, per theme (§5.6).

### 4.1. Entity properties (the surface)

Set on the zone's container. Values come from `colors.<entity>`, `border`,
`geometry`, `shadows`, `effects.texture` (one string: the theme's surface
texture), `offsets.elementContent`.

| Property | Value source |
|---|---|
| `background-color`, `background` | `colors.<entity>` |
| `background-image` | `effects.texture` (surface texture: paper, noise) |
| `border`, `border-width`, `border-color` | `border.size` + a pair colour (`<entityContent>` or `<entity>`) |
| `border-radius` | `border.radius` |
| `clip-path` | `geometry.shape` — the entity silhouette (§5.4) |
| `box-shadow` | `shadows.<zone>` (§5.2) |
| `padding` | `offsets.elementContent` |
| `width / height / min-* / max-*` | `elements.*` (through CSS variables) |
| `backdrop-filter` | `effects.texture`, when the theme is glass |

### 4.2. Content properties (entityContent)

Set on text/icons inside the zone. Values come from `colors.<entity>Content`
and `font`.

| Property | Value source |
|---|---|
| `color` | `colors.<entity>Content` |
| `fill`, `stroke` (icons) | `colors.<entity>Content` (or `currentColor`) |
| `font-family` | `font.family.text / title` — there is no `code` role: a code surface is a zone theme whose `text` role IS monospace (§6) |
| `font-size` | `font.sizes.*` (the only allowed scale — typographic, it is universal) |
| `font-weight` | `font.weight.text / title` — weight per typographic role |
| `text-transform` | `font.transform.text / title` — casing per typographic role |
| `letter-spacing`, `line-height` | `font.spacing` / the theme |
| `text-shadow` | `shadows.content` — the content effect: ink/blots, text glow (§5.2) |
| `text-decoration` | component semantics (a link), not the theme |

### 4.3. States (universal for any browser)

`hover`, `active`, `focus`, `disabled` are not entities and not colours. They
are states of any interactive element, described by the theme as a whole:
`effects.interaction.<state>` is a ready CSS fragment (transform, filter,
box-shadow, outline…). The component only attaches it to the selector:

```ts
&:hover  { ${({ theme }) => theme.effects.interaction.hover} }
&:active { ${({ theme }) => theme.effects.interaction.active} }
&:focus-visible { ${({ theme }) => theme.effects.interaction.focus} }
&:disabled { ${({ theme }) => theme.effects.interaction.disabled} }
```

Same place: `cursor`, `transition`, `opacity`. A component does not invent
its own "lift by 2px and brighten" — that is the theme's decision.

**`disabled` is a modifier of any entity, not a separate zone.** A button can
be disabled on `section`, on `highlighted`, or on a surface the application
painted with a `colors.status` key (§3.4). A fixed grey
pair cannot express that: "disabled primary" and "disabled passive" would
collapse into one grey, losing the meaning of the original zone. So
`interaction.disabled` is a derivative on top of the current pair (e.g.
`opacity + grayscale + cursor: not-allowed`), not stored colours (§1: derive,
don't store). If a theme needs exact solid disabled colours ("faded ink" in
`paper`), it writes `background-color`/`color` inside its own
`interaction.disabled` fragment; the contract does not grow.

### 4.4. Layout and environment (not entities)

| Property | Value source |
|---|---|
| `margin`, `gap` between sections | `offsets.page / section` |
| `gap` between elements | `offsets.betweenElements` |
| header, form, modal, sidebar sizes | `elements.*` |
| breakpoints | `screens.*` (only in `ThemeProviderWrapper`, never in components) |
| `z-index` | `zIndex.*` — one layer table shared by every theme (below) |
| `position`, `display`, `grid-template-*`, `flex-*` | component structure — the only thing a component decides itself |

The stack is ONE table for the whole library (`themes/tokens/zIndexes.ts`): a
theme does not carry a table of its own, and a declaration names a layer
instead of typing a number.

| Layer | What sits on it |
|---|---|
| `animatedElements` | ambient decoration under the page: textures, loading marks, animated washes |
| `content` | the page itself: every surface and every element in the normal flow |
| `overlay` | what covers the page while it is open: a menu, a scrim, a header pinned on scroll |
| `alert` | the topmost notice a user must read: alerts, toasts, tooltips, popovers |

## 5. The theme contract

This is the **current** contract, not a migration in progress: the rewrite is
complete and component code reads only these fields. Below is what stays and
what replaced the deleted legacy zones.

### 5.1. `colors` — entity pairs + the open status map

Stays: `section/sectionContent`, `highlighted/highlightedContent`,
`overlay`, and the **open, optional** `status`
map (the only place a status lives, §3.4):

```ts
colors: {
  section: string;
  sectionContent: string;
  overlay: string;
  highlighted: string;
  highlightedContent: string;

  // Application-owned meanings, PER THEME; `styles` knows no key in it (§3.4).
  status?: Partial<Record<TStatus, StatusPair>>;
}
```

`TStatus` defaults to `string` (the library is open, §3.4); an app narrows it
through its `DefaultTheme` augmentation, and each theme's map declares its own
keys. The map is empty in `baseTheme` (`status: {}`) — an abstract default that
paints nothing and lets every component fall back to its zone pair.

Deleted (the migration is complete; no component reads these):

- `warningBackground/Content`, `errorBackground/Content`,
  `successBackground/Content`, `labelBackground/Content`, `overlayBackground`,
  `overlayActive` — these were statuses and states stored as contract
  variables. Their concepts moved: every status became a key of that theme's
  `status` map (§3.4); `overlayActive` became `interaction` (§4.3); `label*`
  became a zone theme;
- `disabled/disabledContent` — disabled lives entirely in
  `effects.interaction.disabled` (§4.3): it is a state-modifier of any zone,
  not a zone of its own. Keeping it both as a colour pair and as an
  `interaction` state would describe one concept twice.

### 5.2. `shadows` — by zone of application, not by size

The old `small / medium / large` scale is **deleted**: it was a scale without
meaning — nobody knew which was which. Every reader has been migrated. A shadow
is now named only after the zone it applies to:

```ts
shadows: {
  section: string;      // shadow of a resting surface: card, section, control
  notification: string; // everything that floats ABOVE the page: modals, toasts, tooltips, dropdowns
  content: string;      // text-shadow of content: ink/blots (paper), text glow (viking)
}
```

`notification` needs no documentation: it floats — take it. `content` is the
only shadow placed on `entityContent`, not on a surface. If a zone needs a
different shadow in another design, that is another theme, not a new
variable.

### 5.3. `effects` — universal browser mechanisms only

`texture` and `interaction` are done right: they are basic things that exist
in any browser (a surface texture and element states). They stay, and
`interaction` gains the full set of states.

`texture` is **one CSS value**: the surface texture the theme paints
(`url(...)`, a gradient, a `blur(...)` for a glass theme) or `'none'` (the CSS
default). A component attaches it to the property that makes sense for that
theme — `background-image` for a paper/noise texture, `backdrop-filter` for a
glass theme (§4.1). Whether the value is legal for the property it reaches is
not the type's question: the linter's generic resolver checks it per theme
(§5.6).

```ts
effects: {
  texture: string;               // one complete texture value, or 'none'
  interaction: {
    hover: string;               // a CSS fragment of the state
    active: string;
    focus: string;
    disabled: string;            // replaces the disabled/disabledContent pair (§5.1)
  };
}
```

`glow` and `depth` with their `soft/medium/strong/small` scales are hardcode
and go away:

- **glow** is not a separate effect but a shadow/glow **in the accent
  colour**. The colour is already in the contract: `colors.highlighted`.
  The glow is derived, not stored: `box-shadow: 0 0 Npx ${theme.colors.highlighted}`
  (or `color-mix(in srgb, ${theme.colors.highlighted} 40%, transparent)` for
  transparency). A theme wanting a different glow changes `highlighted` or
  `interaction`, it does not breed `glow.soft/medium/strong`.
- **depth.inner** (an inset shadow, "pressed in") is either the
  `interaction.active` state (a press) or a zone shadow (`shadows.section`
  for a sunken input in a particular theme). No separate scale is needed.
- **depth.outer** is `shadows.section` / `shadows.notification` (§5.2).

Rule: an effect enters the contract only if it is a universal browser
mechanism (texture, state, zone shadow). Invented intensity scales — no.

### 5.4. `geometry` — the silhouette and the imprint

What it was: `geometry.radius` duplicated `border.radius`; `ragged` was a
`clip-path` of a torn edge (viking parchment); `cut` was a `clip-path` with cut
corners (used by viking modals). `border.cut` (`'10px'`) was the cut size the
polygon was built from. The whole group was **the silhouette of an entity
surface**, smeared over three fields plus a radius duplicate.

The contract is two fields:

```ts
type {
  shape: string;   // 'none' | polygon(...) | path(...) — the silhouette of any entity
  imprint: string; // 'none' (empty) | a ready CSS fragment placed into ::before/::after
}
```

`shape` — the silhouette itself. The name is `shape`, not `clipPath`: the
contract names the meaning (WHAT — the surface silhouette), not the CSS
mechanism (HOW — `clip-path`). The mechanism is a component/theme detail.

- `radius` lives only in `border.radius` (the duplicate is removed);
- `ragged` and `cut` are two special cases of one silhouette; a theme picks
  one `shape` for its surfaces;
- the cut size (`border.cut`) is a parameter of shape **generation** inside a
  theme, not a contract field; it belongs next to the silhouette, in the
  theme that builds it.

`imprint` — **what the object imprints on its surroundings**: an engraved
outline, an inner frame, the trace the object leaves on itself. It is one ready
CSS fragment (declarations only, no selector) that a component places into a
`::before`/`::after` pseudo-element. `'none'` is the empty string — the
pseudo-element then carries no declarations. Semantics:

- the fragment is **theme DATA**, computed inside the theme from that theme's
  own values (`geometry.shape`, `border.size`, `colors.highlighted`,
  `colors.sectionContent`, `border.radius`). A theme may build it from its own
  constants; a **component may not** — it only attaches `theme.geometry.imprint`
  to the pseudo-element, nothing more;
- the fragment carries the geometry of the impression itself
  (`content`, `position`, `inset`, `pointer-events: none`, `border`,
  `border-radius`/`clip-path`, `opacity`), so the component stays shape-agnostic;
- it is decoration of the surface, not a shadow and not a border: those stay in
  `shadows.*` and `border.*`.

A group with one or two fields is fine: empty "for the future" fields are
exactly the variable breeding §7 forbids. `border` stays: `radius` + `size` is
enough. If themes ever need another geometric characteristic, run the same
filter as for `effects` first:

1. is it a **dimension** of the zone (width/height/aspect-ratio)? → `elements.*`, not geometry;
2. is it a **border** property (rounding, thickness)? → `border.*`;
3. is it **derivable** from what exists (a shape generation parameter, a formula)? → computed inside the theme, not stored;
4. only an independent silhouette characteristic that really varies between
   themes earns a new field in `geometry` — plus an update of this README.

### 5.5. What we do not touch

`zIndex` (named layers), `border.radius/size`, `font` (families by purpose:
text/title — there is no `code` role, a code surface is a zone theme whose
`text` role is monospace — plus per-role `weight`/`transform` and the
typographic scale), `offsets` (semantic zones),
`variables` (numeric sources for CSS variables), `screens`, `elements` —
already follow the rules.

### 5.6. Typed fields, resolved values

The contract has **no CSS-value types and no value lists**. Every CSS-bearing
field is a plain `string`/`number`; the compiler checks the theme's STRUCTURE
(which fields exist, which status keys are legal via `TStatus`/`StatusKeyOf`),
and the linter checks the VALUES.

- **TypeScript checks theme STRUCTURE.** `ThemeInterface` says which fields a
  theme must declare (entity pairs, `geometry.shape`, `effects.texture`,
  `effects.interaction.hover/active/focus/disabled`, the status map, …) and
  which status keys a narrowed `DefaultTheme` allows. A missing field or an
  unknown status key is a compile error. It deliberately says nothing about
  the string inside a field.
- **CSS VALUES are validated by the architecture linter's generic resolver.**
  Every CSS declaration carries a `resolution` fact: its raw text, every
  concrete value it reaches after walking `var(--…)`, `calc(…)` and
  `${theme.…}` expressions down to the bottom, labelled with the theme and
  media variant each reading belongs to, plus the real CSS grammar's verdict
  and anything the resolver could not resolve. ONE invariant
  (`proper-css-values`, `architecture.yaml`) reports any declaration whose
  resolution contains an invalid reading or an unresolved part. There is no
  rule per property and no hardcoded value list: the grammar and the themes
  themselves are the source of truth, per theme.

So a typo is caught where it becomes CSS — after the theme value is
substituted — and a theme is checked against every property a component feeds
it to. The negative TYPE proof for the structure lives in
`TestingErrors/type-safety.test.ts` (with `@ts-expect-error`, so an unused
directive fails the build); value-level proofs are the resolver's and the
linter's, not TypeScript's.

## 6. How themes are componentised

A component folder stays flat and design-agnostic:

```
Component/
  index.tsx        // logic and markup, knows nothing about the visual
  styles.ts        // styled-components reading ONLY theme-contract fields
  index.md         // usage docs
```

`styles.ts` reads **only** the contract fields of §5 — entities
(`colors.section`/`sectionContent`, `highlighted`/`highlightedContent`),
`shadows.*`, `border.*`, `geometry.*`, `effects.*`, `font.*`, `offsets.*`,
`elements.*`, `zIndex.*`. It never branches on `theme.theme` and never contains
a per-theme fragment: there are **no `themes/` folders inside components** and
**no theme-name gates** (`theme.theme === 'viking' && …`) any more. That pattern
was the antipattern this rewrite removes — it turned every component into a
catalogue of designs and made a new design an edit in every folder.

Theme-specific decoration comes from **theme data**, not from component code:

- **silhouette and imprint** — `geometry.shape` gives the surface its outline;
  `geometry.imprint` is a ready `::before`/`::after` fragment the component
  attaches as-is (an engraved outline, a glass frame). The theme computed it
  from its own values (§5.4), the component only attaches it.
- **texture and states** — `effects.texture` is the surface texture (`none`, a
  `url`, a `blur`); `effects.interaction.hover/active/focus/disabled` are ready
  state fragments the component attaches to `:hover`/`:active`/`:focus-visible`/
  `:disabled`. A pressed-in look therefore lives ONLY in
  `interaction.active`, never in the resting styles.
- **shadows by zone** — `shadows.section` for a resting surface,
  `shadows.notification` for anything that floats above the page,
  `shadows.content` for a text-shadow on `entityContent` (§5.2).
- **typographic roles** — `font.family/weight/transform.{text,title}` decide the
  family, weight and casing per role; a component picks the role, not the font.

Tone/weight/size props (`$tone`, `$weight`, `$size`) are component semantics. A
tone maps onto the two contract pairs (`active` → `highlighted`, `passive` →
`section`) or onto a key of the application's open status map (§3.4); weight
and size map onto offsets. Never onto "colours in general".

### Zone themes: one situation, one nested provider

When a **subtree** is a different design situation, it gets its own **zone
theme** — a complete `ThemeInterface` (`{ ...baseTheme, … }` at the definition
site, §2) — and a nested `ThemeProvider` switches the whole subtree onto it
(§2). The component stays
unchanged: it keeps reading `theme.font.family.text`, `theme.colors.section`,
etc.; only the provider above it changed.

The reference case is `packages/styles/themes/codeEditor.ts`: a code surface is
its own situation, so both of its font roles resolve to `monospace` (there is no
`code` family in the contract). `HtmlEditor` nests
`<ThemeProvider theme={codeEditor}>` around the editor surface only — the Save
button stays outside, because it is page UI, not part of the code zone:

```tsx
<ThemeProvider theme={codeEditor}>
  <CodeEditorContainer>
    <CodeEditor />
  </CodeEditorContainer>
</ThemeProvider>
<Button text="Save changes" onClick={onSave} />
```

The component itself is untouched by the switch: `styles.ts` still reads
`theme.font.family.text`, which now resolves to monospace inside the zone.

### The zone themes in the box

Every zone follows ONE rule — it changes values, never field names, and a deeper
surface is the SAME field one step deeper (`colors.section` under a panel that
sits on `colors.section`), so a component never learns that a zone exists.

| zone theme | the situation it dresses | what it changes |
| --- | --- | --- |
| `codeEditor` | a light, standalone editor | both font roles resolve to monospace |
| `codeBoard` | a code board on a dark page | dark surfaces (`colors.section` `#1e1f22`, `overlay` `#2b2d30`), a wash behind painted ranges, its own status map (`added`, `removed`, `changed`, `conflict`, …) |
| `pairTheme` | the comparison board of two to five code columns | inherits `codeBoard`: paper `#171f2e`, the panel one step deeper `#121722`, the lane ribbon and the editor inks |
| `reportTheme` | a dense report page of cards | page `colors.section` `#0b0e14`, raised cards `colors.overlay` `#171f2e`, hairline `status.edge`, focus `highlighted`, and its own status map (the hues, the chrome trio `edge`/`dim`/`faint`, `same`/`differs`) |
| `reportPanelTheme` | a card ON that page — what `atoms/Surface` nests when it is given a `theme` | `reportTheme` with `colors.section` one step deeper (`#121722`); every other field identical |

`reportPanelTheme` is the rule in its purest form: it is `reportTheme` with ONE
field one step deeper, so a card's children read `colors.section` and get the
card's colour without naming the card.

## 7. Checklist: a new variable or a new theme?

Before adding anything to `types.ts`:

1. Is it a new **visual variant** of an existing zone? → a **THEME** (a new
   file in `themes/` or a nested `ThemeProvider`), no new variables. A
   **status** is neither: it is a key of the application's open `colors.status`
   map (§3.4) — the design system stores none of it.
2. Is it a **state** (hover/active/focus/disabled/selected)? →
   `effects.interaction` or a derivative of an entity pair, not a new colour.
3. Is it **derivable** from what exists (a formula, `calc`, `color-mix`, a
   multiple of the rhythm)? → compute it, do not store it.
4. Is it a genuinely **new zone of application** missing from the §3.3
   catalog and inexpressible as a theme? → only then a new
   `entity/entityContent` pair with a zone name. Update the catalog in this
   README.
5. Does the name pass the "WHERE, not WHAT" check? No `red`, `primary`,
   `brand`, `small/medium/large` for zones.

Every extra variable is a new `switch` in every component and a new case in
every test. Every new theme is zero component edits.

## 8. Why: testing

A component depends on a **fixed narrow contract**, not on a design:

- a component is tested once: layout, semantics, pair attachment
  (`section → sectionContent`), state attachment. A design change does not
  break its tests;
- themes are tested separately and cheaply: a snapshot/visual run of the same
  component set under every theme (`paper`, `minimal`, `viking`,
  `liquidGlass`) and under different `colors.status` maps; their values are
  already validated by the compiler (§5.6), so a visual run never debugs a
  non-existent CSS value;
- the hardcode ban in components (§4, §6) guarantees all the painting lives
  in themes — and is verified there.

If a component cannot be tested without knowing a concrete design, hardcode
has leaked into the component and must go back into a theme.
