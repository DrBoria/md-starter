# Component duplicates (component-level funnel)

Scanned 165 app file(s), 165 app component(s) against 109 canonical component(s).

Found 18 duplicate component(s) and 32 similar component(s), plus 12 component(s) grouped under 4 potentially missing component(s), plus 59 raw-html element(s), plus 31 copied part(s).

## Error (confidence ≥ error threshold) (18)

| Id | Local component | Location | Canonical | Canonical location | Confidence | Top signal | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `duplicate:packages/component-uniqueness/tests/duplicates/structure/flow/ZeroState.tsx#ZeroState=>packages/component-uniqueness/tests/NOT_duplicates/structure/flow/EmptyInbox.tsx#EmptyInbox` | ZeroState | `packages/component-uniqueness/tests/duplicates/structure/flow/ZeroState.tsx:12` | EmptyInbox | `packages/component-uniqueness/tests/NOT_duplicates/structure/flow/EmptyInbox.tsx:9` | 0.77 | Structure | Replace `ZeroState` with `EmptyInbox` from `packages/component-uniqueness/tests/NOT_duplicates/structure/flow/EmptyInbox.tsx` — they are the same component. |
| `duplicate:packages/component-uniqueness/tests/duplicates/a11y/PressableAction.tsx#PressableAction=>packages/component-uniqueness/tests/NOT_duplicates/a11y/PrimaryAction.tsx#PrimaryAction` | PressableAction | `packages/component-uniqueness/tests/duplicates/a11y/PressableAction.tsx:11` | PrimaryAction | `packages/component-uniqueness/tests/NOT_duplicates/a11y/PrimaryAction.tsx:8` | 0.74 | Structure | Replace `PressableAction` with `PrimaryAction` from `packages/component-uniqueness/tests/NOT_duplicates/a11y/PrimaryAction.tsx` — they are the same component. |
| `duplicate:packages/component-uniqueness/tests/duplicates/behavior/ActionButton.tsx#ActionButton=>packages/component-uniqueness/tests/NOT_duplicates/behavior/SubmitControl.tsx#SubmitControl` | ActionButton | `packages/component-uniqueness/tests/duplicates/behavior/ActionButton.tsx:9` | SubmitControl | `packages/component-uniqueness/tests/NOT_duplicates/behavior/SubmitControl.tsx:8` | 0.72 | Structure | Replace `ActionButton` with `SubmitControl` from `packages/component-uniqueness/tests/NOT_duplicates/behavior/SubmitControl.tsx` — they are the same component. |
| `duplicate:packages/component-uniqueness/tests/duplicates/mui/MuiFormOverrideDup.tsx#MuiFormOverrideDup=>packages/component-uniqueness/tests/NOT_duplicates/mui/MuiFormOverride.tsx#MuiFormOverride` | MuiFormOverrideDup | `packages/component-uniqueness/tests/duplicates/mui/MuiFormOverrideDup.tsx:36` | MuiFormOverride | `packages/component-uniqueness/tests/NOT_duplicates/mui/MuiFormOverride.tsx:36` | 0.68 | Structure | Replace `MuiFormOverrideDup` with `MuiFormOverride` from `packages/component-uniqueness/tests/NOT_duplicates/mui/MuiFormOverride.tsx` — they are the same component. |
| `duplicate:packages/component-uniqueness/tests/duplicates/mui/MuiFormOverrideDup.tsx#MuiFormOverrideDup=>packages/component-uniqueness/tests/NOT_duplicates/mui/MuiForm.tsx#MuiForm` | MuiFormOverrideDup | `packages/component-uniqueness/tests/duplicates/mui/MuiFormOverrideDup.tsx:36` | MuiForm | `packages/component-uniqueness/tests/NOT_duplicates/mui/MuiForm.tsx:23` | 0.65 | Structure | Replace `MuiFormOverrideDup` with `MuiForm` from `packages/component-uniqueness/tests/NOT_duplicates/mui/MuiForm.tsx` — they are the same component. |
| `duplicate:packages/component-uniqueness/tests/duplicates/flagship/DeliveryTracks.tsx#DeliveryTracks=>packages/component-uniqueness/tests/NOT_duplicates/flagship/content/main/MilestoneCard.tsx#MilestoneCard` | DeliveryTracks | `packages/component-uniqueness/tests/duplicates/flagship/DeliveryTracks.tsx:49` | MilestoneCard | `packages/component-uniqueness/tests/NOT_duplicates/flagship/content/main/MilestoneCard.tsx:5` | 0.65 | Structure | Replace `DeliveryTracks` with `MilestoneCard` from `packages/component-uniqueness/tests/NOT_duplicates/flagship/content/main/MilestoneCard.tsx` — they are the same component. |
| `duplicate:packages/component-uniqueness/tests/duplicates/a11y/menu/OptionList.tsx#OptionList=>packages/component-uniqueness/tests/NOT_duplicates/a11y/menu/MenuList.tsx#MenuList` | OptionList | `packages/component-uniqueness/tests/duplicates/a11y/menu/OptionList.tsx:9` | MenuList | `packages/component-uniqueness/tests/NOT_duplicates/a11y/menu/MenuList.tsx:10` | 0.65 | Structure | Replace `OptionList` with `MenuList` from `packages/component-uniqueness/tests/NOT_duplicates/a11y/menu/MenuList.tsx` — they are the same component. |
| `duplicate:packages/component-uniqueness/tests/duplicates/PaperDup.tsx#PaperDup=>packages/component-uniqueness/tests/NOT_duplicates/Paper.tsx#Paper` | PaperDup | `packages/component-uniqueness/tests/duplicates/PaperDup.tsx:8` | Paper | `packages/component-uniqueness/tests/NOT_duplicates/Paper.tsx:3` | 0.60 | Structure | Replace `PaperDup` with `Paper` from `packages/component-uniqueness/tests/NOT_duplicates/Paper.tsx` — they are the same component. |
| `duplicate:packages/component-uniqueness/tests/duplicates/a11y/InvoiceSection.tsx#InvoiceSection=>packages/component-uniqueness/tests/NOT_duplicates/a11y/BillingRegion.tsx#BillingRegion` | InvoiceSection | `packages/component-uniqueness/tests/duplicates/a11y/InvoiceSection.tsx:21` | BillingRegion | `packages/component-uniqueness/tests/NOT_duplicates/a11y/BillingRegion.tsx:7` | 0.57 | Structure | Replace `InvoiceSection` with `BillingRegion` from `packages/component-uniqueness/tests/NOT_duplicates/a11y/BillingRegion.tsx` — they are the same component. |
| `duplicate:packages/component-uniqueness/tests/duplicates/flagship/MetricTiles.tsx#MetricTiles=>packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/BlockedTile.tsx#BlockedTile` | MetricTiles | `packages/component-uniqueness/tests/duplicates/flagship/MetricTiles.tsx:29` | BlockedTile | `packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/BlockedTile.tsx:7` | 0.56 | Structure | Replace `MetricTiles` with `BlockedTile` from `packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/BlockedTile.tsx` — they are the same component. |
| `duplicate:packages/component-uniqueness/tests/duplicates/flagship/MetricTiles.tsx#MetricTiles=>packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/CoverageTile.tsx#CoverageTile` | MetricTiles | `packages/component-uniqueness/tests/duplicates/flagship/MetricTiles.tsx:29` | CoverageTile | `packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/CoverageTile.tsx:7` | 0.56 | Structure | Replace `MetricTiles` with `CoverageTile` from `packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/CoverageTile.tsx` — they are the same component. |
| `duplicate:packages/component-uniqueness/tests/duplicates/flagship/MetricTiles.tsx#MetricTiles=>packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/DeploysTile.tsx#DeploysTile` | MetricTiles | `packages/component-uniqueness/tests/duplicates/flagship/MetricTiles.tsx:29` | DeploysTile | `packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/DeploysTile.tsx:7` | 0.56 | Structure | Replace `MetricTiles` with `DeploysTile` from `packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/DeploysTile.tsx` — they are the same component. |
| `duplicate:packages/component-uniqueness/tests/duplicates/flagship/MetricTiles.tsx#MetricTiles=>packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/IssuesTile.tsx#IssuesTile` | MetricTiles | `packages/component-uniqueness/tests/duplicates/flagship/MetricTiles.tsx:29` | IssuesTile | `packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/IssuesTile.tsx:7` | 0.56 | Structure | Replace `MetricTiles` with `IssuesTile` from `packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/IssuesTile.tsx` — they are the same component. |
| `duplicate:packages/component-uniqueness/tests/duplicates/flagship/MetricTiles.tsx#MetricTiles=>packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/ShippedTile.tsx#ShippedTile` | MetricTiles | `packages/component-uniqueness/tests/duplicates/flagship/MetricTiles.tsx:29` | ShippedTile | `packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/ShippedTile.tsx:7` | 0.56 | Structure | Replace `MetricTiles` with `ShippedTile` from `packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/ShippedTile.tsx` — they are the same component. |
| `duplicate:packages/component-uniqueness/tests/duplicates/flagship/MetricTiles.tsx#MetricTiles=>packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/VelocityTile.tsx#VelocityTile` | MetricTiles | `packages/component-uniqueness/tests/duplicates/flagship/MetricTiles.tsx:29` | VelocityTile | `packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/VelocityTile.tsx:7` | 0.56 | Structure | Replace `MetricTiles` with `VelocityTile` from `packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/VelocityTile.tsx` — they are the same component. |
| `duplicate:packages/component-uniqueness/tests/duplicates/flagship/MetricTiles.tsx#MetricTiles=>packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/CycleTimeTile.tsx#CycleTimeTile` | MetricTiles | `packages/component-uniqueness/tests/duplicates/flagship/MetricTiles.tsx:29` | CycleTimeTile | `packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/CycleTimeTile.tsx:7` | 0.55 | Structure | Replace `MetricTiles` with `CycleTimeTile` from `packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/CycleTimeTile.tsx` — they are the same component. |
| `duplicate:packages/component-uniqueness/tests/duplicates/flagship/MetricTiles.tsx#MetricTiles=>packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/ReviewLatencyTile.tsx#ReviewLatencyTile` | MetricTiles | `packages/component-uniqueness/tests/duplicates/flagship/MetricTiles.tsx:29` | ReviewLatencyTile | `packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/ReviewLatencyTile.tsx:7` | 0.55 | Structure | Replace `MetricTiles` with `ReviewLatencyTile` from `packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/ReviewLatencyTile.tsx` — they are the same component. |
| `duplicate:packages/component-uniqueness/tests/duplicates/structure/banner/AlertBanner.tsx#AlertBanner=>packages/component-uniqueness/tests/NOT_duplicates/structure/callout/NoticeCallout.tsx#NoticeCallout` | AlertBanner | `packages/component-uniqueness/tests/duplicates/structure/banner/AlertBanner.tsx:18` | NoticeCallout | `packages/component-uniqueness/tests/NOT_duplicates/structure/callout/NoticeCallout.tsx:17` | 0.55 | Structure | Replace `AlertBanner` with `NoticeCallout` from `packages/component-uniqueness/tests/NOT_duplicates/structure/callout/NoticeCallout.tsx` — they are the same component. |

### Why each one matched

- **ZeroState** — `ZeroState` duplicates canonical `EmptyInbox` — 0.77 (77%) confidence. Use the canonical component instead.
  scores  Structure 94%  ·  Styles 100%  ·  Behavior 50%  ·  Accessibility 67%  ·  Framework 100%  ·  Name 0%
  Structure  94%  structure (tree)
    chain 5/5  ·  quality 94%  ·  CSS agreement 100%
    matched nodes  div, svg, h3, p, button
  Styles  100%  styles (6/6 properties agree across 2 node pair(s))
    div  align-items: center, display: flex, flex-direction: column, gap: 12px, padding-block: 40px, padding-inline: 32px
  Behavior  50%  1 shared event(s)  (1↔1)
    shared  click
  Accessibility  67%  1 shared a11y token(s)  (1↔1)
    shared  aria-hidden:true
  Framework  100%  1 shared component usage(s)  (1↔1)
    shared  Inbox
    passed props  Inbox: aria-hidden
  **Fix** — Replace `ZeroState` with `EmptyInbox` from `packages/component-uniqueness/tests/NOT_duplicates/structure/flow/EmptyInbox.tsx` — they are the same component.

- **PressableAction** — `PressableAction` duplicates canonical `PrimaryAction` — 0.74 (75%) confidence. Use the canonical component instead.
  scores  Structure 100%  ·  Styles 100%  ·  Behavior 50%  ·  Accessibility 100%  ·  Framework 0%  ·  Name 20%
  Structure  100%  structure (tree)
    chain 3/3  ·  quality 100%  ·  CSS agreement 100%
    matched nodes  div↔button, svg, span
  Styles  100%  styles (6/6 properties agree across 2 node pair(s))
    div  align-items: center, display: inline-flex, font-size: 13px, gap: 8px, padding-block: 8px, padding-inline: 16px
  Behavior  50%  1 shared event(s)  (2↔1)
    shared  click
    only local  keydown
  Accessibility  100%  1 shared a11y token(s)  (3↔1)
    shared  aria-hidden:true
    only local  aria-disabled:true, role:button
  Name  20%  PressableAction ↔ PrimaryAction
    match  word-overlap  ·  word overlap 33%
  **Fix** — Replace `PressableAction` with `PrimaryAction` from `packages/component-uniqueness/tests/NOT_duplicates/a11y/PrimaryAction.tsx` — they are the same component.

- **ActionButton** — `ActionButton` duplicates canonical `SubmitControl` — 0.72 (73%) confidence. Use the canonical component instead.
  scores  Structure 100%  ·  Styles 33%  ·  Behavior 50%  ·  Accessibility 100%  ·  Framework 100%  ·  Name 0%
  Structure  100%  structure (tree)
    chain 3/3  ·  quality 100%  ·  CSS agreement 100%
    matched nodes  button, svg, span
  Styles  33%  styles (1/1 properties agree across 2 node pair(s))
    button  font-size: 13px
  Behavior  50%  1 shared event(s)  (1↔1)
    shared  click
  Accessibility  100%  1 shared a11y token(s)  (1↔1)
    shared  aria-hidden:true
  Framework  100%  1 shared component usage(s)  (1↔1)
    shared  Loader2
    passed props  Loader2: aria-hidden
  **Fix** — Replace `ActionButton` with `SubmitControl` from `packages/component-uniqueness/tests/NOT_duplicates/behavior/SubmitControl.tsx` — they are the same component.

- **MuiFormOverrideDup** — `MuiFormOverrideDup` duplicates canonical `MuiFormOverride` — 0.68 (68%) confidence. Use the canonical component instead.
  scores  Structure 94%  ·  Behavior 50%  ·  Accessibility 0%  ·  Framework 90%  ·  Name 40%
  Structure  94%  structure (tree)
    chain 16/17  ·  quality 100%  ·  CSS agreement 0%
    matched nodes  Typography, Alert, Stack, TextField, TextField, FormControl, InputLabel, select, MenuItem, MenuItem, FormHelperText, FormControlLabel, Divider, Stack, button, button
  Behavior  50%  1 shared event(s)  (1↔1)
    shared  submit
  Framework  90%  16 shared component usage(s)  (17↔17)
    shared  Typography, Alert, Stack, TextField, TextField, FormControl, InputLabel, Select, MenuItem, MenuItem, FormHelperText, FormControlLabel, Divider, Stack, Button, Button
    passed props  Typography: component, variant  ·  Alert: severity  ·  Stack: spacing, sx  ·  TextField: fullWidth, label, required, variant  ·  TextField: fullWidth, label, required, type, variant  ·  FormControl: fullWidth, required, variant  ·  InputLabel: id  ·  Select: label, labelId  ·  MenuItem: value  ·  MenuItem: value  ·  FormControlLabel: control, label  ·  Stack: direction, justifyContent, spacing  ·  Button: variant  ·  Button: type, variant
    only local  ElevatedForm
    only canonical  CardForm
  Name  40%  MuiFormOverrideDup ↔ MuiFormOverride
    match  word-overlap  ·  word overlap 67%
  **Fix** — Replace `MuiFormOverrideDup` with `MuiFormOverride` from `packages/component-uniqueness/tests/NOT_duplicates/mui/MuiFormOverride.tsx` — they are the same component.

- **MuiFormOverrideDup** — `MuiFormOverrideDup` duplicates canonical `MuiForm` — 0.65 (65%) confidence. Use the canonical component instead.
  scores  Structure 92%  ·  Behavior 50%  ·  Accessibility 0%  ·  Framework 90%  ·  Name 20%
  Structure  92%  structure (tree)
    chain 16/17  ·  quality 98%  ·  CSS agreement 0%
    matched nodes  Typography, Alert, Stack, TextField, TextField, FormControl, InputLabel, select, MenuItem, MenuItem, FormHelperText, FormControlLabel, Divider, Stack, button, button
  Behavior  50%  1 shared event(s)  (1↔1)
    shared  submit
  Framework  90%  16 shared component usage(s)  (17↔17)
    shared  Typography, Alert, Stack, TextField, TextField, FormControl, InputLabel, Select, MenuItem, MenuItem, FormHelperText, FormControlLabel, Divider, Stack, Button, Button
    passed props  Typography: component, variant  ·  Alert: severity  ·  Stack: spacing, sx  ·  TextField: fullWidth, label, required, variant  ·  TextField: fullWidth, label, required, type, variant  ·  FormControl: fullWidth, required, variant  ·  InputLabel: id  ·  Select: label, labelId  ·  MenuItem: value  ·  MenuItem: value  ·  FormControlLabel: control, label  ·  Stack: direction, justifyContent, spacing  ·  Button: variant  ·  Button: type, variant
    only local  ElevatedForm
    only canonical  Box
  Name  20%  MuiFormOverrideDup ↔ MuiForm
    match  word-overlap  ·  word overlap 33%
  **Fix** — Replace `MuiFormOverrideDup` with `MuiForm` from `packages/component-uniqueness/tests/NOT_duplicates/mui/MuiForm.tsx` — they are the same component.

- **DeliveryTracks** — `DeliveryTracks` duplicates canonical `MilestoneCard` — 0.65 (65%) confidence. Use the canonical component instead.
  scores  Structure 92%  ·  Styles 100%  ·  Behavior 0%  ·  Accessibility 100%  ·  Framework 35%  ·  Name 0%
  Structure  92%  structure (tree)
    chain 11/12  ·  quality 100%  ·  CSS agreement 100%  ·  class names differ
    matched nodes  article, img, h3, p, div, div, div, span, footer, span, a
  Styles  100%  styles (17/17 properties agree across 4 node pair(s))
    article  display: flex, flex-direction: column, gap: 8px, padding: 14px, padding-bottom: 14px, padding-left: 14px, padding-right: 14px, padding-top: 14px
    div  align-items: center, display: flex, gap: 8px, flex: 1 1 0%, flex-basis: 0%, flex-grow: 1, height: 6px, overflow: hidden
  Accessibility  100%  5 shared a11y token(s)  (5↔5)
    shared  aria-label: progress, aria-valuemax:true, aria-valuemin:true, aria-valuenow:true, role:progressbar
  Framework  35%  1 shared component usage(s)  (12↔2)
    shared  Image
    passed props  Image: alt, height, src, width
    only local  BoardGrid, BoardCard, CardTitle, CardText, MeterRow, MeterTrack, MeterFill, MeterValue, CardFoot, TinyMuted, TinyLink
    only canonical  Link
  **Fix** — Replace `DeliveryTracks` with `MilestoneCard` from `packages/component-uniqueness/tests/NOT_duplicates/flagship/content/main/MilestoneCard.tsx` — they are the same component.

- **OptionList** — `OptionList` duplicates canonical `MenuList` — 0.65 (65%) confidence. Use the canonical component instead.
  scores  Structure 100%  ·  Styles 100%  ·  Behavior 0%  ·  Accessibility 100%  ·  Framework 0%  ·  Name 0%
  Structure  100%  structure (tree)
    chain 3/3  ·  quality 100%  ·  CSS agreement 100%
    matched nodes  ul, li, button
  Styles  100%  styles (3/3 properties agree across 3 node pair(s))
    ul  display: flex, flex-direction: column
    button  font-size: 13px
  Behavior  0%  0 shared event(s)  (1↔1)
    only local  choose
    only canonical  pick
  Accessibility  100%  2 shared a11y token(s)  (2↔2)
    shared  aria-label:account, role:menu
  Framework  0%  0 shared component usage(s)  (1↔1)
    only local  OptionRow
    only canonical  MenuEntry
  **Fix** — Replace `OptionList` with `MenuList` from `packages/component-uniqueness/tests/NOT_duplicates/a11y/menu/MenuList.tsx` — they are the same component.

- **PaperDup** — `PaperDup` duplicates canonical `Paper` — 0.60 (60%) confidence. Use the canonical component instead.
  scores  Structure 100%  ·  Styles 100%  ·  Behavior 0%  ·  Accessibility 0%  ·  Framework 0%  ·  Name 52%
  Structure  100%  structure (tree)
    chain 3/3  ·  quality 100%  ·  CSS agreement 100%
    matched nodes  div, span, div
  Styles  100%  styles (6/6 properties agree across 2 node pair(s))
    div  padding: 0, padding-bottom: 0, padding-left: 0, padding-right: 0, padding-top: 0
    span  font-size: var(--text-xs)
  Name  52%  PaperDup ↔ Paper
    match  fuzzy-name  ·  word overlap 50%
  **Fix** — Replace `PaperDup` with `Paper` from `packages/component-uniqueness/tests/NOT_duplicates/Paper.tsx` — they are the same component.

- **InvoiceSection** — `InvoiceSection` duplicates canonical `BillingRegion` — 0.57 (57%) confidence. Use the canonical component instead.
  scores  Structure 93%  ·  Styles 100%  ·  Behavior 0%  ·  Accessibility 50%  ·  Framework 0%  ·  Name 0%
  Structure  93%  structure (tree)
    chain 9/9  ·  quality 93%  ·  CSS agreement 100%  ·  class names differ
    matched nodes  section, h2, dl, div, dt, dd, div, dt, dd
  Styles  100%  styles (12/12 properties agree across 4 node pair(s))
    section  padding: 20px, padding-bottom: 20px, padding-left: 20px, padding-right: 20px, padding-top: 20px
    dl  margin: 12px 0 0, margin-bottom: 0, margin-left: 0, margin-right: 0, margin-top: 12px
    div  display: flex, justify-content: space-between
  Accessibility  50%  0 shared a11y token(s)  (1↔1)
    only local  aria-label:billing
    only canonical  aria-labelledby:billing-heading
  Framework  0%  0 shared component usage(s)  (2↔0)
    only local  SummaryRow, SummaryRow
  **Fix** — Replace `InvoiceSection` with `BillingRegion` from `packages/component-uniqueness/tests/NOT_duplicates/a11y/BillingRegion.tsx` — they are the same component.

- **MetricTiles** — `MetricTiles` duplicates canonical `BlockedTile` — 0.56 (56%) confidence. Use the canonical component instead.
  scores  Structure 71%  ·  Styles 100%  ·  Behavior 0%  ·  Accessibility 100%  ·  Framework 0%  ·  Name 20%
  Structure  71%  structure (tree)
    chain 5/7  ·  quality 100%  ·  CSS agreement 100%  ·  class names differ
    matched nodes  article, header, h3, p, span
  Styles  100%  styles (12/12 properties agree across 3 node pair(s))
    article  display: flex, flex-direction: column, gap: 6px, padding: 16px, padding-bottom: 16px, padding-left: 16px, padding-right: 16px, padding-top: 16px
    header  align-items: center, display: flex, gap: 6px
    h3  font-size: 12px
  Accessibility  100%  1 shared a11y token(s)  (1↔1)
    shared  aria-hidden:true
  Framework  0%  0 shared component usage(s)  (7↔4)
    only local  TileGrid, Tile, TileHead, Icon, TileLabel, TileNumber, TileTrend
    only canonical  TileFrame, TileHeading, TileValue, TileDelta
  Name  20%  MetricTiles ↔ BlockedTile
    match  word-overlap  ·  word overlap 33%
  **Fix** — Replace `MetricTiles` with `BlockedTile` from `packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/BlockedTile.tsx` — they are the same component.

- **MetricTiles** — `MetricTiles` duplicates canonical `CoverageTile` — 0.56 (56%) confidence. Use the canonical component instead.
  scores  Structure 71%  ·  Styles 100%  ·  Behavior 0%  ·  Accessibility 100%  ·  Framework 0%  ·  Name 20%
  Structure  71%  structure (tree)
    chain 5/7  ·  quality 100%  ·  CSS agreement 100%  ·  class names differ
    matched nodes  article, header, h3, p, span
  Styles  100%  styles (12/12 properties agree across 3 node pair(s))
    article  display: flex, flex-direction: column, gap: 6px, padding: 16px, padding-bottom: 16px, padding-left: 16px, padding-right: 16px, padding-top: 16px
    header  align-items: center, display: flex, gap: 6px
    h3  font-size: 12px
  Accessibility  100%  1 shared a11y token(s)  (1↔1)
    shared  aria-hidden:true
  Framework  0%  0 shared component usage(s)  (7↔4)
    only local  TileGrid, Tile, TileHead, Icon, TileLabel, TileNumber, TileTrend
    only canonical  TileFrame, TileHeading, TileValue, TileDelta
  Name  20%  MetricTiles ↔ CoverageTile
    match  word-overlap  ·  word overlap 33%
  **Fix** — Replace `MetricTiles` with `CoverageTile` from `packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/CoverageTile.tsx` — they are the same component.

- **MetricTiles** — `MetricTiles` duplicates canonical `DeploysTile` — 0.56 (56%) confidence. Use the canonical component instead.
  scores  Structure 71%  ·  Styles 100%  ·  Behavior 0%  ·  Accessibility 100%  ·  Framework 0%  ·  Name 20%
  Structure  71%  structure (tree)
    chain 5/7  ·  quality 100%  ·  CSS agreement 100%  ·  class names differ
    matched nodes  article, header, h3, p, span
  Styles  100%  styles (12/12 properties agree across 3 node pair(s))
    article  display: flex, flex-direction: column, gap: 6px, padding: 16px, padding-bottom: 16px, padding-left: 16px, padding-right: 16px, padding-top: 16px
    header  align-items: center, display: flex, gap: 6px
    h3  font-size: 12px
  Accessibility  100%  1 shared a11y token(s)  (1↔1)
    shared  aria-hidden:true
  Framework  0%  0 shared component usage(s)  (7↔4)
    only local  TileGrid, Tile, TileHead, Icon, TileLabel, TileNumber, TileTrend
    only canonical  TileFrame, TileHeading, TileValue, TileDelta
  Name  20%  MetricTiles ↔ DeploysTile
    match  word-overlap  ·  word overlap 33%
  **Fix** — Replace `MetricTiles` with `DeploysTile` from `packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/DeploysTile.tsx` — they are the same component.

- **MetricTiles** — `MetricTiles` duplicates canonical `IssuesTile` — 0.56 (56%) confidence. Use the canonical component instead.
  scores  Structure 71%  ·  Styles 100%  ·  Behavior 0%  ·  Accessibility 100%  ·  Framework 0%  ·  Name 20%
  Structure  71%  structure (tree)
    chain 5/7  ·  quality 100%  ·  CSS agreement 100%  ·  class names differ
    matched nodes  article, header, h3, p, span
  Styles  100%  styles (12/12 properties agree across 3 node pair(s))
    article  display: flex, flex-direction: column, gap: 6px, padding: 16px, padding-bottom: 16px, padding-left: 16px, padding-right: 16px, padding-top: 16px
    header  align-items: center, display: flex, gap: 6px
    h3  font-size: 12px
  Accessibility  100%  1 shared a11y token(s)  (1↔1)
    shared  aria-hidden:true
  Framework  0%  0 shared component usage(s)  (7↔4)
    only local  TileGrid, Tile, TileHead, Icon, TileLabel, TileNumber, TileTrend
    only canonical  TileFrame, TileHeading, TileValue, TileDelta
  Name  20%  MetricTiles ↔ IssuesTile
    match  word-overlap  ·  word overlap 33%
  **Fix** — Replace `MetricTiles` with `IssuesTile` from `packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/IssuesTile.tsx` — they are the same component.

- **MetricTiles** — `MetricTiles` duplicates canonical `ShippedTile` — 0.56 (56%) confidence. Use the canonical component instead.
  scores  Structure 71%  ·  Styles 100%  ·  Behavior 0%  ·  Accessibility 100%  ·  Framework 0%  ·  Name 20%
  Structure  71%  structure (tree)
    chain 5/7  ·  quality 100%  ·  CSS agreement 100%  ·  class names differ
    matched nodes  article, header, h3, p, span
  Styles  100%  styles (12/12 properties agree across 3 node pair(s))
    article  display: flex, flex-direction: column, gap: 6px, padding: 16px, padding-bottom: 16px, padding-left: 16px, padding-right: 16px, padding-top: 16px
    header  align-items: center, display: flex, gap: 6px
    h3  font-size: 12px
  Accessibility  100%  1 shared a11y token(s)  (1↔1)
    shared  aria-hidden:true
  Framework  0%  0 shared component usage(s)  (7↔4)
    only local  TileGrid, Tile, TileHead, Icon, TileLabel, TileNumber, TileTrend
    only canonical  TileFrame, TileHeading, TileValue, TileDelta
  Name  20%  MetricTiles ↔ ShippedTile
    match  word-overlap  ·  word overlap 33%
  **Fix** — Replace `MetricTiles` with `ShippedTile` from `packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/ShippedTile.tsx` — they are the same component.

- **MetricTiles** — `MetricTiles` duplicates canonical `VelocityTile` — 0.56 (56%) confidence. Use the canonical component instead.
  scores  Structure 71%  ·  Styles 100%  ·  Behavior 0%  ·  Accessibility 100%  ·  Framework 0%  ·  Name 20%
  Structure  71%  structure (tree)
    chain 5/7  ·  quality 100%  ·  CSS agreement 100%  ·  class names differ
    matched nodes  article, header, h3, p, span
  Styles  100%  styles (12/12 properties agree across 3 node pair(s))
    article  display: flex, flex-direction: column, gap: 6px, padding: 16px, padding-bottom: 16px, padding-left: 16px, padding-right: 16px, padding-top: 16px
    header  align-items: center, display: flex, gap: 6px
    h3  font-size: 12px
  Accessibility  100%  1 shared a11y token(s)  (1↔1)
    shared  aria-hidden:true
  Framework  0%  0 shared component usage(s)  (7↔4)
    only local  TileGrid, Tile, TileHead, Icon, TileLabel, TileNumber, TileTrend
    only canonical  TileFrame, TileHeading, TileValue, TileDelta
  Name  20%  MetricTiles ↔ VelocityTile
    match  word-overlap  ·  word overlap 33%
  **Fix** — Replace `MetricTiles` with `VelocityTile` from `packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/VelocityTile.tsx` — they are the same component.

- **MetricTiles** — `MetricTiles` duplicates canonical `CycleTimeTile` — 0.55 (55%) confidence. Use the canonical component instead.
  scores  Structure 71%  ·  Styles 100%  ·  Behavior 0%  ·  Accessibility 100%  ·  Framework 0%  ·  Name 15%
  Structure  71%  structure (tree)
    chain 5/7  ·  quality 100%  ·  CSS agreement 100%  ·  class names differ
    matched nodes  article, header, h3, p, span
  Styles  100%  styles (12/12 properties agree across 3 node pair(s))
    article  display: flex, flex-direction: column, gap: 6px, padding: 16px, padding-bottom: 16px, padding-left: 16px, padding-right: 16px, padding-top: 16px
    header  align-items: center, display: flex, gap: 6px
    h3  font-size: 12px
  Accessibility  100%  1 shared a11y token(s)  (1↔1)
    shared  aria-hidden:true
  Framework  0%  0 shared component usage(s)  (7↔4)
    only local  TileGrid, Tile, TileHead, Icon, TileLabel, TileNumber, TileTrend
    only canonical  TileFrame, TileHeading, TileValue, TileDelta
  Name  15%  MetricTiles ↔ CycleTimeTile
    match  word-overlap  ·  word overlap 25%
  **Fix** — Replace `MetricTiles` with `CycleTimeTile` from `packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/CycleTimeTile.tsx` — they are the same component.

- **MetricTiles** — `MetricTiles` duplicates canonical `ReviewLatencyTile` — 0.55 (55%) confidence. Use the canonical component instead.
  scores  Structure 71%  ·  Styles 100%  ·  Behavior 0%  ·  Accessibility 100%  ·  Framework 0%  ·  Name 15%
  Structure  71%  structure (tree)
    chain 5/7  ·  quality 100%  ·  CSS agreement 100%  ·  class names differ
    matched nodes  article, header, h3, p, span
  Styles  100%  styles (12/12 properties agree across 3 node pair(s))
    article  display: flex, flex-direction: column, gap: 6px, padding: 16px, padding-bottom: 16px, padding-left: 16px, padding-right: 16px, padding-top: 16px
    header  align-items: center, display: flex, gap: 6px
    h3  font-size: 12px
  Accessibility  100%  1 shared a11y token(s)  (1↔1)
    shared  aria-hidden:true
  Framework  0%  0 shared component usage(s)  (7↔4)
    only local  TileGrid, Tile, TileHead, Icon, TileLabel, TileNumber, TileTrend
    only canonical  TileFrame, TileHeading, TileValue, TileDelta
  Name  15%  MetricTiles ↔ ReviewLatencyTile
    match  word-overlap  ·  word overlap 25%
  **Fix** — Replace `MetricTiles` with `ReviewLatencyTile` from `packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/ReviewLatencyTile.tsx` — they are the same component.

- **AlertBanner** — `AlertBanner` duplicates canonical `NoticeCallout` — 0.55 (55%) confidence. Use the canonical component instead.
  scores  Structure 100%  ·  Styles 100%  ·  Behavior 0%  ·  Accessibility 0%  ·  Framework 0%  ·  Name 0%
  Structure  100%  structure (tree)
    chain 6/6  ·  quality 100%  ·  CSS agreement 100%
    matched nodes  div, div, svg, div, strong, p
  Styles  100%  styles (18/18 properties agree across 4 node pair(s))
    div  display: flex, flex-direction: column, gap: 8px, padding: 16px, padding-bottom: 16px, padding-left: 16px, padding-right: 16px, padding-top: 16px, align-items: flex-start, gap: 10px, flex: 1 1 0%, flex-basis: 0%, flex-grow: 1, gap: 2px
    strong  font-size: 13px
  Framework  0%  0 shared component usage(s)  (6↔5)
    only local  BannerShell, BannerLead, BannerInner, BannerCopy, BannerHeadline, BannerParagraph
    only canonical  CalloutFrame, CalloutRow, CalloutBody, CalloutTitle, CalloutText
  **Fix** — Replace `AlertBanner` with `NoticeCallout` from `packages/component-uniqueness/tests/NOT_duplicates/structure/callout/NoticeCallout.tsx` — they are the same component.

## Warning (warn ≤ confidence < error) (32)

| Id | Local component | Location | Canonical | Canonical location | Confidence | Top signal | Fix |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `similar:packages/component-uniqueness/tests/duplicates/a11y/menu/ProfileDropdown.tsx#ProfileDropdown=>packages/component-uniqueness/tests/NOT_duplicates/a11y/menu/AccountMenu.tsx#AccountMenu` | ProfileDropdown | `packages/component-uniqueness/tests/duplicates/a11y/menu/ProfileDropdown.tsx:14` | AccountMenu | `packages/component-uniqueness/tests/NOT_duplicates/a11y/menu/AccountMenu.tsx:16` | 0.54 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/structure/media/PhotoTile.tsx#PhotoTile=>packages/component-uniqueness/tests/NOT_duplicates/structure/media/MediaCard.tsx#MediaCard` | PhotoTile | `packages/component-uniqueness/tests/duplicates/structure/media/PhotoTile.tsx:12` | MediaCard | `packages/component-uniqueness/tests/NOT_duplicates/structure/media/MediaCard.tsx:15` | 0.54 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/styles/TestimonialPanel.tsx#TestimonialPanel=>packages/component-uniqueness/tests/NOT_duplicates/styles/QuoteCard.tsx#QuoteCard` | TestimonialPanel | `packages/component-uniqueness/tests/duplicates/styles/TestimonialPanel.tsx:8` | QuoteCard | `packages/component-uniqueness/tests/NOT_duplicates/styles/QuoteCard.tsx:20` | 0.54 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/flagship/WorkQueue.tsx#WorkQueue=>packages/component-uniqueness/tests/NOT_duplicates/flagship/content/main/TaskRow.tsx#TaskRow` | WorkQueue | `packages/component-uniqueness/tests/duplicates/flagship/WorkQueue.tsx:73` | TaskRow | `packages/component-uniqueness/tests/NOT_duplicates/flagship/content/main/TaskRow.tsx:8` | 0.54 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/flagship/DashboardSidebar.tsx#DashboardSidebar=>packages/component-uniqueness/tests/NOT_duplicates/flagship/content/aside/OverviewAside.tsx#OverviewAside` | DashboardSidebar | `packages/component-uniqueness/tests/duplicates/flagship/DashboardSidebar.tsx:49` | OverviewAside | `packages/component-uniqueness/tests/NOT_duplicates/flagship/content/aside/OverviewAside.tsx:11` | 0.52 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/behavior/PlaylistPager.tsx#PlaylistPager=>packages/component-uniqueness/tests/NOT_duplicates/behavior/TransportControls.tsx#TransportControls` | PlaylistPager | `packages/component-uniqueness/tests/duplicates/behavior/PlaylistPager.tsx:18` | TransportControls | `packages/component-uniqueness/tests/NOT_duplicates/behavior/TransportControls.tsx:14` | 0.51 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/flagship/DashboardColophon.tsx#DashboardColophon=>packages/component-uniqueness/tests/NOT_duplicates/flagship/content/OverviewFooter.tsx#OverviewFooter` | DashboardColophon | `packages/component-uniqueness/tests/duplicates/flagship/DashboardColophon.tsx:11` | OverviewFooter | `packages/component-uniqueness/tests/NOT_duplicates/flagship/content/OverviewFooter.tsx:10` | 0.51 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/flagship/MetricTiles.tsx#MetricTiles=>packages/component-uniqueness/tests/NOT_duplicates/structure/StatCard.tsx#StatCard` | MetricTiles | `packages/component-uniqueness/tests/duplicates/flagship/MetricTiles.tsx:29` | StatCard | `packages/component-uniqueness/tests/NOT_duplicates/structure/StatCard.tsx:10` | 0.51 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/FullBadgeDup.tsx#FullBadgeDup=>packages/component-uniqueness/tests/NOT_duplicates/Badge.tsx#Badge` | FullBadgeDup | `packages/component-uniqueness/tests/duplicates/FullBadgeDup.tsx:3` | Badge | `packages/component-uniqueness/tests/NOT_duplicates/Badge.tsx:3` | 0.48 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/flagship/DashboardMasthead.tsx#DashboardMasthead=>packages/component-uniqueness/tests/NOT_duplicates/flagship/header/OverviewHeader.tsx#OverviewHeader` | DashboardMasthead | `packages/component-uniqueness/tests/duplicates/flagship/DashboardMasthead.tsx:31` | OverviewHeader | `packages/component-uniqueness/tests/NOT_duplicates/flagship/header/OverviewHeader.tsx:13` | 0.47 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/a11y/menu/OptionList.tsx#OptionList=>packages/component-uniqueness/tests/NOT_duplicates/a11y/menu/AccountMenu.tsx#AccountMenu` | OptionList | `packages/component-uniqueness/tests/duplicates/a11y/menu/OptionList.tsx:9` | AccountMenu | `packages/component-uniqueness/tests/NOT_duplicates/a11y/menu/AccountMenu.tsx:16` | 0.45 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/a11y/menu/ProfileDropdown.tsx#ProfileDropdown=>packages/component-uniqueness/tests/NOT_duplicates/a11y/menu/MenuList.tsx#MenuList` | ProfileDropdown | `packages/component-uniqueness/tests/duplicates/a11y/menu/ProfileDropdown.tsx:14` | MenuList | `packages/component-uniqueness/tests/NOT_duplicates/a11y/menu/MenuList.tsx:10` | 0.45 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/flagship/DeliveryTracks.tsx#DeliveryTracks=>packages/component-uniqueness/tests/NOT_duplicates/flagship/content/main/MilestoneBoard.tsx#MilestoneBoard` | DeliveryTracks | `packages/component-uniqueness/tests/duplicates/flagship/DeliveryTracks.tsx:49` | MilestoneBoard | `packages/component-uniqueness/tests/NOT_duplicates/flagship/content/main/MilestoneBoard.tsx:35` | 0.45 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/behavior/SubscribePanel.tsx#SubscribePanel=>packages/component-uniqueness/tests/NOT_duplicates/behavior/NewsletterSignup.tsx#NewsletterSignup` | SubscribePanel | `packages/component-uniqueness/tests/duplicates/behavior/SubscribePanel.tsx:16` | NewsletterSignup | `packages/component-uniqueness/tests/NOT_duplicates/behavior/NewsletterSignup.tsx:15` | 0.45 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/behavior/ActionButton.tsx#ActionButton=>packages/component-uniqueness/tests/NOT_duplicates/a11y/PrimaryAction.tsx#PrimaryAction` | ActionButton | `packages/component-uniqueness/tests/duplicates/behavior/ActionButton.tsx:9` | PrimaryAction | `packages/component-uniqueness/tests/NOT_duplicates/a11y/PrimaryAction.tsx:8` | 0.41 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/flagship/WorkspaceDashboard.tsx#WorkspaceDashboard=>packages/component-uniqueness/tests/NOT_duplicates/flagship/ProjectOverview.tsx#ProjectOverview` | WorkspaceDashboard | `packages/component-uniqueness/tests/duplicates/flagship/WorkspaceDashboard.tsx:36` | ProjectOverview | `packages/component-uniqueness/tests/NOT_duplicates/flagship/ProjectOverview.tsx:21` | 0.38 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/flagship/DashboardMasthead.tsx#DashboardMasthead=>packages/component-uniqueness/tests/NOT_duplicates/flagship/header/SearchBox.tsx#SearchBox` | DashboardMasthead | `packages/component-uniqueness/tests/duplicates/flagship/DashboardMasthead.tsx:31` | SearchBox | `packages/component-uniqueness/tests/NOT_duplicates/flagship/header/SearchBox.tsx:9` | 0.37 | Styles | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/flagship/WorkspaceDashboard.tsx#WorkspaceDashboard=>packages/component-uniqueness/tests/NOT_duplicates/flagship/content/OverviewContent.tsx#OverviewContent` | WorkspaceDashboard | `packages/component-uniqueness/tests/duplicates/flagship/WorkspaceDashboard.tsx:36` | OverviewContent | `packages/component-uniqueness/tests/NOT_duplicates/flagship/content/OverviewContent.tsx:12` | 0.36 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/flagship/WorkQueue.tsx#WorkQueue=>packages/component-uniqueness/tests/NOT_duplicates/flagship/content/main/TaskList.tsx#TaskList` | WorkQueue | `packages/component-uniqueness/tests/duplicates/flagship/WorkQueue.tsx:73` | TaskList | `packages/component-uniqueness/tests/NOT_duplicates/flagship/content/main/TaskList.tsx:72` | 0.35 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/a11y/PressableAction.tsx#PressableAction=>packages/component-uniqueness/tests/NOT_duplicates/behavior/SubmitControl.tsx#SubmitControl` | PressableAction | `packages/component-uniqueness/tests/duplicates/a11y/PressableAction.tsx:11` | SubmitControl | `packages/component-uniqueness/tests/NOT_duplicates/behavior/SubmitControl.tsx:8` | 0.34 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/structure/AuthorCard.tsx#AuthorCard=>packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/BlockedTile.tsx#BlockedTile` | AuthorCard | `packages/component-uniqueness/tests/duplicates/structure/AuthorCard.tsx:16` | BlockedTile | `packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/BlockedTile.tsx:7` | 0.31 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/structure/AuthorCard.tsx#AuthorCard=>packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/CoverageTile.tsx#CoverageTile` | AuthorCard | `packages/component-uniqueness/tests/duplicates/structure/AuthorCard.tsx:16` | CoverageTile | `packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/CoverageTile.tsx:7` | 0.31 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/structure/flow/FilterDrawer.tsx#FilterDrawer=>packages/component-uniqueness/tests/NOT_duplicates/structure/flow/CollapsibleFilters.tsx#CollapsibleFilters` | FilterDrawer | `packages/component-uniqueness/tests/duplicates/structure/flow/FilterDrawer.tsx:14` | CollapsibleFilters | `packages/component-uniqueness/tests/NOT_duplicates/structure/flow/CollapsibleFilters.tsx:9` | 0.29 | Styles | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/a11y/PressableAction.tsx#PressableAction=>packages/component-uniqueness/tests/NOT_duplicates/flagship/header/NotificationBell.tsx#NotificationBell` | PressableAction | `packages/component-uniqueness/tests/duplicates/a11y/PressableAction.tsx:11` | NotificationBell | `packages/component-uniqueness/tests/NOT_duplicates/flagship/header/NotificationBell.tsx:3` | 0.29 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/behavior/ActionButton.tsx#ActionButton=>packages/component-uniqueness/tests/NOT_duplicates/behavior/NewsletterSignup.tsx#NewsletterSignup` | ActionButton | `packages/component-uniqueness/tests/duplicates/behavior/ActionButton.tsx:9` | NewsletterSignup | `packages/component-uniqueness/tests/NOT_duplicates/behavior/NewsletterSignup.tsx:15` | 0.25 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/flagship/DashboardSidebar.tsx#DashboardSidebar=>packages/component-uniqueness/tests/NOT_duplicates/flagship/content/aside/InviteTeammate.tsx#InviteTeammate` | DashboardSidebar | `packages/component-uniqueness/tests/duplicates/flagship/DashboardSidebar.tsx:49` | InviteTeammate | `packages/component-uniqueness/tests/NOT_duplicates/flagship/content/aside/InviteTeammate.tsx:7` | 0.25 | Styles | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/behavior/SubscribePanel.tsx#SubscribePanel=>packages/component-uniqueness/tests/NOT_duplicates/flagship/content/aside/InviteTeammate.tsx#InviteTeammate` | SubscribePanel | `packages/component-uniqueness/tests/duplicates/behavior/SubscribePanel.tsx:16` | InviteTeammate | `packages/component-uniqueness/tests/NOT_duplicates/flagship/content/aside/InviteTeammate.tsx:7` | 0.25 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/a11y/RailCollapse.tsx#RailCollapse=>packages/component-uniqueness/tests/NOT_duplicates/styles/SortHeader.tsx#SortHeader` | RailCollapse | `packages/component-uniqueness/tests/duplicates/a11y/RailCollapse.tsx:14` | SortHeader | `packages/component-uniqueness/tests/NOT_duplicates/styles/SortHeader.tsx:10` | 0.24 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/structure/banner/AlertBanner.tsx#AlertBanner=>packages/component-uniqueness/tests/NOT_duplicates/structure/StatCard.tsx#StatCard` | AlertBanner | `packages/component-uniqueness/tests/duplicates/structure/banner/AlertBanner.tsx:18` | StatCard | `packages/component-uniqueness/tests/NOT_duplicates/structure/StatCard.tsx:10` | 0.21 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/LabResultCard.tsx#LabResultCard=>packages/component-uniqueness/tests/NOT_duplicates/Accordion.tsx#Accordion` | LabResultCard | `packages/component-uniqueness/tests/duplicates/LabResultCard.tsx:3` | Accordion | `packages/component-uniqueness/tests/NOT_duplicates/Accordion.tsx:9` | 0.20 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/PatientCard.tsx#PatientCard=>packages/component-uniqueness/tests/NOT_duplicates/Accordion.tsx#Accordion` | PatientCard | `packages/component-uniqueness/tests/duplicates/PatientCard.tsx:3` | Accordion | `packages/component-uniqueness/tests/NOT_duplicates/Accordion.tsx:9` | 0.20 | Structure | No action needed beyond the note. |
| `similar:packages/component-uniqueness/tests/duplicates/VitalsCard.tsx#VitalsCard=>packages/component-uniqueness/tests/NOT_duplicates/Accordion.tsx#Accordion` | VitalsCard | `packages/component-uniqueness/tests/duplicates/VitalsCard.tsx:3` | Accordion | `packages/component-uniqueness/tests/NOT_duplicates/Accordion.tsx:9` | 0.20 | Structure | No action needed beyond the note. |

### Why each one matched

- **ProfileDropdown** — `ProfileDropdown` looks like canonical `AccountMenu`, but not closely enough to call it a copy — 0.54 (54%).
  scores  Structure 98%  ·  Styles 100%  ·  Behavior 0%  ·  Accessibility 0%  ·  Framework 0%  ·  Name 0%
  Structure  98%  structure (tree)
    chain 4/4  ·  quality 100%  ·  CSS agreement 100%  ·  class names differ
    matched nodes  div, ul, li, button
  Styles  100%  styles (9/9 properties agree across 4 node pair(s))
    div  padding: 4px, padding-bottom: 4px, padding-left: 4px, padding-right: 4px, padding-top: 4px, width: 220px
    ul  display: flex, flex-direction: column
    button  font-size: 13px
  Behavior  0%  0 shared event(s)  (1↔1)
    only local  choose
    only canonical  pick
  Framework  0%  0 shared component usage(s)  (1↔2)
    only local  OptionList
    only canonical  MenuSurface, MenuList
  **Fix** — No action needed beyond the note.

- **PhotoTile** — `PhotoTile` looks like canonical `MediaCard`, but not closely enough to call it a copy — 0.54 (54%).
  scores  Structure 98%  ·  Styles 100%  ·  Behavior 0%  ·  Accessibility 0%  ·  Framework 0%  ·  Name 0%
  Structure  98%  structure (tree)
    chain 6/6  ·  quality 100%  ·  CSS agreement 100%  ·  class names differ
    matched nodes  figure, div, img, figcaption, h3, p
  Styles  100%  styles (10/10 properties agree across 3 node pair(s))
    figure  margin: 0, margin-bottom: 0, margin-left: 0, margin-right: 0, margin-top: 0, overflow: hidden, width: 280px
    div  height: 160px, position: relative, width: 100%
  Framework  0%  0 shared component usage(s)  (0↔5)
    only canonical  MediaFigure, MediaFrame, MediaCaption, MediaHeading, MediaNote
  **Fix** — No action needed beyond the note.

- **TestimonialPanel** — `TestimonialPanel` looks like canonical `QuoteCard`, but not closely enough to call it a copy — 0.54 (54%).
  scores  Structure 98%  ·  Styles 100%  ·  Behavior 0%  ·  Accessibility 0%  ·  Framework 0%  ·  Name 0%
  Structure  98%  structure (tree)
    chain 4/4  ·  quality 100%  ·  CSS agreement 100%  ·  class names differ
    matched nodes  section, blockquote, footer, span
  Styles  100%  styles (11/11 properties agree across 3 node pair(s))
    section  padding: 24px, padding-bottom: 24px, padding-left: 24px, padding-right: 24px, padding-top: 24px
    footer  margin: 12px 0 0, margin-bottom: 0, margin-left: 0, margin-right: 0, margin-top: 12px
    span  font-size: 12px
  Framework  0%  0 shared component usage(s)  (0↔1)
    only canonical  Surface
  **Fix** — No action needed beyond the note.

- **WorkQueue** — `WorkQueue` looks like canonical `TaskRow`, but not closely enough to call it a copy — 0.54 (54%).
  scores  Structure 75%  ·  Styles 56%  ·  Behavior 50%  ·  Accessibility 75%  ·  Framework 0%  ·  Name 0%
  Structure  75%  structure (tree)
    chain 7/8  ·  quality 86%  ·  CSS agreement 42%  ·  class names differ
    matched nodes  li, input, div, span, span, span, span
  Styles  56%  styles (9/16 properties agree across 3 node pair(s))
    li  align-items: center, display: flex, gap: 12px
    div  display: flex, flex: 1 1 0%, flex-basis: 0%, flex-direction: column, flex-grow: 1
    span  font-size: 13px
    only local  li padding: 12px 20px, li padding-bottom: 12px, li padding-left: 20px, li padding-right: 20px, li padding-top: 12px
    only canonical  li padding-block: 12px, li padding-inline: 20px
  Behavior  50%  1 shared event(s)  (1↔2)
    shared  change
    only canonical  click
  Accessibility  75%  1 shared a11y token(s)  (1↔1)
    shared  aria-label:mark 
  Framework  0%  0 shared component usage(s)  (8↔0)
    only local  RowList, Row, RowCheck, RowMain, RowTitle, RowMeta, OutlinePill, StatusPill
  **Fix** — No action needed beyond the note.

- **DashboardSidebar** — `DashboardSidebar` looks like canonical `OverviewAside`, but not closely enough to call it a copy — 0.52 (52%).
  scores  Structure 94%  ·  Styles 100%  ·  Behavior 0%  ·  Accessibility 0%  ·  Framework 0%  ·  Name 0%
  Structure  94%  structure (tree)
    chain 23/24  ·  quality 98%  ·  CSS agreement 88%  ·  class names differ
    matched nodes  section, h2, form, label, input, button, section, h2, ol, li, Icon, div, span, span, section, h2, ul, li, img, div, …+3 more
  Styles  100%  styles (24/24 properties agree across 5 node pair(s))
    section  padding: 20px, padding-bottom: 20px, padding-left: 20px, padding-right: 20px, padding-top: 20px
    ol  display: flex, flex-direction: column, gap: 12px, margin: 12px 0 0, margin-bottom: 0, margin-left: 0, margin-right: 0, margin-top: 12px, padding: 0, padding-bottom: 0, padding-left: 0, padding-right: 0, padding-top: 0
    li  align-items: flex-start, display: flex, gap: 8px
    div  display: flex, flex-direction: column
    span  font-size: 12px
  Behavior  0%  0 shared event(s)  (2↔2)
    only local  change, submit
    only canonical  invite, inviteemailchange
  Accessibility  0%  0 shared a11y token(s)  (1↔0)
    only local  aria-hidden:true
  Framework  0%  0 shared component usage(s)  (23↔3)
    only local  PaddedPanel, PanelTitle, InviteForm, FieldLabel, TextField, DarkAction, PaddedPanel, PanelTitle, Feed, FeedRow, Icon, FeedMain, FeedText, TinyMuted, PaddedPanel, PanelTitle, Roster, RosterRow, Image, RowMain, RosterName, TinyMuted, TinyLink
    only canonical  InviteTeammate, ActivityFeed, TeamRoster
  **Fix** — No action needed beyond the note.

- **PlaylistPager** — `PlaylistPager` looks like canonical `TransportControls`, but not closely enough to call it a copy — 0.51 (51%).
  scores  Structure 51%  ·  Styles 100%  ·  Behavior 100%  ·  Accessibility 3%  ·  Framework 0%  ·  Name 0%
  Structure  51%  structure (tree)
    chain 6/10  ·  quality 91%  ·  CSS agreement 73%  ·  1 CSS conflict(s)  ·  class names differ
    matched nodes  nav↔div, a↔button, svg, a↔button, svg, select↔input
  Styles  100%  styles (5/5 properties agree across 3 node pair(s))
    nav  align-items: center, display: flex, gap: 12px, padding-block: 12px, padding-inline: 16px
  Behavior  100%  2 shared event(s)  (2↔2)
    shared  change, click
  Accessibility  3%  1 shared a11y token(s)  (5↔8)
    shared  aria-hidden:true
    only local  aria-label:next page, aria-label:pagination, aria-label:previous page, aria-label:rows per page
    only canonical  aria-label:next track, aria-label:pause, aria-label:playback, aria-label:previous track, aria-label:seek, aria-pressed:true, role:group
  Framework  0%  0 shared component usage(s)  (4↔3)
    only local  Link, ChevronLeft, Link, ChevronRight
    only canonical  SkipBack, Play, SkipForward
  **Fix** — No action needed beyond the note.

- **DashboardColophon** — `DashboardColophon` looks like canonical `OverviewFooter`, but not closely enough to call it a copy — 0.51 (51%).
  scores  Structure 87%  ·  Styles 38%  ·  Behavior 0%  ·  Accessibility 100%  ·  Framework 0%  ·  Name 0%
  Structure  87%  structure (tree)
    chain 5/5  ·  quality 87%  ·  CSS agreement 52%  ·  class names differ
    matched nodes  footer, div, p, nav, a
  Styles  38%  styles (8/21 properties agree across 4 node pair(s))
    div  align-items: center, display: flex, justify-content: space-between, max-width: 1120px
    nav  align-items: center, display: flex, gap: 16px
    a  font-size: 12px
    only local  footer padding: 16px 24px, footer padding-bottom: 16px, footer padding-left: 24px, footer padding-right: 24px, footer padding-top: 16px, div margin: 0 auto, div margin-bottom: 0, div margin-left: auto, div margin-right: auto, div margin-top: 0
    only canonical  footer padding-block: 16px, footer padding-inline: 24px, div margin-inline: auto
  Accessibility  100%  1 shared a11y token(s)  (1↔1)
    shared  aria-label:footer
  Framework  0%  0 shared component usage(s)  (5↔1)
    only local  PageFoot, FootInner, Copyright, NavBar, FootLink
    only canonical  Link
  **Fix** — No action needed beyond the note.

- **MetricTiles** — `MetricTiles` looks like canonical `StatCard`, but not closely enough to call it a copy — 0.51 (51%).
  scores  Structure 67%  ·  Styles 92%  ·  Behavior 0%  ·  Accessibility 100%  ·  Framework 0%  ·  Name 0%
  Structure  67%  structure (tree)
    chain 5/7  ·  quality 97%  ·  CSS agreement 89%  ·  1 CSS conflict(s)  ·  class names differ
    matched nodes  article, header, h3, p, span
  Styles  92%  styles (12/13 properties agree across 3 node pair(s))
    article  display: flex, flex-direction: column, gap: 6px, padding: 16px, padding-bottom: 16px, padding-left: 16px, padding-right: 16px, padding-top: 16px
    header  align-items: center, display: flex, gap: 6px
    h3  font-size: 12px
    only canonical  article width: 220px
  Accessibility  100%  1 shared a11y token(s)  (1↔1)
    shared  aria-hidden:true
  Framework  0%  0 shared component usage(s)  (7↔1)
    only local  TileGrid, Tile, TileHead, Icon, TileLabel, TileNumber, TileTrend
    only canonical  TrendingUp
  **Fix** — No action needed beyond the note.

- **FullBadgeDup** — `FullBadgeDup` looks like canonical `Badge`, but not closely enough to call it a copy — 0.48 (49%).
  scores  Structure 100%  ·  Styles 33%  ·  Behavior 0%  ·  Accessibility 0%  ·  Framework 0%  ·  Name 35%
  Structure  100%  structure (tree)
    chain 4/4  ·  quality 100%  ·  CSS agreement 100%
    matched nodes  span, svg, circle, span
  Styles  33%  styles (1/1 properties agree across 3 node pair(s))
    span  font-size: var(--text-xs)
  Accessibility  0%  1 shared a11y token(s)  (1↔1)
    shared  aria-hidden:true
  Name  35%  FullBadgeDup ↔ Badge
    match  fuzzy-name  ·  word overlap 0%
  **Fix** — No action needed beyond the note.

- **DashboardMasthead** — `DashboardMasthead` looks like canonical `OverviewHeader`, but not closely enough to call it a copy — 0.47 (47%).
  scores  Structure 90%  ·  Styles 71%  ·  Behavior 0%  ·  Accessibility 0%  ·  Framework 0%  ·  Name 0%
  Structure  90%  structure (tree)
    chain 13/14  ·  quality 97%  ·  CSS agreement 84%  ·  class names differ
    matched nodes  header, a, nav, a, form, label, input, button, svg, button, svg, span, img
  Styles  71%  styles (15/21 properties agree across 4 node pair(s))
    header  align-items: center, display: flex, gap: 24px, height: 64px, position: sticky, top: 0, z-index: 10
    form  align-items: center, display: flex, gap: 8px, margin: 0 0 0 auto, margin-bottom: 0, margin-left: auto, margin-right: 0, margin-top: 0
    only local  header padding: 0 24px, header padding-bottom: 0, header padding-left: 24px, header padding-right: 24px, header padding-top: 0
    only canonical  header padding-inline: 24px
  Behavior  0%  0 shared event(s)  (3↔3)
    only local  change, click, submit
    only canonical  open, querychange, search
  Accessibility  0%  0 shared a11y token(s)  (6↔0)
    only local  aria-current:page, aria-hidden:true, aria-label:main, aria-label:notifications, aria-label:search, role:search
  Framework  0%  0 shared component usage(s)  (14↔5)
    only local  TopBar, Wordmark, NavBar, CurrentNavItem, NavItem, SearchForm, ScreenReaderText, SearchField, IconSubmit, Search, RoundIcon, Bell, UnreadDot, Image
    only canonical  BrandMark, PrimaryNav, SearchBox, NotificationBell, HeaderAvatar
  **Fix** — No action needed beyond the note.

- **OptionList** — `OptionList` looks like canonical `AccountMenu`, but not closely enough to call it a copy — 0.45 (45%).
  scores  Structure 75%  ·  Styles 100%  ·  Behavior 0%  ·  Accessibility 0%  ·  Framework 0%  ·  Name 0%
  Structure  75%  structure (tree)
    chain 3/4  ·  quality 100%  ·  CSS agreement 100%  ·  class names differ
    matched nodes  ul, li, button
  Styles  100%  styles (3/3 properties agree across 3 node pair(s))
    ul  display: flex, flex-direction: column
    button  font-size: 13px
  Behavior  0%  0 shared event(s)  (1↔1)
    only local  choose
    only canonical  pick
  Accessibility  0%  0 shared a11y token(s)  (2↔0)
    only local  aria-label:account, role:menu
  Framework  0%  0 shared component usage(s)  (1↔2)
    only local  OptionRow
    only canonical  MenuSurface, MenuList
  **Fix** — No action needed beyond the note.

- **ProfileDropdown** — `ProfileDropdown` looks like canonical `MenuList`, but not closely enough to call it a copy — 0.45 (45%).
  scores  Structure 75%  ·  Styles 100%  ·  Behavior 0%  ·  Accessibility 0%  ·  Framework 0%  ·  Name 0%
  Structure  75%  structure (tree)
    chain 3/4  ·  quality 100%  ·  CSS agreement 100%  ·  class names differ
    matched nodes  ul, li, button
  Styles  100%  styles (3/3 properties agree across 3 node pair(s))
    ul  display: flex, flex-direction: column
    button  font-size: 13px
  Behavior  0%  0 shared event(s)  (1↔1)
    only local  choose
    only canonical  pick
  Accessibility  0%  0 shared a11y token(s)  (0↔2)
    only canonical  aria-label:account, role:menu
  Framework  0%  0 shared component usage(s)  (1↔1)
    only local  OptionList
    only canonical  MenuEntry
  **Fix** — No action needed beyond the note.

- **DeliveryTracks** — `DeliveryTracks` looks like canonical `MilestoneBoard`, but not closely enough to call it a copy — 0.45 (45%).
  scores  Structure 75%  ·  Styles 100%  ·  Behavior 0%  ·  Accessibility 0%  ·  Framework 0%  ·  Name 0%
  Structure  75%  structure (tree)
    chain 12/16  ·  quality 100%  ·  CSS agreement 100%  ·  class names differ
    matched nodes  div, article, img, h3, p, div, div, div, span, footer, span, a
  Styles  100%  styles (25/25 properties agree across 5 node pair(s))
    div  display: grid, gap: 12px, grid-template-columns: repeat(3, minmax(0, 1fr)), padding: 20px, padding-bottom: 20px, padding-left: 20px, padding-right: 20px, padding-top: 20px, align-items: center, display: flex, gap: 8px, flex: 1 1 0%, flex-basis: 0%, flex-grow: 1, height: 6px, overflow: hidden
    article  display: flex, flex-direction: column, gap: 8px, padding: 14px, padding-bottom: 14px, padding-left: 14px, padding-right: 14px, padding-top: 14px
  Accessibility  0%  0 shared a11y token(s)  (5↔0)
    only local  aria-label: progress, aria-valuemax:true, aria-valuemin:true, aria-valuenow:true, role:progressbar
  Framework  0%  0 shared component usage(s)  (12↔1)
    only local  BoardGrid, BoardCard, Image, CardTitle, CardText, MeterRow, MeterTrack, MeterFill, MeterValue, CardFoot, TinyMuted, TinyLink
    only canonical  MilestoneCard
  **Fix** — No action needed beyond the note.

- **SubscribePanel** — `SubscribePanel` looks like canonical `NewsletterSignup`, but not closely enough to call it a copy — 0.45 (45%).
  scores  Structure 61%  ·  Styles 100%  ·  Behavior 33%  ·  Accessibility 0%  ·  Framework 0%  ·  Name 0%
  Structure  61%  structure (tree)
    chain 4/6  ·  quality 96%  ·  CSS agreement 81%  ·  1 CSS conflict(s)
    matched nodes  form, label, input, button
  Styles  100%  styles (10/10 properties agree across 2 node pair(s))
    form  display: flex, flex-direction: column, gap: 8px, padding: 16px, padding-bottom: 16px, padding-left: 16px, padding-right: 16px, padding-top: 16px, width: 360px
    label  font-size: 12px
  Behavior  33%  1 shared event(s)  (1↔3)
    shared  submit
    only canonical  edit, press
  Framework  0%  0 shared component usage(s)  (2↔2)
    only local  EmailInput, ActionButton
    only canonical  SignupField, SubmitControl
  **Fix** — No action needed beyond the note.

- **ActionButton** — `ActionButton` looks like canonical `PrimaryAction`, but not closely enough to call it a copy — 0.41 (41%).
  scores  Structure 46%  ·  Styles 67%  ·  Behavior 50%  ·  Accessibility 25%  ·  Framework 0%  ·  Name 30%
  Structure  46%  structure (tree)
    chain 3/3  ·  quality 70%  ·  CSS agreement 30%  ·  4 CSS conflict(s)  ·  class names differ
    matched nodes  button, svg, span
  Styles  67%  styles (2/2 properties agree across 2 node pair(s))
    button  font-size: 13px
    span  font-size: 13px
  Behavior  50%  1 shared event(s)  (1↔1)
    shared  click
  Accessibility  25%  1 shared a11y token(s)  (1↔1)
    shared  aria-hidden:true
  Framework  0%  0 shared component usage(s)  (1↔0)
    only local  Loader2
  Name  30%  ActionButton ↔ PrimaryAction
    match  word-overlap  ·  word overlap 50%
  **Fix** — No action needed beyond the note.

- **WorkspaceDashboard** — `WorkspaceDashboard` looks like canonical `ProjectOverview`, but not closely enough to call it a copy — 0.38 (38%).
  scores  Structure 67%  ·  Styles 76%  ·  Behavior 0%  ·  Accessibility 0%  ·  Framework 0%  ·  Name 0%
  Structure  67%  structure (tree)
    chain 83/118  ·  quality 95%  ·  CSS agreement 75%  ·  class names differ
    matched nodes  div, header, a, nav, a, form, label, input, button, svg, button, svg, span, img, div, main, section, header, h2, button, …+63 more
  Styles  76%  styles (41/54 properties agree across 9 node pair(s))
    div  display: flex, flex-direction: column, min-height: 100vh, flex: 1 1 0%, flex-basis: 0%, flex-grow: 1, gap: 24px, max-width: 1120px, width: 100%, display: grid, gap: 12px, grid-template-columns: repeat(3, minmax(0, 1fr)), padding: 20px, padding-bottom: 20px, padding-left: 20px, padding-right: 20px, padding-top: 20px, align-items: center, gap: 8px, height: 6px, overflow: hidden
    main  display: flex, flex: 1 1 0%, flex-basis: 0%, flex-direction: column, flex-grow: 1, gap: 24px
    article  display: flex, flex-direction: column, gap: 8px, padding: 14px, padding-bottom: 14px, padding-left: 14px, padding-right: 14px, padding-top: 14px
    only local  div margin: 0 auto, div margin-bottom: 0, div margin-left: auto, div margin-right: auto, div margin-top: 0, div padding: 24px, div padding-bottom: 24px, div padding-left: 24px, div padding-right: 24px, div padding-top: 24px
    only canonical  div margin-inline: auto, div padding-block: 24px, div padding-inline: 24px
  Behavior  0%  0 shared event(s)  (6↔6)
    only local  click, email, runsearch, sendinvite, term, toggle
    only canonical  invite, inviteemailchange, newtask, querychange, search, toggletask
  Framework  0%  0 shared component usage(s)  (22↔3)
    only local  Shell, DashboardMasthead, Body, Primary, Panel, PanelHead, PanelTitle, PrimaryAction, MetricTiles, Panel, PanelHead, PanelTitle, CountPill, WorkQueue, Panel, PanelHead, PanelTitle, MutedNote, DeliveryTracks, Secondary, DashboardSidebar, DashboardColophon
    only canonical  OverviewHeader, OverviewContent, OverviewFooter
  **Fix** — No action needed beyond the note.

- **DashboardMasthead** — `DashboardMasthead` looks like canonical `SearchBox`, but not closely enough to call it a copy — 0.37 (37%).
  scores  Structure 0%  ·  Styles 100%  ·  Behavior 100%  ·  Accessibility 36%  ·  Framework 35%  ·  Name 0%
  Structure  0%  structure (tree)
    chain 5/14  ·  quality 95%  ·  CSS agreement 85%  ·  class names differ
    matched nodes  form, label, input, button, svg
  Styles  100%  styles (8/8 properties agree across 3 node pair(s))
    form  align-items: center, display: flex, gap: 8px, margin: 0 0 0 auto, margin-bottom: 0, margin-left: auto, margin-right: 0, margin-top: 0
  Behavior  100%  3 shared event(s)  (3↔3)
    shared  change, click, submit
  Accessibility  36%  3 shared a11y token(s)  (6↔3)
    shared  aria-hidden:true, aria-label:search, role:search
    only local  aria-current:page, aria-label:main, aria-label:notifications
  Framework  35%  1 shared component usage(s)  (14↔1)
    shared  Search
    passed props  Search: aria-hidden
    only local  TopBar, Wordmark, NavBar, CurrentNavItem, NavItem, SearchForm, ScreenReaderText, SearchField, IconSubmit, RoundIcon, Bell, UnreadDot, Image
  **Fix** — No action needed beyond the note.

- **WorkspaceDashboard** — `WorkspaceDashboard` looks like canonical `OverviewContent`, but not closely enough to call it a copy — 0.36 (36%).
  scores  Structure 62%  ·  Styles 75%  ·  Behavior 0%  ·  Accessibility 0%  ·  Framework 0%  ·  Name 0%
  Structure  62%  structure (tree)
    chain 64/99  ·  quality 95%  ·  CSS agreement 75%  ·  class names differ
    matched nodes  div, main, section, header, h2, button, div, article, header, h3, p, span, section, header, h2, span, ul, li, input, div, …+44 more
  Styles  75%  styles (38/51 properties agree across 8 node pair(s))
    div  display: flex, flex: 1 1 0%, flex-basis: 0%, flex-grow: 1, gap: 24px, max-width: 1120px, width: 100%, display: grid, gap: 12px, grid-template-columns: repeat(3, minmax(0, 1fr)), padding: 20px, padding-bottom: 20px, padding-left: 20px, padding-right: 20px, padding-top: 20px, align-items: center, gap: 8px, height: 6px, overflow: hidden
    main  display: flex, flex: 1 1 0%, flex-basis: 0%, flex-direction: column, flex-grow: 1, gap: 24px
    article  display: flex, flex-direction: column, gap: 8px, padding: 14px, padding-bottom: 14px, padding-left: 14px, padding-right: 14px, padding-top: 14px
    only local  div margin: 0 auto, div margin-bottom: 0, div margin-left: auto, div margin-right: auto, div margin-top: 0, div padding: 24px, div padding-bottom: 24px, div padding-left: 24px, div padding-right: 24px, div padding-top: 24px
    only canonical  div margin-inline: auto, div padding-block: 24px, div padding-inline: 24px
  Behavior  0%  0 shared event(s)  (6↔4)
    only local  click, email, runsearch, sendinvite, term, toggle
    only canonical  invite, inviteemailchange, newtask, toggletask
  Framework  0%  0 shared component usage(s)  (22↔2)
    only local  Shell, DashboardMasthead, Body, Primary, Panel, PanelHead, PanelTitle, PrimaryAction, MetricTiles, Panel, PanelHead, PanelTitle, CountPill, WorkQueue, Panel, PanelHead, PanelTitle, MutedNote, DeliveryTracks, Secondary, DashboardSidebar, DashboardColophon
    only canonical  OverviewMain, OverviewAside
  **Fix** — No action needed beyond the note.

- **WorkQueue** — `WorkQueue` looks like canonical `TaskList`, but not closely enough to call it a copy — 0.35 (35%).
  scores  Structure 59%  ·  Styles 75%  ·  Behavior 0%  ·  Accessibility 0%  ·  Framework 0%  ·  Name 0%
  Structure  59%  structure (tree)
    chain 8/12  ·  quality 88%  ·  CSS agreement 56%  ·  class names differ
    matched nodes  ul, li, input, div, span, span, span, span
  Styles  75%  styles (21/28 properties agree across 4 node pair(s))
    ul  display: flex, flex-direction: column, margin: 0, margin-bottom: 0, margin-left: 0, margin-right: 0, margin-top: 0, padding: 0, padding-bottom: 0, padding-left: 0, padding-right: 0, padding-top: 0
    li  align-items: center, display: flex, gap: 12px
    div  display: flex, flex: 1 1 0%, flex-basis: 0%, flex-direction: column, flex-grow: 1
    span  font-size: 13px
    only local  li padding: 12px 20px, li padding-bottom: 12px, li padding-left: 20px, li padding-right: 20px, li padding-top: 12px
    only canonical  li padding-block: 12px, li padding-inline: 20px
  Behavior  0%  0 shared event(s)  (1↔1)
    only local  change
    only canonical  toggletask
  Accessibility  0%  0 shared a11y token(s)  (1↔0)
    only local  aria-label:mark 
  Framework  0%  0 shared component usage(s)  (8↔1)
    only local  RowList, Row, RowCheck, RowMain, RowTitle, RowMeta, OutlinePill, StatusPill
    only canonical  TaskRow
  **Fix** — No action needed beyond the note.

- **PressableAction** — `PressableAction` looks like canonical `SubmitControl`, but not closely enough to call it a copy — 0.34 (34%).
  scores  Structure 46%  ·  Styles 38%  ·  Behavior 50%  ·  Accessibility 25%  ·  Framework 0%  ·  Name 0%
  Structure  46%  structure (tree)
    chain 3/3  ·  quality 70%  ·  CSS agreement 30%  ·  4 CSS conflict(s)  ·  class names differ
    matched nodes  div↔button, svg, span
  Styles  38%  styles (5/13 properties agree across 2 node pair(s))
    div  align-items: center, display: inline-flex, font-size: 13px, padding-block: 8px
    span  font-size: 13px
    differ  div gap: 8px ≠ 6px, div padding-inline: 16px ≠ 14px
    only canonical  div justify-content: center, div margin: 4px 0 0, div margin-bottom: 0, div margin-left: 0, div margin-right: 0, div margin-top: 4px
  Behavior  50%  1 shared event(s)  (2↔1)
    shared  click
    only local  keydown
  Accessibility  25%  1 shared a11y token(s)  (3↔1)
    shared  aria-hidden:true
    only local  aria-disabled:true, role:button
  Framework  0%  0 shared component usage(s)  (0↔1)
    only canonical  Loader2
  **Fix** — No action needed beyond the note.

- **AuthorCard** — `AuthorCard` looks like canonical `BlockedTile`, but not closely enough to call it a copy — 0.31 (31%).
  scores  Structure 49%  ·  Styles 80%  ·  Behavior 0%  ·  Accessibility 0%  ·  Framework 0%  ·  Name 0%
  Structure  49%  structure (tree)
    chain 3/5  ·  quality 91%  ·  CSS agreement 78%  ·  2 CSS conflict(s)  ·  class names differ
    matched nodes  article, h3, p
  Styles  80%  styles (8/10 properties agree across 2 node pair(s))
    article  display: flex, flex-direction: column, gap: 6px, padding: 16px, padding-bottom: 16px, padding-left: 16px, padding-right: 16px, padding-top: 16px
    differ  p font-size: 12px ≠ 24px
    only local  article width: 220px
  Accessibility  0%  0 shared a11y token(s)  (0↔1)
    only canonical  aria-hidden:true
  Framework  0%  0 shared component usage(s)  (2↔4)
    only local  Image, Link
    only canonical  TileFrame, TileHeading, TileValue, TileDelta
  **Fix** — No action needed beyond the note.

- **AuthorCard** — `AuthorCard` looks like canonical `CoverageTile`, but not closely enough to call it a copy — 0.31 (31%).
  scores  Structure 49%  ·  Styles 80%  ·  Behavior 0%  ·  Accessibility 0%  ·  Framework 0%  ·  Name 0%
  Structure  49%  structure (tree)
    chain 3/5  ·  quality 91%  ·  CSS agreement 78%  ·  2 CSS conflict(s)  ·  class names differ
    matched nodes  article, h3, p
  Styles  80%  styles (8/10 properties agree across 2 node pair(s))
    article  display: flex, flex-direction: column, gap: 6px, padding: 16px, padding-bottom: 16px, padding-left: 16px, padding-right: 16px, padding-top: 16px
    differ  p font-size: 12px ≠ 24px
    only local  article width: 220px
  Accessibility  0%  0 shared a11y token(s)  (0↔1)
    only canonical  aria-hidden:true
  Framework  0%  0 shared component usage(s)  (2↔4)
    only local  Image, Link
    only canonical  TileFrame, TileHeading, TileValue, TileDelta
  **Fix** — No action needed beyond the note.

- **FilterDrawer** — `FilterDrawer` looks like canonical `CollapsibleFilters`, but not closely enough to call it a copy — 0.29 (30%).
  scores  Structure 0%  ·  Styles 100%  ·  Behavior 50%  ·  Accessibility 50%  ·  Framework 0%  ·  Name 20%
  Structure  0%  structure (tree)
    chain 6/14  ·  quality 98%  ·  CSS agreement 93%  ·  class names differ
    matched nodes  div, label, input, label, input, button
  Styles  100%  styles (15/15 properties agree across 4 node pair(s))
    div  padding: 16px, padding-bottom: 16px, padding-left: 16px, padding-right: 16px, padding-top: 16px, display: flex, flex-direction: column, gap: 8px, margin: 12px 0 0, margin-bottom: 0, margin-left: 0, margin-right: 0, margin-top: 12px
    label  font-size: 13px
    input  font-size: 13px
  Behavior  50%  1 shared event(s)  (1↔1)
    shared  click
  Accessibility  50%  1 shared a11y token(s)  (3↔1)
    shared  aria-expanded:true
    only local  aria-label:product filters, role:region
  Name  20%  FilterDrawer ↔ CollapsibleFilters
    match  word-overlap  ·  word overlap 33%
  **Fix** — No action needed beyond the note.

- **PressableAction** — `PressableAction` looks like canonical `NotificationBell`, but not closely enough to call it a copy — 0.29 (29%).
  scores  Structure 33%  ·  Styles 20%  ·  Behavior 50%  ·  Accessibility 50%  ·  Framework 0%  ·  Name 0%
  Structure  33%  structure (tree)
    chain 3/3  ·  quality 63%  ·  CSS agreement 10%  ·  2 CSS conflict(s)  ·  class names differ
    matched nodes  div↔button, svg, span
  Styles  20%  styles (2/10 properties agree across 2 node pair(s))
    div  align-items: center, display: inline-flex
    only local  div font-size: 13px, div gap: 8px, div padding-block: 8px, div padding-inline: 16px
    only canonical  div height: 36px, div justify-content: center, div position: relative, div width: 36px
  Behavior  50%  1 shared event(s)  (2↔1)
    shared  click
    only local  keydown
  Accessibility  50%  1 shared a11y token(s)  (3↔2)
    shared  aria-hidden:true
    only local  aria-disabled:true, role:button
    only canonical  aria-label:notifications
  Framework  0%  0 shared component usage(s)  (0↔1)
    only canonical  Bell
  **Fix** — No action needed beyond the note.

- **ActionButton** — `ActionButton` looks like canonical `NewsletterSignup`, but not closely enough to call it a copy — 0.25 (25%).
  scores  Structure 50%  ·  Styles 33%  ·  Behavior 0%  ·  Accessibility 0%  ·  Framework 0%  ·  Name 0%
  Structure  50%  structure (tree)
    chain 3/6  ·  quality 100%  ·  CSS agreement 100%  ·  class names differ
    matched nodes  button, svg, span
  Styles  33%  styles (1/1 properties agree across 2 node pair(s))
    button  font-size: 13px
  Behavior  0%  0 shared event(s)  (1↔3)
    only local  click
    only canonical  edit, press, submit
  Accessibility  0%  0 shared a11y token(s)  (1↔0)
    only local  aria-hidden:true
  Framework  0%  0 shared component usage(s)  (1↔2)
    only local  Loader2
    only canonical  SignupField, SubmitControl
  **Fix** — No action needed beyond the note.

- **DashboardSidebar** — `DashboardSidebar` looks like canonical `InviteTeammate`, but not closely enough to call it a copy — 0.25 (25%).
  scores  Structure 0%  ·  Styles 100%  ·  Behavior 67%  ·  Accessibility 0%  ·  Framework 0%  ·  Name 0%
  Structure  0%  structure (tree)
    chain 6/23  ·  quality 91%  ·  CSS agreement 64%  ·  class names differ
    matched nodes  section, h2, form, label, input, button
  Styles  100%  styles (14/14 properties agree across 3 node pair(s))
    section  padding: 20px, padding-bottom: 20px, padding-left: 20px, padding-right: 20px, padding-top: 20px
    form  display: flex, flex-direction: column, gap: 8px, margin: 12px 0 0, margin-bottom: 0, margin-left: 0, margin-right: 0, margin-top: 12px
    label  font-size: 12px
  Behavior  67%  2 shared event(s)  (2↔3)
    shared  change, submit
    only canonical  click
  Accessibility  0%  0 shared a11y token(s)  (1↔0)
    only local  aria-hidden:true
  Framework  0%  0 shared component usage(s)  (23↔0)
    only local  PaddedPanel, PanelTitle, InviteForm, FieldLabel, TextField, DarkAction, PaddedPanel, PanelTitle, Feed, FeedRow, Icon, FeedMain, FeedText, TinyMuted, PaddedPanel, PanelTitle, Roster, RosterRow, Image, RowMain, RosterName, TinyMuted, TinyLink
  **Fix** — No action needed beyond the note.

- **SubscribePanel** — `SubscribePanel` looks like canonical `InviteTeammate`, but not closely enough to call it a copy — 0.25 (25%).
  scores  Structure 40%  ·  Styles 27%  ·  Behavior 33%  ·  Accessibility 0%  ·  Framework 0%  ·  Name 0%
  Structure  40%  structure (tree)
    chain 3/6  ·  quality 80%  ·  CSS agreement 39%  ·  class names differ
    matched nodes  form, label, input
  Styles  27%  styles (4/15 properties agree across 2 node pair(s))
    form  display: flex, flex-direction: column, gap: 8px
    input  font-size: 13px
    only local  form padding: 16px, form padding-bottom: 16px, form padding-left: 16px, form padding-right: 16px, form padding-top: 16px, form width: 360px
    only canonical  form margin: 12px 0 0, form margin-bottom: 0, form margin-left: 0, form margin-right: 0, form margin-top: 12px
  Behavior  33%  1 shared event(s)  (1↔3)
    shared  submit
    only canonical  change, click
  Framework  0%  0 shared component usage(s)  (2↔0)
    only local  EmailInput, ActionButton
  **Fix** — No action needed beyond the note.

- **RailCollapse** — `RailCollapse` looks like canonical `SortHeader`, but not closely enough to call it a copy — 0.24 (24%).
  scores  Structure 27%  ·  Styles 22%  ·  Behavior 50%  ·  Accessibility 25%  ·  Framework 0%  ·  Name 0%
  Structure  27%  structure (tree)
    chain 3/3  ·  quality 63%  ·  CSS agreement 13%  ·  3 CSS conflict(s)  ·  class names differ
    matched nodes  div↔button, span, svg
  Styles  22%  styles (2/9 properties agree across 2 node pair(s))
    div  align-items: center, display: inline-flex
    differ  div height: 36px ≠ 32px
    only local  div justify-content: center, div width: 36px
    only canonical  div font-size: 12px, div gap: 6px, div padding-inline: 10px, span font-size: 12px
  Behavior  50%  1 shared event(s)  (1↔1)
    shared  click
  Accessibility  25%  1 shared a11y token(s)  (6↔2)
    shared  aria-pressed:true
    only local  aria-label:collapse sidebar, aria-label:sidebar glyph, role:button, role:img, role:presentation
    only canonical  aria-hidden:true
  Framework  0%  0 shared component usage(s)  (1↔1)
    only local  Menu
    only canonical  ChevronDown
  **Fix** — No action needed beyond the note.

- **AlertBanner** — `AlertBanner` looks like canonical `StatCard`, but not closely enough to call it a copy — 0.21 (21%).
  scores  Structure 27%  ·  Styles 67%  ·  Behavior 0%  ·  Accessibility 0%  ·  Framework 0%  ·  Name 0%
  Structure  27%  structure (tree)
    chain 4/6  ·  quality 68%  ·  CSS agreement 43%  ·  6 CSS conflict(s)  ·  class names differ
    matched nodes  div↔article, div↔header, svg, p
  Styles  67%  styles (8/12 properties agree across 3 node pair(s))
    div  display: flex, flex-direction: column, padding: 16px, padding-bottom: 16px, padding-left: 16px, padding-right: 16px, padding-top: 16px
    differ  div gap: 8px ≠ 6px, div align-items: flex-start ≠ center, div gap: 10px ≠ 6px
    only canonical  div width: 220px
  Accessibility  0%  0 shared a11y token(s)  (0↔1)
    only canonical  aria-hidden:true
  Framework  0%  0 shared component usage(s)  (6↔1)
    only local  BannerShell, BannerLead, BannerInner, BannerCopy, BannerHeadline, BannerParagraph
    only canonical  TrendingUp
  **Fix** — No action needed beyond the note.

- **LabResultCard** — `LabResultCard` looks like canonical `Accordion`, but not closely enough to call it a copy — 0.20 (20%).
  scores  Structure 41%  ·  Styles 25%  ·  Behavior 0%  ·  Accessibility 0%  ·  Framework 0%  ·  Name 0%
  Structure  41%  structure (tree)
    chain 4/7  ·  quality 72%  ·  CSS agreement 9%  ·  class names differ
    matched nodes  div, div, span, div
  Styles  25%  styles (2/8 properties agree across 3 node pair(s))
    div  padding-inline: calc(var(--spacing) * 4)
    span  font-size: var(--text-sm)
    only local  div align-items: center, div display: flex, div justify-content: space-between, div padding-block: calc(var(--spacing) * 2)
    only canonical  span padding: 0 0 calc(var(--spacing) * 4), span padding-bottom: calc(var(--spacing) * 4)
  Behavior  0%  0 shared event(s)  (0↔1)
    only canonical  click
  Accessibility  0%  0 shared a11y token(s)  (0↔4)
    only canonical  aria-controls:panel-, aria-expanded:true, aria-hidden:true, role:region
  **Fix** — No action needed beyond the note.

- **PatientCard** — `PatientCard` looks like canonical `Accordion`, but not closely enough to call it a copy — 0.20 (20%).
  scores  Structure 41%  ·  Styles 25%  ·  Behavior 0%  ·  Accessibility 0%  ·  Framework 0%  ·  Name 0%
  Structure  41%  structure (tree)
    chain 4/7  ·  quality 72%  ·  CSS agreement 9%  ·  class names differ
    matched nodes  div, div, span, div
  Styles  25%  styles (2/8 properties agree across 3 node pair(s))
    div  padding-inline: calc(var(--spacing) * 4)
    span  font-size: var(--text-sm)
    only local  div align-items: center, div display: flex, div justify-content: space-between, div padding-block: calc(var(--spacing) * 2)
    only canonical  span padding: 0 0 calc(var(--spacing) * 4), span padding-bottom: calc(var(--spacing) * 4)
  Behavior  0%  0 shared event(s)  (0↔1)
    only canonical  click
  Accessibility  0%  0 shared a11y token(s)  (0↔4)
    only canonical  aria-controls:panel-, aria-expanded:true, aria-hidden:true, role:region
  **Fix** — No action needed beyond the note.

- **VitalsCard** — `VitalsCard` looks like canonical `Accordion`, but not closely enough to call it a copy — 0.20 (20%).
  scores  Structure 41%  ·  Styles 25%  ·  Behavior 0%  ·  Accessibility 0%  ·  Framework 0%  ·  Name 0%
  Structure  41%  structure (tree)
    chain 4/7  ·  quality 72%  ·  CSS agreement 9%  ·  class names differ
    matched nodes  div, div, span, div
  Styles  25%  styles (2/8 properties agree across 3 node pair(s))
    div  padding-inline: calc(var(--spacing) * 4)
    span  font-size: var(--text-sm)
    only local  div align-items: center, div display: flex, div justify-content: space-between, div padding-block: calc(var(--spacing) * 2)
    only canonical  span padding: 0 0 calc(var(--spacing) * 4), span padding-bottom: calc(var(--spacing) * 4)
  Behavior  0%  0 shared event(s)  (0↔1)
    only canonical  click
  Accessibility  0%  0 shared a11y token(s)  (0↔4)
    only canonical  aria-controls:panel-, aria-expanded:true, aria-hidden:true, role:region
  **Fix** — No action needed beyond the note.

## Potentially missing component (4)

Several distinct components all matched the same canonical. The codebase is missing a shared component that would unify them — not that any single one is a duplicate.

### ModalModal

3 distinct components all matched canonical `Modal`. A shared component is likely missing — weakest link 0.63.

| Component | Location | Confidence |
| --- | --- | --- |
| FullModalDup | `packages/component-uniqueness/tests/duplicates/FullModalDup.tsx:10` | 0.77 |
| TailwindModalDup | `packages/component-uniqueness/tests/duplicates/TailwindModalDup.tsx:10` | 0.77 |
| RawModalLike | `packages/component-uniqueness/tests/duplicates/raw/RawModalLike.tsx:8` | 0.63 |

**Fix** — Extract a shared component for this group and have all 3 use it.

### ModalStyledModal

3 distinct components all matched canonical `StyledModal`. A shared component is likely missing — weakest link 0.45.

| Component | Location | Confidence |
| --- | --- | --- |
| FullModalDup | `packages/component-uniqueness/tests/duplicates/FullModalDup.tsx:10` | 0.57 |
| TailwindModalDup | `packages/component-uniqueness/tests/duplicates/TailwindModalDup.tsx:10` | 0.57 |
| RawModalLike | `packages/component-uniqueness/tests/duplicates/raw/RawModalLike.tsx:8` | 0.45 |

**Fix** — Extract a shared component for this group and have all 3 use it.

### SharedDataCard

3 distinct components all matched canonical `DataCard`. A shared component is likely missing — weakest link 0.55.

| Component | Location | Confidence |
| --- | --- | --- |
| LabResultCard | `packages/component-uniqueness/tests/duplicates/LabResultCard.tsx:3` | 0.55 |
| PatientCard | `packages/component-uniqueness/tests/duplicates/PatientCard.tsx:3` | 0.55 |
| VitalsCard | `packages/component-uniqueness/tests/duplicates/VitalsCard.tsx:3` | 0.55 |

**Fix** — Extract a shared component for this group and have all 3 use it.

### SharedDetailPanel

3 distinct components all matched canonical `DetailPanel`. A shared component is likely missing — weakest link 0.60.

| Component | Location | Confidence |
| --- | --- | --- |
| LabOrderPanel | `packages/component-uniqueness/tests/duplicates/LabOrderPanel.tsx:3` | 0.60 |
| PatientSummaryPanel | `packages/component-uniqueness/tests/duplicates/PatientSummaryPanel.tsx:3` | 0.60 |
| VitalsTrendPanel | `packages/component-uniqueness/tests/duplicates/VitalsTrendPanel.tsx:3` | 0.60 |

**Fix** — Extract a shared component for this group and have all 3 use it.

## Raw HTML outside canonical packages (59)

| Element | Location | Replace with | From | Why |
| --- | --- | --- | --- | --- |
| <svg> | `packages/component-uniqueness/tests/duplicates/FullBadgeDup.tsx:19` | `CalloutGlyph` | `packages/component-uniqueness/tests/NOT_duplicates/structure/callout/CalloutGlyph.tsx` | confidence 0.24 (name 0.00, structure 0.60, styles 0.00, behavior 0.00, a11y 0.00, framework 0.00) |
| <div> | `packages/component-uniqueness/tests/duplicates/FullModalDup.tsx:13` | `GenericBlock` | `packages/component-uniqueness/tests/NOT_duplicates/GenericBlock.tsx` | confidence 0.32 (name 0.00, structure 0.60, styles 0.00, behavior 0.50, a11y 0.00, framework 0.00) |
| <div> | `packages/component-uniqueness/tests/duplicates/FullModalDup.tsx:14` | `Box` | `packages/component-uniqueness/tests/NOT_duplicates/Box.tsx` | confidence 0.24 (name 0.00, structure 0.60, styles 0.00, behavior 0.00, a11y 0.00, framework 0.00) |
| <button> | `packages/component-uniqueness/tests/duplicates/FullModalDup.tsx:22` | `LinkButton` | `packages/component-uniqueness/tests/NOT_duplicates/LinkButton.tsx` | confidence 0.35 (name 0.00, structure 0.70, styles 0.00, behavior 0.50, a11y 0.00, framework 0.00) |
| <button> | `packages/component-uniqueness/tests/duplicates/LabOrderPanel.tsx:18` | `Button` | `packages/component-uniqueness/tests/NOT_duplicates/Button.tsx` | confidence 0.43 (name 0.35, structure 0.67, styles 0.33, behavior 0.50, a11y 0.00, framework 0.00) |
| <button> | `packages/component-uniqueness/tests/duplicates/LabOrderPanel.tsx:31` | `Button` | `packages/component-uniqueness/tests/NOT_duplicates/Button.tsx` | confidence 0.42 (name 0.35, structure 0.65, styles 0.33, behavior 0.50, a11y 0.00, framework 0.00) |
| <label> | `packages/component-uniqueness/tests/duplicates/PartialDup.tsx:13` | `Button` | `packages/component-uniqueness/tests/NOT_duplicates/Button.tsx` | confidence 0.32 (name 0.00, structure 0.60, styles 0.00, behavior 0.50, a11y 0.00, framework 0.00) |
| <input> | `packages/component-uniqueness/tests/duplicates/PartialDup.tsx:15` | `Button` | `packages/component-uniqueness/tests/NOT_duplicates/Button.tsx` | confidence 0.40 (name 0.00, structure 0.68, styles 0.33, behavior 0.50, a11y 0.00, framework 0.00) |
| <button> | `packages/component-uniqueness/tests/duplicates/PartialDup.tsx:25` | `Button` | `packages/component-uniqueness/tests/NOT_duplicates/Button.tsx` | confidence 0.48 (name 0.35, structure 0.80, styles 0.33, behavior 0.50, a11y 0.00, framework 0.00) |
| <button> | `packages/component-uniqueness/tests/duplicates/PartialDup.tsx:32` | `Button` | `packages/component-uniqueness/tests/NOT_duplicates/Button.tsx` | confidence 0.48 (name 0.35, structure 0.80, styles 0.33, behavior 0.50, a11y 0.00, framework 0.00) |
| <button> | `packages/component-uniqueness/tests/duplicates/PatientSummaryPanel.tsx:18` | `Button` | `packages/component-uniqueness/tests/NOT_duplicates/Button.tsx` | confidence 0.43 (name 0.35, structure 0.67, styles 0.33, behavior 0.50, a11y 0.00, framework 0.00) |
| <button> | `packages/component-uniqueness/tests/duplicates/PatientSummaryPanel.tsx:31` | `Button` | `packages/component-uniqueness/tests/NOT_duplicates/Button.tsx` | confidence 0.42 (name 0.35, structure 0.65, styles 0.33, behavior 0.50, a11y 0.00, framework 0.00) |
| <button> | `packages/component-uniqueness/tests/duplicates/PrimaryAction.tsx:5` | `Button` | `packages/component-uniqueness/tests/NOT_duplicates/Button.tsx` | confidence 0.55 (name 0.35, structure 0.98, styles 0.33, behavior 0.50, a11y 0.00, framework 0.00) |
| <button> | `packages/component-uniqueness/tests/duplicates/SecondaryAction.tsx:5` | `Button` | `packages/component-uniqueness/tests/NOT_duplicates/Button.tsx` | confidence 0.55 (name 0.35, structure 0.98, styles 0.33, behavior 0.50, a11y 0.00, framework 0.00) |
| <div> | `packages/component-uniqueness/tests/duplicates/TailwindModalDup.tsx:13` | `GenericBlock` | `packages/component-uniqueness/tests/NOT_duplicates/GenericBlock.tsx` | confidence 0.32 (name 0.00, structure 0.60, styles 0.00, behavior 0.50, a11y 0.00, framework 0.00) |
| <div> | `packages/component-uniqueness/tests/duplicates/TailwindModalDup.tsx:14` | `Box` | `packages/component-uniqueness/tests/NOT_duplicates/Box.tsx` | confidence 0.24 (name 0.00, structure 0.60, styles 0.00, behavior 0.00, a11y 0.00, framework 0.00) |
| <button> | `packages/component-uniqueness/tests/duplicates/TailwindModalDup.tsx:22` | `LinkButton` | `packages/component-uniqueness/tests/NOT_duplicates/LinkButton.tsx` | confidence 0.35 (name 0.00, structure 0.70, styles 0.00, behavior 0.50, a11y 0.00, framework 0.00) |
| <button> | `packages/component-uniqueness/tests/duplicates/TertiaryAction.tsx:5` | `Button` | `packages/component-uniqueness/tests/NOT_duplicates/Button.tsx` | confidence 0.55 (name 0.35, structure 0.98, styles 0.33, behavior 0.50, a11y 0.00, framework 0.00) |
| <button> | `packages/component-uniqueness/tests/duplicates/VitalsTrendPanel.tsx:18` | `Button` | `packages/component-uniqueness/tests/NOT_duplicates/Button.tsx` | confidence 0.43 (name 0.35, structure 0.67, styles 0.33, behavior 0.50, a11y 0.00, framework 0.00) |
| <button> | `packages/component-uniqueness/tests/duplicates/VitalsTrendPanel.tsx:31` | `Button` | `packages/component-uniqueness/tests/NOT_duplicates/Button.tsx` | confidence 0.42 (name 0.35, structure 0.65, styles 0.33, behavior 0.50, a11y 0.00, framework 0.00) |
| <section> | `packages/component-uniqueness/tests/duplicates/a11y/InvoiceSection.tsx:23` | `MenuSurface` | `packages/component-uniqueness/tests/NOT_duplicates/a11y/menu/MenuSurface.tsx` | confidence 0.28 (name 0.00, structure 0.70, styles 0.00, behavior 0.00, a11y 0.00, framework 0.00) |
| <div> | `packages/component-uniqueness/tests/duplicates/a11y/PressableAction.tsx:19` | `MenuButton` | `packages/component-uniqueness/tests/NOT_duplicates/a11y/menu/MenuButton.tsx` | confidence 0.43 (name 0.00, structure 0.73, styles 0.43, behavior 0.50, a11y 0.00, framework 0.00) |
| <svg> | `packages/component-uniqueness/tests/duplicates/a11y/PressableAction.tsx:31` | `CalloutGlyph` | `packages/component-uniqueness/tests/NOT_duplicates/structure/callout/CalloutGlyph.tsx` | confidence 0.24 (name 0.00, structure 0.60, styles 0.00, behavior 0.00, a11y 0.00, framework 0.00) |
| <div> | `packages/component-uniqueness/tests/duplicates/a11y/RailCollapse.tsx:16` | `Button` | `packages/component-uniqueness/tests/NOT_duplicates/Button.tsx` | confidence 0.43 (name 0.00, structure 0.75, styles 0.38, behavior 0.50, a11y 0.00, framework 0.00) |
| <span> | `packages/component-uniqueness/tests/duplicates/a11y/RailCollapse.tsx:24` | `StyledBadgeComponent` | `packages/component-uniqueness/tests/NOT_duplicates/styled/StyledBadge.tsx` | confidence 0.24 (name 0.00, structure 0.60, styles 0.00, behavior 0.00, a11y 0.00, framework 0.00) |
| <button> | `packages/component-uniqueness/tests/duplicates/a11y/SheetClose.tsx:10` | `Button` | `packages/component-uniqueness/tests/NOT_duplicates/Button.tsx` | confidence 0.35 (name 0.35, structure 0.60, styles 0.00, behavior 0.50, a11y 0.00, framework 0.00) |
| <ul> | `packages/component-uniqueness/tests/duplicates/a11y/menu/OptionList.tsx:11` | `Box` | `packages/component-uniqueness/tests/NOT_duplicates/Box.tsx` | confidence 0.21 (name 0.00, structure 0.27, styles 0.67, behavior 0.00, a11y 0.00, framework 0.00) |
| <button> | `packages/component-uniqueness/tests/duplicates/a11y/menu/OptionRow.tsx:12` | `MenuButton` | `packages/component-uniqueness/tests/NOT_duplicates/a11y/menu/MenuButton.tsx` | confidence 0.63 (name 0.00, structure 1.00, styles 0.33, behavior 0.50, a11y 1.00, framework 0.00) |
| <button> | `packages/component-uniqueness/tests/duplicates/behavior/ActionButton.tsx:11` | `MenuButton` | `packages/component-uniqueness/tests/NOT_duplicates/a11y/menu/MenuButton.tsx` | confidence 0.40 (name 0.00, structure 0.70, styles 0.33, behavior 0.50, a11y 0.00, framework 0.00) |
| <label> | `packages/component-uniqueness/tests/duplicates/behavior/EmailInput.tsx:10` | `Button` | `packages/component-uniqueness/tests/NOT_duplicates/Button.tsx` | confidence 0.32 (name 0.00, structure 0.60, styles 0.00, behavior 0.50, a11y 0.00, framework 0.00) |
| <input> | `packages/component-uniqueness/tests/duplicates/behavior/EmailInput.tsx:13` | `MenuButton` | `packages/component-uniqueness/tests/NOT_duplicates/a11y/menu/MenuButton.tsx` | confidence 0.41 (name 0.00, structure 0.71, styles 0.33, behavior 0.50, a11y 0.00, framework 0.00) |
| <nav> | `packages/component-uniqueness/tests/duplicates/behavior/PlaylistPager.tsx:20` | `TileFrame` | `packages/component-uniqueness/tests/NOT_duplicates/flagship/tiles/TileFrame.tsx` | confidence 0.29 (name 0.00, structure 0.70, styles 0.09, behavior 0.00, a11y 0.00, framework 0.00) |
| <select> | `packages/component-uniqueness/tests/duplicates/behavior/PlaylistPager.tsx:43` | `Button` | `packages/component-uniqueness/tests/NOT_duplicates/Button.tsx` | confidence 0.32 (name 0.00, structure 0.60, styles 0.00, behavior 0.50, a11y 0.00, framework 0.00) |
| <option> | `packages/component-uniqueness/tests/duplicates/behavior/PlaylistPager.tsx:49` | `LinkButton` | `packages/component-uniqueness/tests/NOT_duplicates/LinkButton.tsx` | confidence 0.35 (name 0.00, structure 0.70, styles 0.00, behavior 0.50, a11y 0.00, framework 0.00) |
| <option> | `packages/component-uniqueness/tests/duplicates/behavior/PlaylistPager.tsx:50` | `LinkButton` | `packages/component-uniqueness/tests/NOT_duplicates/LinkButton.tsx` | confidence 0.35 (name 0.00, structure 0.70, styles 0.00, behavior 0.50, a11y 0.00, framework 0.00) |
| <option> | `packages/component-uniqueness/tests/duplicates/behavior/PlaylistPager.tsx:51` | `LinkButton` | `packages/component-uniqueness/tests/NOT_duplicates/LinkButton.tsx` | confidence 0.35 (name 0.00, structure 0.70, styles 0.00, behavior 0.50, a11y 0.00, framework 0.00) |
| <form> | `packages/component-uniqueness/tests/duplicates/behavior/SubscribePanel.tsx:39` | `CalloutFrame` | `packages/component-uniqueness/tests/NOT_duplicates/structure/callout/CalloutFrame.tsx` | confidence 0.28 (name 0.00, structure 0.36, styles 0.89, behavior 0.00, a11y 0.00, framework 0.00) |
| <svg> | `packages/component-uniqueness/tests/duplicates/mui/MuiBadgeDup.tsx:14` | `CalloutGlyph` | `packages/component-uniqueness/tests/NOT_duplicates/structure/callout/CalloutGlyph.tsx` | confidence 0.24 (name 0.00, structure 0.60, styles 0.00, behavior 0.00, a11y 0.00, framework 0.00) |
| <button> | `packages/component-uniqueness/tests/duplicates/raw/RawButtons.tsx:6` | `Button` | `packages/component-uniqueness/tests/NOT_duplicates/Button.tsx` | confidence 0.55 (name 0.35, structure 0.98, styles 0.33, behavior 0.50, a11y 0.00, framework 0.00) |
| <button> | `packages/component-uniqueness/tests/duplicates/raw/RawButtons.tsx:13` | `Button` | `packages/component-uniqueness/tests/NOT_duplicates/Button.tsx` | confidence 0.55 (name 0.35, structure 0.98, styles 0.33, behavior 0.50, a11y 0.00, framework 0.00) |
| <div> | `packages/component-uniqueness/tests/duplicates/raw/RawModalLike.tsx:11` | `GenericBlock` | `packages/component-uniqueness/tests/NOT_duplicates/GenericBlock.tsx` | confidence 0.32 (name 0.00, structure 0.60, styles 0.00, behavior 0.50, a11y 0.00, framework 0.00) |
| <div> | `packages/component-uniqueness/tests/duplicates/raw/RawModalLike.tsx:12` | `Box` | `packages/component-uniqueness/tests/NOT_duplicates/Box.tsx` | confidence 0.24 (name 0.00, structure 0.60, styles 0.00, behavior 0.00, a11y 0.00, framework 0.00) |
| <button> | `packages/component-uniqueness/tests/duplicates/raw/RawModalLike.tsx:20` | `LinkButton` | `packages/component-uniqueness/tests/NOT_duplicates/LinkButton.tsx` | confidence 0.35 (name 0.00, structure 0.70, styles 0.00, behavior 0.50, a11y 0.00, framework 0.00) |
| <button> | `packages/component-uniqueness/tests/duplicates/raw/RawModalLike.tsx:33` | `Button` | `packages/component-uniqueness/tests/NOT_duplicates/Button.tsx` | confidence 0.48 (name 0.35, structure 0.80, styles 0.33, behavior 0.50, a11y 0.00, framework 0.00) |
| <button> | `packages/component-uniqueness/tests/duplicates/raw/RawModalLike.tsx:40` | `Button` | `packages/component-uniqueness/tests/NOT_duplicates/Button.tsx` | confidence 0.48 (name 0.35, structure 0.80, styles 0.33, behavior 0.50, a11y 0.00, framework 0.00) |
| <div> | `packages/component-uniqueness/tests/duplicates/structure/banner/BannerShell.tsx:10` | `CalloutFrame` | `packages/component-uniqueness/tests/NOT_duplicates/structure/callout/CalloutFrame.tsx` | confidence 0.65 (name 0.00, structure 1.00, styles 1.00, behavior 0.00, a11y 1.00, framework 0.00) |
| <div> | `packages/component-uniqueness/tests/duplicates/structure/flow/FilterDrawer.tsx:16` | `CalloutFrame` | `packages/component-uniqueness/tests/NOT_duplicates/structure/callout/CalloutFrame.tsx` | confidence 0.43 (name 0.00, structure 0.85, styles 0.63, behavior 0.00, a11y 0.00, framework 0.00) |
| <label> | `packages/component-uniqueness/tests/duplicates/structure/flow/FilterDrawer.tsx:24` | `MenuButton` | `packages/component-uniqueness/tests/NOT_duplicates/a11y/menu/MenuButton.tsx` | confidence 0.43 (name 0.00, structure 0.77, styles 0.33, behavior 0.50, a11y 0.00, framework 0.00) |
| <input> | `packages/component-uniqueness/tests/duplicates/structure/flow/FilterDrawer.tsx:25` | `Button` | `packages/component-uniqueness/tests/NOT_duplicates/Button.tsx` | confidence 0.32 (name 0.00, structure 0.60, styles 0.00, behavior 0.50, a11y 0.00, framework 0.00) |
| <label> | `packages/component-uniqueness/tests/duplicates/structure/flow/FilterDrawer.tsx:28` | `MenuButton` | `packages/component-uniqueness/tests/NOT_duplicates/a11y/menu/MenuButton.tsx` | confidence 0.43 (name 0.00, structure 0.77, styles 0.33, behavior 0.50, a11y 0.00, framework 0.00) |
| <input> | `packages/component-uniqueness/tests/duplicates/structure/flow/FilterDrawer.tsx:29` | `Button` | `packages/component-uniqueness/tests/NOT_duplicates/Button.tsx` | confidence 0.32 (name 0.00, structure 0.60, styles 0.00, behavior 0.50, a11y 0.00, framework 0.00) |
| <label> | `packages/component-uniqueness/tests/duplicates/structure/flow/FilterDrawer.tsx:32` | `MenuButton` | `packages/component-uniqueness/tests/NOT_duplicates/a11y/menu/MenuButton.tsx` | confidence 0.43 (name 0.00, structure 0.77, styles 0.33, behavior 0.50, a11y 0.00, framework 0.00) |
| <input> | `packages/component-uniqueness/tests/duplicates/structure/flow/FilterDrawer.tsx:33` | `Button` | `packages/component-uniqueness/tests/NOT_duplicates/Button.tsx` | confidence 0.32 (name 0.00, structure 0.60, styles 0.00, behavior 0.50, a11y 0.00, framework 0.00) |
| <button> | `packages/component-uniqueness/tests/duplicates/structure/flow/FilterDrawer.tsx:37` | `Button` | `packages/component-uniqueness/tests/NOT_duplicates/Button.tsx` | confidence 0.35 (name 0.35, structure 0.60, styles 0.00, behavior 0.50, a11y 0.00, framework 0.00) |
| <button> | `packages/component-uniqueness/tests/duplicates/structure/flow/FilterDrawer.tsx:44` | `Button` | `packages/component-uniqueness/tests/NOT_duplicates/Button.tsx` | confidence 0.35 (name 0.35, structure 0.60, styles 0.00, behavior 0.50, a11y 0.00, framework 0.00) |
| <button> | `packages/component-uniqueness/tests/duplicates/structure/flow/FilterDrawer.tsx:56` | `LinkButton` | `packages/component-uniqueness/tests/NOT_duplicates/LinkButton.tsx` | confidence 0.35 (name 0.00, structure 0.70, styles 0.00, behavior 0.50, a11y 0.00, framework 0.00) |
| <button> | `packages/component-uniqueness/tests/duplicates/structure/flow/ZeroState.tsx:22` | `MenuButton` | `packages/component-uniqueness/tests/NOT_duplicates/a11y/menu/MenuButton.tsx` | confidence 0.41 (name 0.00, structure 0.71, styles 0.33, behavior 0.50, a11y 0.00, framework 0.00) |
| <span> | `packages/component-uniqueness/tests/duplicates/styles/ColumnCaption.tsx:13` | `StyledBadgeComponent` | `packages/component-uniqueness/tests/NOT_duplicates/styled/StyledBadge.tsx` | confidence 0.33 (name 0.00, structure 0.71, styles 0.33, behavior 0.00, a11y 0.00, framework 0.00) |
| <span> | `packages/component-uniqueness/tests/duplicates/styles/StateTag.tsx:9` | `StyledBadgeComponent` | `packages/component-uniqueness/tests/NOT_duplicates/styled/StyledBadge.tsx` | confidence 0.33 (name 0.00, structure 0.71, styles 0.33, behavior 0.00, a11y 0.00, framework 0.00) |

## Partial duplicates (parts) (31)

| Part | Location | Replace with | From | Why |
| --- | --- | --- | --- | --- |
| FullModalDup › <div> | `packages/component-uniqueness/tests/duplicates/FullModalDup.tsx:14` | `Modal` | `packages/component-uniqueness/tests/NOT_duplicates/Modal.tsx` | confidence 0.80 (name 0.00, structure 0.98, styles 1.00, behavior 0.50, a11y 1.00, framework 0.00) |
| LabOrderPanel › <div> | `packages/component-uniqueness/tests/duplicates/LabOrderPanel.tsx:22` | `DetailPanel` | `packages/component-uniqueness/tests/NOT_duplicates/DetailPanel.tsx` | confidence 0.83 (name 0.00, structure 0.98, styles 1.00, behavior 0.00, a11y 0.00, framework 0.00) |
| LabOrderPanel › <div> | `packages/component-uniqueness/tests/duplicates/LabOrderPanel.tsx:24` | `Box` | `packages/component-uniqueness/tests/NOT_duplicates/Box.tsx` | confidence 0.45 (name 0.00, structure 0.67, styles 0.17, behavior 0.00, a11y 0.00, framework 0.00) |
| LabResultCard › <div> | `packages/component-uniqueness/tests/duplicates/LabResultCard.tsx:6` | `Box` | `packages/component-uniqueness/tests/NOT_duplicates/Box.tsx` | confidence 0.52 (name 0.00, structure 0.66, styles 0.14, behavior 0.00, a11y 0.00, framework 0.00) |
| PartialDup › <div> | `packages/component-uniqueness/tests/duplicates/PartialDup.tsx:24` | `Box` | `packages/component-uniqueness/tests/NOT_duplicates/Box.tsx` | confidence 0.49 (name 0.00, structure 0.80, styles 0.50, behavior 0.00, a11y 0.00, framework 0.00) |
| PatientCard › <div> | `packages/component-uniqueness/tests/duplicates/PatientCard.tsx:6` | `Box` | `packages/component-uniqueness/tests/NOT_duplicates/Box.tsx` | confidence 0.52 (name 0.00, structure 0.66, styles 0.14, behavior 0.00, a11y 0.00, framework 0.00) |
| PatientSummaryPanel › <div> | `packages/component-uniqueness/tests/duplicates/PatientSummaryPanel.tsx:22` | `DetailPanel` | `packages/component-uniqueness/tests/NOT_duplicates/DetailPanel.tsx` | confidence 0.83 (name 0.00, structure 0.98, styles 1.00, behavior 0.00, a11y 0.00, framework 0.00) |
| PatientSummaryPanel › <div> | `packages/component-uniqueness/tests/duplicates/PatientSummaryPanel.tsx:24` | `Box` | `packages/component-uniqueness/tests/NOT_duplicates/Box.tsx` | confidence 0.45 (name 0.00, structure 0.67, styles 0.17, behavior 0.00, a11y 0.00, framework 0.00) |
| TailwindModalDup › <div> | `packages/component-uniqueness/tests/duplicates/TailwindModalDup.tsx:14` | `Modal` | `packages/component-uniqueness/tests/NOT_duplicates/Modal.tsx` | confidence 0.80 (name 0.00, structure 0.98, styles 1.00, behavior 0.50, a11y 1.00, framework 0.00) |
| VitalsCard › <div> | `packages/component-uniqueness/tests/duplicates/VitalsCard.tsx:6` | `Box` | `packages/component-uniqueness/tests/NOT_duplicates/Box.tsx` | confidence 0.52 (name 0.00, structure 0.66, styles 0.14, behavior 0.00, a11y 0.00, framework 0.00) |
| VitalsTrendPanel › <div> | `packages/component-uniqueness/tests/duplicates/VitalsTrendPanel.tsx:22` | `DetailPanel` | `packages/component-uniqueness/tests/NOT_duplicates/DetailPanel.tsx` | confidence 0.83 (name 0.00, structure 0.98, styles 1.00, behavior 0.00, a11y 0.00, framework 0.00) |
| VitalsTrendPanel › <div> | `packages/component-uniqueness/tests/duplicates/VitalsTrendPanel.tsx:24` | `Box` | `packages/component-uniqueness/tests/NOT_duplicates/Box.tsx` | confidence 0.45 (name 0.00, structure 0.67, styles 0.17, behavior 0.00, a11y 0.00, framework 0.00) |
| InvoiceSection › <dl> | `packages/component-uniqueness/tests/duplicates/a11y/InvoiceSection.tsx:29` | `BillingRegion` | `packages/component-uniqueness/tests/NOT_duplicates/a11y/BillingRegion.tsx` | confidence 0.83 (name 0.00, structure 0.98, styles 1.00, behavior 0.00, a11y 0.00, framework 0.00) |
| DashboardMasthead › <SearchForm> | `packages/component-uniqueness/tests/duplicates/flagship/DashboardMasthead.tsx:55` | `SearchBox` | `packages/component-uniqueness/tests/NOT_duplicates/flagship/header/SearchBox.tsx` | confidence 0.99 (name 0.00, structure 0.98, styles 1.00, behavior 1.00, a11y 1.00, framework 1.00) |
| DashboardSidebar › <PaddedPanel> | `packages/component-uniqueness/tests/duplicates/flagship/DashboardSidebar.tsx:57` | `InviteTeammate` | `packages/component-uniqueness/tests/NOT_duplicates/flagship/content/aside/InviteTeammate.tsx` | confidence 0.86 (name 0.00, structure 0.98, styles 1.00, behavior 1.00, a11y 0.00, framework 0.00) |
| DashboardSidebar › <PaddedPanel> | `packages/component-uniqueness/tests/duplicates/flagship/DashboardSidebar.tsx:72` | `ActivityFeed` | `packages/component-uniqueness/tests/NOT_duplicates/flagship/content/aside/ActivityFeed.tsx` | confidence 0.72 (name 0.00, structure 0.98, styles 1.00, behavior 0.00, a11y 0.00, framework 0.00) |
| DashboardSidebar › <Feed> | `packages/component-uniqueness/tests/duplicates/flagship/DashboardSidebar.tsx:74` | `ActivityItem` | `packages/component-uniqueness/tests/NOT_duplicates/flagship/content/aside/ActivityItem.tsx` | confidence 0.84 (name 0.00, structure 0.83, styles 1.00, behavior 0.00, a11y 0.50, framework 1.00) |
| DashboardSidebar › <PaddedPanel> | `packages/component-uniqueness/tests/duplicates/flagship/DashboardSidebar.tsx:87` | `OverviewAside` | `packages/component-uniqueness/tests/NOT_duplicates/flagship/content/aside/OverviewAside.tsx` | confidence 0.68 (name 0.00, structure 0.98, styles 1.00, behavior 0.00, a11y 0.00, framework 0.00) |
| DashboardSidebar › <Roster> | `packages/component-uniqueness/tests/duplicates/flagship/DashboardSidebar.tsx:89` | `TeamMember` | `packages/component-uniqueness/tests/NOT_duplicates/flagship/content/aside/TeamMember.tsx` | confidence 0.70 (name 0.00, structure 0.86, styles 1.00, behavior 0.00, a11y 0.00, framework 0.65) |
| DeliveryTracks › <BoardCard> | `packages/component-uniqueness/tests/duplicates/flagship/DeliveryTracks.tsx:53` | `MilestoneCard` | `packages/component-uniqueness/tests/NOT_duplicates/flagship/content/main/MilestoneCard.tsx` | confidence 0.79 (name 0.00, structure 0.98, styles 1.00, behavior 0.00, a11y 1.00, framework 0.65) |
| MetricTiles › <Tile> | `packages/component-uniqueness/tests/duplicates/flagship/MetricTiles.tsx:33` | `StatCard` | `packages/component-uniqueness/tests/NOT_duplicates/structure/StatCard.tsx` | confidence 0.84 (name 0.00, structure 0.98, styles 0.92, behavior 0.00, a11y 1.00, framework 0.00) |
| WorkspaceDashboard › <Body> | `packages/component-uniqueness/tests/duplicates/flagship/WorkspaceDashboard.tsx:49` | `OverviewMain` | `packages/component-uniqueness/tests/NOT_duplicates/flagship/content/main/OverviewMain.tsx` | confidence 0.68 (name 0.00, structure 0.98, styles 1.00, behavior 0.00, a11y 0.00, framework 0.00) |
| WorkspaceDashboard › <Primary> | `packages/component-uniqueness/tests/duplicates/flagship/WorkspaceDashboard.tsx:50` | `ProjectOverview` | `packages/component-uniqueness/tests/NOT_duplicates/flagship/ProjectOverview.tsx` | confidence 0.68 (name 0.00, structure 0.98, styles 1.00, behavior 0.00, a11y 0.00, framework 0.00) |
| WorkspaceDashboard › <Panel> | `packages/component-uniqueness/tests/duplicates/flagship/WorkspaceDashboard.tsx:51` | `StatCard` | `packages/component-uniqueness/tests/NOT_duplicates/structure/StatCard.tsx` | confidence 0.44 (name 0.00, structure 0.54, styles 0.92, behavior 0.00, a11y 0.00, framework 0.00) |
| WorkspaceDashboard › <Panel> | `packages/component-uniqueness/tests/duplicates/flagship/WorkspaceDashboard.tsx:69` | `MilestoneBoard` | `packages/component-uniqueness/tests/NOT_duplicates/flagship/content/main/MilestoneBoard.tsx` | confidence 0.68 (name 0.00, structure 0.98, styles 1.00, behavior 0.00, a11y 0.00, framework 0.00) |
| MuiFormOverrideDup › <Stack> | `packages/component-uniqueness/tests/duplicates/mui/MuiFormOverrideDup.tsx:50` | `MuiForm` | `packages/component-uniqueness/tests/NOT_duplicates/mui/MuiForm.tsx` | confidence 0.97 (name 0.00, structure 1.00, styles 0.00, behavior 0.00, a11y 0.00, framework 0.84) |
| RawModalLike › <div> | `packages/component-uniqueness/tests/duplicates/raw/RawModalLike.tsx:12` | `Modal` | `packages/component-uniqueness/tests/NOT_duplicates/Modal.tsx` | confidence 0.71 (name 0.00, structure 0.89, styles 1.00, behavior 0.50, a11y 0.63, framework 0.00) |
| AlertBanner › <BannerLead> | `packages/component-uniqueness/tests/duplicates/structure/banner/AlertBanner.tsx:21` | `NoticeCallout` | `packages/component-uniqueness/tests/NOT_duplicates/structure/callout/NoticeCallout.tsx` | confidence 0.83 (name 0.00, structure 0.98, styles 1.00, behavior 0.00, a11y 0.00, framework 0.00) |
| FilterDrawer › <div> | `packages/component-uniqueness/tests/duplicates/structure/flow/FilterDrawer.tsx:23` | `CollapsibleFilters` | `packages/component-uniqueness/tests/NOT_duplicates/structure/flow/CollapsibleFilters.tsx` | confidence 0.73 (name 0.00, structure 0.90, styles 1.00, behavior 0.50, a11y 0.00, framework 0.00) |
| FilterDrawer › <div> | `packages/component-uniqueness/tests/duplicates/structure/flow/FilterDrawer.tsx:36` | `GenericBlock` | `packages/component-uniqueness/tests/NOT_duplicates/GenericBlock.tsx` | confidence 0.39 (name 0.00, structure 0.60, styles 0.00, behavior 0.50, a11y 0.00, framework 0.00) |
| PhotoTile › <figcaption> | `packages/component-uniqueness/tests/duplicates/structure/media/PhotoTile.tsx:18` | `MediaCaption` | `packages/component-uniqueness/tests/NOT_duplicates/structure/media/MediaCaption.tsx` | confidence 0.98 (name 0.00, structure 0.98, styles 0.00, behavior 0.00, a11y 0.00, framework 0.00) |
