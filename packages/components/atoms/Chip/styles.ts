import styled from "styled-components";

/**
 * The chip's surface: a compact pill whose three colours all come from one
 * `colors.status` pair — the tint as its background, the ink as its label, the
 * paint ring as a hairline (README §3.4: a status is one pair, never a colour
 * passed in). Without a status the chip falls back to the zone's `edge` chrome
 * pair, i.e. a neutral tag. `$active` swaps the pair for the zone's highlight,
 * so a chosen pill shows a state and not a colour of its own. Geometry is a
 * formula over the zone's rhythm, so the pill scales with the theme instead of
 * hard-coding a size.
 */
export const ChipBox = styled.span<{ $status?: string; $nowrap?: boolean; $active?: boolean; $interactive?: boolean }>`
	display: inline-flex;
	align-items: center;
	gap: calc(${({ theme }) => theme.offsets.elementContent} * 0.625);
	padding: calc(${({ theme }) => theme.offsets.elementContent} / 4) ${({ theme }) => theme.offsets.elementContent};
	border: ${({ theme }) => theme.border.size} solid
		${({ $status, theme }) =>
			($status ? theme.colors.status?.[$status] : undefined)?.paint ??
			theme.colors.status?.edge?.background ??
			theme.colors.highlighted};
	border-radius: ${({ theme }) => theme.border.radius};
	font-size: ${({ theme }) => theme.font.sizes.small};
	font-weight: ${({ theme }) => theme.font.weight.title};
	letter-spacing: ${({ theme }) => theme.font.spacing};
	white-space: ${({ $nowrap }) => ($nowrap ? "nowrap" : "normal")};
	cursor: ${({ $interactive }) => ($interactive ? "pointer" : "inherit")};
	background: ${({ $active, $status, theme }) =>
		$active
			? theme.colors.highlighted
			: (($status ? theme.colors.status?.[$status] : undefined)?.background ?? theme.colors.status?.edge?.paint ?? theme.colors.section)};
	color: ${({ $active, $status, theme }) =>
		$active
			? theme.colors.highlightedContent
			: (($status ? theme.colors.status?.[$status] : undefined)?.content ??
				theme.colors.status?.dim?.content ??
				theme.colors.sectionContent)};
`;
