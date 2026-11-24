import styled from "styled-components";
import Link from "next/link";
import { LucideIcon } from "@md-code/components/icons";

/**
 * The breadcrumb row. Glyphs read the section content colour (proper-naming,
 * README §3.1 — the baseline read the legacy `labelBackground` surface token as
 * text). Typographic role and rhythm are theme data, so viking's uppercase and
 * the glass corner radius need no per-theme code. The row sits on the section
 * surface: on viking that equals the page, on glass it is the glass surface.
 */
export const BreadcrumbContainer = styled.div`
  display: flex;
  align-items: center;
  font-size: ${({ theme }) => theme.font.sizes.regular};
  font-family: ${({ theme }) => theme.font.family.text};
  text-transform: ${({ theme }) => theme.font.transform.text};
  color: ${({ theme }) => theme.colors.sectionContent};
  gap: ${({ theme }) => theme.offsets.betweenElements};
  background: ${({ theme }) => theme.colors.section};
  border-radius: ${({ theme }) => theme.border.radius};
`;

/**
 * A breadcrumb link: the section content colour at rest, the accent only in the
 * hover state (proper-naming exempts `*:*` selectors, README §4.3).
 */
export const BreadcrumbLink = styled(Link)`
  color: ${({ theme }) => theme.colors.sectionContent};
  text-decoration: none;

  &:hover {
    color: ${({ theme }) => theme.colors.highlighted};
  }
`;

/**
 * The current (unlinked) crumb: the overlay layer with the theme radius, the
 * section content colour and the theme's title weight plus content text-shadow.
 * The baseline painted the accent here at rest, which proper-naming forbids; the
 * accent survives only as the theme's content shadow (documented deviation).
 */
export const ActiveBreadcrumb = styled.div`
  color: ${({ theme }) => theme.colors.sectionContent};
  font-weight: ${({ theme }) => theme.font.weight.title};
  text-shadow: ${({ theme }) => theme.shadows.content};
  padding: ${({ theme }) => theme.offsets.elementContent};
  background-color: ${({ theme }) => theme.colors.overlay};
  border-radius: ${({ theme }) => theme.border.radius};
`;

/**
 * The separator chevron. It is a glyph, so it reads the section content colour
 * and is muted through opacity — a `color-mix` of a Content token would no
 * longer end in `…Content` and would fail proper-naming.
 */
export const ChevronIcon = styled(LucideIcon)`
  width: ${({ theme }) => theme.elements.icons.width};
  height: ${({ theme }) => theme.elements.icons.height};
  color: ${({ theme }) => theme.colors.sectionContent};
  opacity: 0.5;
`;

/** The home glyph at the start of the trail; a glyph reads the content colour. */
export const HomeIcon = styled(LucideIcon)`
  width: ${({ theme }) => theme.elements.icons.width};
  height: ${({ theme }) => theme.elements.icons.height};
  color: ${({ theme }) => theme.colors.sectionContent};
`;
