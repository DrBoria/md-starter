import styled from "styled-components";
import type { DefaultTheme } from "styled-components";

// Style blocks for the summary screen in `SummaryScreen.tsx`. Every value reads
// the nearest `@md` contract zone theme the report root installs. Fixed px left
// are the layout's own structure, not theme rhythm.

type Themed = { theme: DefaultTheme };
const edge = (p: Themed): string => p.theme.colors.status?.edge?.background ?? p.theme.colors.highlighted;

// The tile grid: as many equal panels as fit, one column on narrow screens.
export const Grid = styled.div`
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
	gap: ${(p) => p.theme.offsets.betweenElements};
	margin-top: ${(p) => p.theme.offsets.betweenElements};
`;

// One summary line (badge, text, count); the dashed rule separates entries and
// the last line drops it.
export const Line = styled.div`
	display: flex;
	align-items: baseline;
	gap: ${(p) => p.theme.offsets.elementContent};
	padding: 4px 0;
	border-bottom: ${(p) => p.theme.border.size} dashed ${edge};
	font-size: 13px;
	min-width: 0;
	&:last-child {
		border-bottom: none;
	}
`;

// The flexible middle of a line: takes the spare width and wraps long text.
export const Grow = styled.span`
	flex: 1 1 auto;
	min-width: 0;
	overflow-wrap: anywhere;
`;
