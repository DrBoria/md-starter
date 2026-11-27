import styled from "styled-components";

// Style blocks for the report pager in `Pagination.tsx`. Same theme contract as
// `ui.styles.ts`: surfaces via `colors.*`, chrome inks via `colors.status`,
// radius via `border.radius`, rhythm via `offsets.*` — no local palette.

// The pager row under a long list: prev, the page position, next — centred on
// one baseline, with the page's standard element gap.
export const PagerRow = styled.nav`
	display: flex;
	align-items: center;
	justify-content: center;
	gap: ${(p) => p.theme.offsets.elementContent};
	margin-top: ${(p) => p.theme.offsets.betweenElements};
`;

// One end control («← prev / next →»). A pill on the overlay surface, matching
// the report's other buttons; disabled ends dim and stop answering the pointer.
export const PageStep = styled.button`
	font-size: 12px;
	padding: 3px 10px;
	border-radius: 999px;
	cursor: pointer;
	color: ${(p) => p.theme.colors.status?.dim?.content ?? p.theme.colors.sectionContent};
	background: ${(p) => p.theme.colors.overlay};
	border: ${(p) => p.theme.border.size} solid
		${(p) => p.theme.colors.status?.edge?.background ?? p.theme.colors.highlighted};

	&:disabled {
		opacity: 0.4;
		cursor: default;
	}

	&:hover:not(:disabled) {
		color: ${(p) => p.theme.colors.sectionContent};
	}
`;

// The separator between the ends and the readout (`·`), in the same faint
// chrome ink and never read out by a screen reader.
export const PageDot = styled.span`
	font-size: 12px;
	color: ${(p) => p.theme.colors.status?.faint?.content ?? p.theme.colors.sectionContent};
`;

// The position readout between the ends: `page X / Y`, in the faint chrome ink
// so the controls, not the caption, draw the eye.
export const PagePosition = styled.span`
	font-size: 12px;
	color: ${(p) => p.theme.colors.status?.faint?.content ?? p.theme.colors.sectionContent};
`;
