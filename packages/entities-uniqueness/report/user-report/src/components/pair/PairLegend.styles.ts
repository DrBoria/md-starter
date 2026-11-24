import styled from "styled-components";
import { pairTheme } from "@md-code/report-shared/pair-theme";

// Style blocks for the pair legend in `PairLegend.tsx`. They read `pairTheme`
// (./theme), the single source of this sub-view's colours and fonts — not the
// `@md` contract; the overview migrates in a later phase.

// The colour legend strip under the tabs.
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

// A legend colour dot; `$c` is the colour being explained.
export const Dot = styled.span`
	display: inline-block;
	width: 8px;
	height: 8px;
	border-radius: 50%;
	background: ${(p) => p.$c};
	margin-right: 5px;
`;
