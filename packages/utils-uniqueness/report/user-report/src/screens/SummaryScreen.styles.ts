import styled from "styled-components";

// Style blocks for the summary screen in `SummaryScreen.tsx`. They read the
// report's local `theme`, not the `@md` contract (the overview is a standalone
// page; it migrates in a later phase). Fixed sizes left are the layout's own
// structure — a 320px tile floor — not theme rhythm.

// The tile grid: as many equal panels as fit, one column on narrow screens.
export const Grid = styled.div`
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
	gap: ${(p) => p.theme.space(3)};
	margin-top: ${(p) => p.theme.space(3)};
`;

// One summary line (badge, text, count); the dashed rule separates entries and
// the last line drops it.
export const Line = styled.div`
	display: flex;
	align-items: baseline;
	gap: ${(p) => p.theme.space(2)};
	padding: 4px 0;
	border-bottom: 1px dashed ${(p) => p.theme.color.border};
	font-size: 13px;
	min-width: 0;
	&:last-child { border-bottom: none; }
`;

// The flexible middle of a line: takes the spare width and wraps long text.
export const Grow = styled.span`
	flex: 1 1 auto;
	min-width: 0;
	overflow-wrap: anywhere;
`;
