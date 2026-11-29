import styled from "styled-components";
import type { TWithBasicElementOffsets } from "@md-code/styles";
import { withOffsetBottom, withOffsetsRight, basicFont } from "@md-code/styles";

export { basicFont };

/**
 * The page title: the largest title role. It reads the title family, weight
 * and casing from the theme (viking carved uppercase, glass regular
 * sentence-case) and paints the section content colour; the accent survives
 * only as the theme's content shadow (README §4.2, §5.2), never as an accent
 * glyph at rest (proper-naming, README §3.1).
 */
export const StyledPageTitle = styled.h1<TWithBasicElementOffsets>`
	margin-right: ${withOffsetsRight};
	margin-bottom: ${withOffsetBottom};
	color: ${({ theme }) => theme.colors.sectionContent};
	font: ${basicFont};
	font-weight: ${({ theme }) => theme.font.weight.title};
	font-size: ${({ theme }) => theme.font.sizes.large};
	font-family: ${({ theme }) => theme.font.family.title};
	text-transform: ${({ theme }) => theme.font.transform.title};
	text-shadow: ${({ theme }) => theme.shadows.content};
	line-height: 1.2;
`;

/**
 * The subtitle: the second heading level. Same title role as the page title,
 * one step less assertive — no explicit weight, so the role's base font (from
 * `basicFont`) stays in charge.
 */
export const StyledSubTitle = styled.h2<TWithBasicElementOffsets>`
	margin-right: ${withOffsetsRight};
	margin-bottom: ${withOffsetBottom};
	color: ${({ theme }) => theme.colors.sectionContent};
	font: ${basicFont};
	font-size: ${({ theme }) => theme.font.sizes.large};
	font-family: ${({ theme }) => theme.font.family.title};
	text-transform: ${({ theme }) => theme.font.transform.title};
	text-shadow: ${({ theme }) => theme.shadows.content};
	line-height: 1.3;
`;

/**
 * The section heading: the title role at body size, with the theme title
 * weight, casing and content shadow.
 */
export const StyledSectionTitle = styled.h3<TWithBasicElementOffsets>`
	margin-right: ${withOffsetsRight};
	margin-bottom: ${withOffsetBottom};
	color: ${({ theme }) => theme.colors.sectionContent};
	font: ${basicFont};
	font-weight: ${({ theme }) => theme.font.weight.title};
	font-size: ${({ theme }) => theme.font.sizes.regular};
	font-family: ${({ theme }) => theme.font.family.title};
	text-transform: ${({ theme }) => theme.font.transform.title};
	text-shadow: ${({ theme }) => theme.shadows.content};
	line-height: 1.4;
`;

/**
 * The plain body text: the text role — its family, weight and casing are theme
 * data, so viking's carved uppercase applies without a gate. `$tone="dim"` reads
 * the zone's dim chrome ink instead of the section content colour, for the
 * paragraph that explains a panel rather than stating its fact.
 */
export const StyledPlainText = styled.p<TWithBasicElementOffsets & { $tone?: "default" | "dim" }>`
	margin-right: ${withOffsetsRight};
	margin-bottom: ${withOffsetBottom};
	color: ${({ $tone, theme }) =>
		$tone === "dim" ? (theme.colors.status?.dim?.content ?? theme.colors.sectionContent) : theme.colors.sectionContent};
	font: ${basicFont};
	font-size: ${({ theme }) => theme.font.sizes.regular};
	font-family: ${({ theme }) => theme.font.family.text};
	font-weight: ${({ theme }) => theme.font.weight.text};
	text-transform: ${({ theme }) => theme.font.transform.text};
	line-height: 1.5;
`;

/**
 * Emphasised inline text. The baseline painted the accent here at rest, which
 * proper-naming forbids for a glyph; the emphasis is now carried by the
 * theme's content shadow and title weight over the section content colour (a
 * documented deviation, same call as the breadcrumb's active crumb).
 */
export const StyledHighlighted = styled.span<TWithBasicElementOffsets>`
	color: ${({ theme }) => theme.colors.sectionContent};
	font-weight: ${({ theme }) => theme.font.weight.title};
	text-shadow: ${({ theme }) => theme.shadows.content};
`;

/**
 * The label chip: a zone surface sitting on the overlay layer with the section
 * content colour on it, the theme radius, a muted 25% content outline (the
 * Phase 4a muted rule — the legacy `labelBackground` pair is gone, README
 * §5.1) and the theme texture dual-attached to `background-image` and
 * `backdrop-filter` (README §5.3).
 */
export const StyledLabel = styled.label<TWithBasicElementOffsets>`
	display: inline-block;
	padding: ${({ theme }) => theme.offsets.elementContent};
	color: ${({ theme }) => theme.colors.sectionContent};
	background-color: ${({ theme }) => theme.colors.overlay};

	/*
   * effects.texture is one string per theme (README §4.1, §5.3): noise themes
   * supply a url() for background-image, glass themes supply blur() for
   * backdrop-filter. The chip cannot know which theme is active, so it hands
   * the value to BOTH properties; each property keeps only the value it
   * understands and ignores the other (blur() in background-image computes to
   * none, and url() left in backdrop-filter is visually inert — verified in
   * Chromium). Both themes therefore texture the chip without a name check.
   */
	background-image: ${({ theme }) => theme.effects.texture};
	backdrop-filter: ${({ theme }) => theme.effects.texture};
	border: ${({ theme }) => theme.border.size} solid
		color-mix(in srgb, ${({ theme }) => theme.colors.sectionContent} 25%, transparent);
	border-radius: ${({ theme }) => theme.border.radius};
`;

/**
 * The small description text: the text role's weight and the small type step.
 */
export const StyledDescriptionText = styled.h3`
	font-weight: ${({ theme }) => theme.font.weight.text};
	font-size: ${({ theme }) => theme.font.sizes.small};
	line-height: 1.25;
`;

/**
 * The header text: a title-role heading at the large type step, with the
 * theme's title casing and content shadow.
 */
export const StyledHeaderText = styled.h3`
	font-weight: ${({ theme }) => theme.font.weight.title};
	font-size: ${({ theme }) => theme.font.sizes.large};
	font-family: ${({ theme }) => theme.font.family.title};
	text-transform: ${({ theme }) => theme.font.transform.title};
	text-shadow: ${({ theme }) => theme.shadows.content};
	color: ${({ theme }) => theme.colors.sectionContent};
`;
