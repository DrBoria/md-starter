import styled from "styled-components";

/**
 * The status badge surface plus its content. Both colours are resolved from the
 * nearest theme's `colors.status` map for `$status`, falling back to the plain
 * section pair when the theme has no such key (README §3.4).
 */
export const StateContainer = styled.div<{ $status?: string }>`
	display: inline-flex;
	align-items: center;
	gap: ${({ theme }) => theme.offsets.elementContent};
	position: relative;
	padding: ${({ theme }) => theme.offsets.elementContent};

	/* The badge is a section surface separated from its neighbours by a border
     in the section content colour (В3); the radius is the theme's. */
	border: ${({ theme }) => theme.border.size} solid ${({ theme }) => theme.colors.sectionContent};
	border-radius: ${({ theme }) => theme.border.radius};
	background-color: ${({ $status, theme }) =>
		($status ? theme.colors.status?.[$status] : undefined)?.background ?? theme.colors.section};
	color: ${({ $status, theme }) =>
		($status ? theme.colors.status?.[$status] : undefined)?.content ?? theme.colors.sectionContent};
`;

/**
 * The status dot is filled with the badge's content colour via `currentColor`:
 * the dot is a glyph read on the surface, so it reuses the label's colour.
 */
export const StatusDot = styled.div`
	width: ${({ theme }) => theme.elements.icons.width};
	height: ${({ theme }) => theme.elements.icons.height};

	/* The dot's silhouette is the theme's surface radius: viking (0) is square,
     glass (12px, clamped to half the 20px dot) is round. */
	border-radius: ${({ theme }) => theme.border.radius};
	background-color: currentcolor;

	/* The baseline viking dot carried a weak accent glow; glow is a shadow in
     the accent colour, derived — the same pattern the Button uses (README §5.3).
     The blur radius is derived from the dot size (half of it), not stored. */
	box-shadow: 0 0 calc(${({ theme }) => theme.elements.icons.width} / 2)
		color-mix(in srgb, ${({ theme }) => theme.colors.highlighted} 20%, transparent);
	position: relative;
	flex-shrink: 0;
`;
