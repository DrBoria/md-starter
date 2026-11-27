import styled from "styled-components";
import { pairTheme } from "@md-code/report-shared/pair-theme";

// Style blocks for the pair view in `PairView.tsx`. They read `pairTheme`
// (./theme), the single source of every colour and font this sub-view uses —
// not the `@md` contract; the overview migrates in a later phase.

// The rounded frame that holds the tabs, legend, header and diff board.
export const Frame = styled.div`
	border: 1px solid ${pairTheme.chrome.border};
	border-radius: ${pairTheme.radius.md};
	overflow: hidden;
	background: ${pairTheme.chrome.panelAlt};
`;

// The column-header grid; the track template is the caller's `$template` so it
// lines up with the diff board's columns (2 columns, or 5 on the snapshot tab).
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
