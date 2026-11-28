A grid of rows on a section surface: an optional header row, body rows built
from the table's own cells, and an optional footer with pagination and a
rows-per-page select. The table **arranges** — it owns no content of its own and
paints nothing but the surface it is (section background, a content-colour rule
between rows, a content-colour rule under the header). Header and body share one
surface: separation is drawn with borders in the section's own content colour,
never with a raised second panel.

## Props

| prop          | type                                                              | default | meaning                                                                   |
| ------------- | ----------------------------------------------------------------- | ------- | ------------------------------------------------------------------------- |
| `colsTemplate`| `string`                                                          | —       | `grid-template-columns` of the row; the caller's column count lives here.  |
| `headerCols`  | `{ text, align?, sort?, isSortable? }[]`                          | —       | Header cells. `sort` makes a cell clickable, `isSortable` appends the mark.|
| `children`    | `ReactNode`                                                       | —       | The body: one cell per column per row (see Cells).                         |
| `pagination`  | `{ current, totalPages, changePage }`                             | —       | Draws the pagination control in the footer.                                |
| `rowsPerPage` | `{ options, current, changeElementsPerPage }`                     | —       | Draws the rows-per-page select in the footer.                              |
| `scroll`      | `boolean`                                                         | `false` | Puts the grid in its own horizontal scroll box, so a wide table never breaks its panel. |
| `stickyHeader`| `boolean`                                                         | `false` | Rides the header with the **page** scroll.                                  |
| `size`        | `"regular" \| "small"`                                            | `"regular"` | The row rhythm: `small` sets the cells' type in the zone's regular step, which is what a long list reads best in. |

`stickyHeader` rides with the page scroll: the grid clips its corners without
being a scroll container, so the header sticks while the page scrolls. Inside
`scroll` (a horizontal scroll box) it has no vertical scroll to ride, so do not
combine them for a sticky effect.

## Density

The header labels are the same in both sizes: the zone's small step, uppercased
and tracked, because a header is a label and not content. The body is where the
sizes differ — `regular` leaves the cells the page's own type, `small` sets
their text in the zone's `font.sizes.regular` step for a list meant to be read
row after row. The table declares the size once (`data-size` on the grid); the
cells, being components of their own, read that attribute, so a cell placed in
no table at all is unaffected.

## Cells

A row is a list of cells; each cell is one grid column.

| cell            | props                                                     | shows                                  |
| --------------- | --------------------------------------------------------- | -------------------------------------- |
| `TextCell`      | `text, align?, weight?: "bold" \| "regular"`               | A line of text, optionally bold.       |
| `ContentCell`   | `children, align?, $spanAll?`                              | Whatever the caller puts in the cell.  |
| `StatusCell`    | `StatusLabel` props + `status, align?`                     | A `StatusLabel` (badge).               |
| `NavigationCell`| `text, link, align?`                                       | A link, underlined, in content ink.    |
| `BrandCell`     | `text, src, alt?, align?`                                  | An avatar beside a name.               |

`ContentCell` is the escape hatch: an atom, a formatted line, a placeholder that
spans the row (`$spanAll`). It exists so a caller never has to reach into the
table's styled files to add a column.

## Example

```jsx
import { Fragment } from "react";
import TableContainer, { ContentCell, NavigationCell, StatusCell, TextCell } from "@md-code/components/table";

const headerCols = [
  { text: "Order", sort: () => {} },
  { text: "Customer" },
  { text: "Status" },
  { text: "Total", align: "right" },
];

const orders = [
  { id: "O1", customer: "Jill Jeffries", status: "ACTIVE", total: "15.75" },
  { id: "O2", customer: "Jake Smith", status: "ERROR", total: "10.00" },
];

<TableContainer
  colsTemplate="1fr 1fr 1fr 1fr"
  headerCols={headerCols}
  scroll
  pagination={{ current: 1, totalPages: 3, changePage: console.log }}
>
  {orders.map((order) => (
    <Fragment key={order.id}>
      <NavigationCell text={order.id} link={`/${order.id}`} />
      <TextCell text={order.customer} />
      <StatusCell status={order.status} />
      <TextCell text={order.total} align="right" />
    </Fragment>
  ))}
</TableContainer>;
```

A sticky header is the same table without the horizontal box (it rides the page
scroll):

```jsx
<TableContainer colsTemplate="1fr 1fr 1fr 1fr" headerCols={headerCols} stickyHeader>
  {orders.map((order) => (
    <Fragment key={order.id}>
      <NavigationCell text={order.id} link={`/${order.id}`} />
      <TextCell text={order.customer} />
      <StatusCell status={order.status} />
      <TextCell text={order.total} align="right" />
    </Fragment>
  ))}
</TableContainer>;
```

An empty result is one `ContentCell` spanning the row:

```jsx
<TableContainer colsTemplate="1fr 1fr 1fr 1fr" headerCols={headerCols}>
  <ContentCell $spanAll>No findings match the filters.</ContentCell>
</TableContainer>;
```

## Tokens read

- `theme.colors.section`, `theme.colors.sectionContent`, `theme.colors.overlay`
  — the surface, its ink and the row-hover wash.
- `theme.effects.texture` — handed to both `background-image` and
  `backdrop-filter`, so noise and glass themes each take the value they
  understand (see `styles.ts`).
- `theme.border.size`, `theme.border.radius`, `theme.shadows.section`.
- `theme.offsets.elementContent` — cell padding and footer gap.
- `theme.font.family.title`, `theme.font.weight.text`, `theme.font.sizes.small`,
  `theme.font.spacing` — header typography (uppercase, tracked, text weight).
- `theme.font.sizes.regular` — the cells' type in a `size="small"` table (see
  `TableCels/styles.ts`).
- `theme.zIndex.overlay` — the sticky header's layer: it covers the page content
  while it is pinned, and stays under `theme.zIndex.alert`.
- `theme.animation.speed.normal`, `theme.animation.easing.standard` — the row
  hover wash.
