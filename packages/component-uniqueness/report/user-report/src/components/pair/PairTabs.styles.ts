import styled from "styled-components";
import { pairTheme } from "@md-code/report-shared/pair-theme";

// Style blocks for the pair tab bar in `PairTabs.tsx`. They read `pairTheme`
// (./theme), the single source of this sub-view's colours and fonts — not the
// `@md` contract; the overview migrates in a later phase. Fixed sizes left are
// the chrome's own — a pill radius, an 8px dot.

// The tab/control bar: signal tabs, the show-all toggle and the gutter chips.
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

// The little colour dot beside a tab label.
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
