import styled, { css } from "styled-components";

/** Vertical shell that fills the viewport below the header when expanded. */
const expandedShell = css`
  height: 100vh;
  padding-top: ${({ theme }) => theme.elements.header.height};
  box-sizing: border-box;
`;

/**
 * The vertical shell: a grid with the list column sized from the form height,
 * the section surface, an explicit outline (so no native outset leaks) and the
 * theme's radius. The texture is dual-attached to `background-image` and
 * `backdrop-filter` (README §4.1, §5.3) so noise themes paint their url() and
 * glass themes their blur() without a name check.
 */
const verticalShell = css<{ $expanded?: boolean }>`
  display: grid;
  grid-template-columns: calc(${({ theme }) => theme.elements.form.height} * 5) 1fr;
  ${({ $expanded }) => $expanded && expandedShell}
  min-height: 0;
  border: ${({ theme }) => theme.border.size} solid ${({ theme }) => theme.colors.sectionContent};
  border-radius: ${({ theme }) => theme.border.radius};
  background: ${({ theme }) => theme.colors.section};
  /*
   * effects.texture is one string per theme (README §4.1, §5.3): noise themes
   * supply a url() for background-image, glass themes supply blur() for
   * backdrop-filter. The shell cannot know which theme is active, so it hands
   * the value to BOTH properties; each property keeps only the value it
   * understands and ignores the other (blur() in background-image computes to
   * none, and url() left in backdrop-filter is visually inert — verified in
   * Chromium). Both themes therefore texture the shell without a name check.
   */
  background-image: ${({ theme }) => theme.effects.texture};
  backdrop-filter: ${({ theme }) => theme.effects.texture};
  overflow: hidden;
`;

/**
 * The vertical list: a right-hand rule in the content colour (a border is the
 * zone's outline, README §4.1), the overlay surface and its own scroll.
 */
const verticalList = css`
  border-right: ${({ theme }) => theme.border.size} solid ${({ theme }) => theme.colors.sectionContent};
  background: ${({ theme }) => theme.colors.overlay};
  overflow-y: auto;
  height: 100%;
  min-width: calc(${({ theme }) => theme.elements.form.height} * 5);
`;

/** The horizontal list: the panel rule plus the overlay layer it sits on. */
const horizontalList = css`
  border-bottom: ${({ theme }) => theme.border.size} solid ${({ theme }) => theme.colors.sectionContent};
  background: ${({ theme }) => theme.colors.overlay};
`;

/** Horizontal tabs keep the form's minimum width. */
const horizontalMinWidth = css`
  min-width: ${({ theme }) => theme.elements.form.minWidth};
`;

/** A selected horizontal tab marks the panel-facing edge with the accent. */
const selectedHorizontal = css`
  border-bottom: ${({ theme }) => theme.border.size} solid ${({ theme }) => theme.colors.highlighted};
`;

/**
 * The hover/selected wash: the overlay layer. The legacy `overlayActive` token
 * is not read by migrated components (README §5.1); the overlay is the contract
 * layer above the page and is exactly what the glass design used for the tab
 * hover, while viking's slightly lighter active layer becomes this one (a
 * documented deviation).
 */
const activeWash = css`
  background-color: ${({ theme }) => theme.colors.overlay};
`;

/**
 * A selected vertical tab sits on the overlay layer and marks its left edge
 * with the accent.
 */
const selectedVertical = css`
  ${activeWash}
  border-left: ${({ theme }) => theme.border.size} solid ${({ theme }) => theme.colors.highlighted};
`;

/** Vertical panel fills the grid row. */
const verticalPanel = css`
  height: 100%;
  display: flex;
  flex-direction: column;
`;

/**
 * The selected tab: a bold label plus an accent rule on the panel-facing edge.
 * An accent GLYPH at rest is illegal (proper-naming, README §3.1), so the label
 * keeps the section content colour and the accent marks it by its rule only —
 * the baseline's 2px base underline and viking's 1px override both collapse into
 * the theme's complete border size.
 */
const selectedTab = css<{ $orientation: "horizontal" | "vertical" }>`
  font-weight: bold;
  ${({ $orientation }) => $orientation === "horizontal" && selectedHorizontal}
  ${({ $orientation }) => $orientation === "vertical" && selectedVertical}
`;

/**
 * The tab shell. Horizontal mode is a plain column; vertical mode is the grid
 * shell above. Structure only beyond what the shell constants carry.
 */
export const TabsContainer = styled.div<{
  $orientation: "horizontal" | "vertical";
  $expanded?: boolean;
}>`
  width: 100%;
  display: flex;
  flex-direction: ${({ $orientation }) => ($orientation === "vertical" ? "row" : "column")};
  ${({ $orientation }) => $orientation === "vertical" && verticalShell}
`;

/**
 * The list of tab buttons: a row or column that carries the separator rule and,
 * in vertical mode, the overlay surface and its own scroll.
 */
export const TabList = styled.div<{ $orientation: "horizontal" | "vertical" }>`
  display: flex;
  flex-direction: ${({ $orientation }) => ($orientation === "vertical" ? "column" : "row")};
  ${({ $orientation }) => $orientation === "vertical" && verticalList}
  ${({ $orientation }) => $orientation === "horizontal" && horizontalList}
`;

/**
 * A tab button. Resting glyphs read the section content colour (proper-naming,
 * README §3.1); the accent appears in the hover state and, for the selected
 * tab, only as a border. Typographic role, radius and motion rhythm are theme
 * data, so viking keeps its carved uppercase and glass its calm sentence case.
 */
export const TabButton = styled.button<{ $active: boolean; $orientation: "horizontal" | "vertical" }>`
  cursor: pointer;
  padding: ${({ theme }) => theme.offsets.elementContent};
  background-color: transparent;
  color: ${({ theme }) => theme.colors.sectionContent};
  border: none;
  font-family: ${({ theme }) => theme.font.family.text};

  /* Label weight is component semantics: normal at rest, only the selected tab
   * is bold (the theme's text weight would embolden every viking tab and lose
   * the selected-only emphasis of the baseline, documented deviation). */
  font-weight: normal;
  text-transform: ${({ theme }) => theme.font.transform.text};
  border-radius: ${({ theme }) => theme.border.radius};
  text-align: left;
  display: flex;
  align-items: center;
  justify-content: ${({ $orientation }) => ($orientation === "vertical" ? "flex-start" : "center")};
  transition:
    color ${({ theme }) => theme.animation.speed.normal} ${({ theme }) => theme.animation.easing.standard},
    background-color ${({ theme }) => theme.animation.speed.normal} ${({ theme }) => theme.animation.easing.standard};
  ${({ $orientation }) => $orientation === "horizontal" && horizontalMinWidth}

  &:hover {
    ${activeWash}
    color: ${({ theme }) => theme.colors.highlighted};
    text-shadow: ${({ theme }) => theme.shadows.content};
  }

  ${({ $active }) => $active && selectedTab}
`;

/**
 * The panel below/beside the list: padding and scroll only, no paint of its own.
 */
export const TabPanel = styled.div<{ $orientation: "horizontal" | "vertical" }>`
  padding: ${({ theme }) => theme.offsets.elementContent};
  flex: 1;
  overflow: auto;
  ${({ $orientation }) => $orientation === "vertical" && verticalPanel}
`;
