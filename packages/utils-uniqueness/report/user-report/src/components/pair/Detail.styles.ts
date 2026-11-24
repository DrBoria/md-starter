import styled from "styled-components";
import { pairTheme } from "@md-code/report-shared/pair-theme";

// Style blocks for the detail panel in `Detail.tsx`. They read `pairTheme`
// (./theme), the single source of this sub-view's colours and fonts — not the
// `@md` contract; the overview migrates in a later phase.

// The detail surface: a bordered panel-alt strip that scrolls its own content.
export const Panel = styled.div`
	border-top: 1px solid ${pairTheme.chrome.border};
	background: ${pairTheme.chrome.panelAlt};
	font-family: ${pairTheme.font.mono};
	font-size: 11.5px;
	max-height: 30vh;
	overflow: auto;
`;

// The detail header: label, ranges and a trailing count on one baseline.
export const Head = styled.div`
	display: flex;
	gap: 10px;
	align-items: baseline;
	padding: 5px 10px;
	border-bottom: 1px solid ${pairTheme.chrome.border};
	background: ${pairTheme.chrome.panel};
	font-family: ${pairTheme.font.sans};
	font-size: 11.5px;
	color: ${pairTheme.chrome.dim};
`;

// One detail text line; dimmed when the two sides differ.
export const Line = styled.div`
	padding: 0 10px;
	white-space: pre-wrap;
	line-height: 1.5;
	color: ${(p) => (p.$dim ? pairTheme.chrome.faint : pairTheme.chrome.text)};
`;

// The terminal text, verbatim: same characters, same indentation.
export const Pre = styled.pre`
	margin: 0;
	padding: 6px 10px;
	font-family: ${pairTheme.font.mono};
	font-size: 11.5px;
	line-height: 1.5;
	white-space: pre-wrap;
	color: ${pairTheme.chrome.text};
`;
