import styled from "styled-components";

// The pager's style blocks: a centred row with the zone's element gap, pill
// ends on the overlay layer, and faint readout ink (README §4: the theme owns
// every colour and every size here).

/** The pager row under a long list: prev, the position, next — on one baseline. */
export const PagerRow = styled.nav`
	display: flex;
	align-items: center;
	justify-content: center;
	gap: ${({ theme }) => theme.offsets.elementContent};
	margin-top: ${({ theme }) => theme.offsets.betweenElements};
`;

/**
 * One end control. A pill on the overlay surface, matching the zone's other
 * buttons; a disabled end dims and stops answering the pointer.
 */
export const PageStep = styled.button`
	font-size: ${({ theme }) => theme.font.sizes.small};
	padding: calc(${({ theme }) => theme.border.size} * 3) calc(${({ theme }) => theme.offsets.elementContent} + ${({ theme }) => theme.border.size} * 2);
	border-radius: 999px;
	cursor: pointer;
	color: ${({ theme }) => theme.colors.status?.dim?.content ?? theme.colors.sectionContent};
	background: ${({ theme }) => theme.colors.overlay};
	border: ${({ theme }) => theme.border.size} solid
		${({ theme }) => theme.colors.status?.edge?.background ?? theme.colors.highlighted};

	&:disabled {
		${({ theme }) => theme.effects.interaction.disabled};
	}

	&:hover:not(:disabled) {
		color: ${({ theme }) => theme.colors.sectionContent};
	}
`;

/** The separator between the ends and the readout, hidden from screen readers. */
export const PageDot = styled.span`
	font-size: ${({ theme }) => theme.font.sizes.small};
	color: ${({ theme }) => theme.colors.status?.faint?.content ?? theme.colors.sectionContent};
`;

/** The position readout between the ends, in the faint chrome ink. */
export const PagePosition = styled.span`
	font-size: ${({ theme }) => theme.font.sizes.small};
	color: ${({ theme }) => theme.colors.status?.faint?.content ?? theme.colors.sectionContent};
`;
