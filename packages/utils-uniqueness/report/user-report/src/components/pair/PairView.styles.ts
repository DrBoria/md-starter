import styled from "styled-components";
import { pairTheme } from "@md-code/report-shared/pair-theme";

// Style blocks for the pair view in `PairView.tsx`. They read `pairTheme`
// (./theme), the single source of every colour and font this sub-view uses —
// not the `@md` contract; the overview migrates in a later phase. Fixed sizes
// left are the view's own chrome — a pill radius, an 8px status dot.

// The rounded frame that holds the tab bar, legend and diff board.
export const Frame = styled.div`
	border: 1px solid ${pairTheme.chrome.border};
	border-radius: ${pairTheme.radius.md};
	overflow: hidden;
	background: ${pairTheme.chrome.panelAlt};
`;

// The tab/control bar along the top of the frame.
export const Bar = styled.div`
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 6px;
	padding: 6px 10px;
	border-bottom: 1px solid ${pairTheme.chrome.border};
	background: ${pairTheme.chrome.panel};
	font-family: ${pairTheme.font.sans};
	font-size: 11.5px;
`;

// One signal tab; `$c` is the signal colour, used when the tab is on.
export const Tab = styled.button`
	display: inline-flex;
	align-items: center;
	gap: 6px;
	padding: 3px 9px;
	border-radius: 999px;
	border: 1px solid ${(p) => (p.$on ? p.$c : pairTheme.chrome.border)};
	background: ${(p) => (p.$on ? `${p.$c}22` : "transparent")};
	color: ${(p) => (p.$on ? pairTheme.chrome.text : pairTheme.chrome.dim)};
	font: inherit;
	cursor: pointer;
`;

// The little colour dot beside a tab or legend entry.
export const Dot = styled.span`
	width: 8px;
	height: 8px;
	border-radius: 50%;
	background: ${(p) => p.$c};
`;

// A gutter-width toggle chip beside the tabs.
export const Chip = styled.button`
	padding: 0 7px;
	border-radius: 999px;
	border: 1px solid ${(p) => (p.$on ? pairTheme.chrome.borderStrong : pairTheme.chrome.border)};
	background: ${(p) => (p.$on ? pairTheme.chrome.panelAlt : "transparent")};
	color: ${(p) => (p.$on ? pairTheme.chrome.text : pairTheme.chrome.faint)};
	font: inherit;
	font-size: 10.5px;
	cursor: pointer;
`;

// The colour legend line under the tab bar.
export const Legend = styled.div`
	display: flex;
	flex-wrap: wrap;
	gap: 16px;
	align-items: center;
	padding: 5px 10px;
	border-bottom: 1px solid ${pairTheme.chrome.border};
	background: ${pairTheme.chrome.panel};
	font-family: ${pairTheme.font.sans};
	font-size: 11.5px;
	color: ${pairTheme.chrome.dim};
`;

// The column-header grid; its track template is the caller's `$template` so it
// matches the diff board's columns exactly.
export const Head = styled.div`
	display: grid;
	grid-template-columns: ${(p) => p.$template};
	background: ${pairTheme.chrome.panelAlt};
	border-bottom: 1px solid ${pairTheme.chrome.border};
	font-family: ${pairTheme.font.sans};
	font-size: 11px;
	color: ${pairTheme.chrome.dim};
	& > div {
		padding: 4px 6px;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
`;
