import { Panel } from "@md-code/sections/default/report/Panel/index.js";
import React from "react";
import styled from "styled-components";
import type { DefaultTheme } from "styled-components";

import type { ReportPair } from "@md-code/sections/default/report/model/types.js";

type Themed = { theme: DefaultTheme };
const edge = (p: Themed): string => p.theme.colors.status?.edge?.background ?? p.theme.colors.highlighted;
const dim = (p: Themed): string => p.theme.colors.status?.dim?.content ?? p.theme.colors.sectionContent;

/** The console block's own head: the caption and its note on one small line. */
const OutputHead = styled.div`
	display: flex;
	align-items: baseline;
	flex-wrap: wrap;
	gap: ${(p) => p.theme.offsets.elementContent};
	border-bottom: ${(p) => p.theme.border.size} solid ${edge};
	font-size: calc(${(p) => p.theme.font.sizes.small} - ${(p) => p.theme.border.size} / 2);
	color: ${dim};
`;

/** The console block's caption: the page's ink, bold, on the head's small line. */
const OutputName = styled.strong`
	color: ${(p) => p.theme.colors.sectionContent};
`;

/** The command output itself: monospaced, wrapped and scrollable. */
const Output = styled.pre`
	margin: 0;
	max-height: calc(${(p) => p.theme.offsets.section} * 12);
	overflow: auto;
	padding: ${(p) => `calc(${p.theme.offsets.elementContent} - ${p.theme.border.size} * 2) calc(${p.theme.offsets.elementContent} + ${p.theme.border.size} * 2)`};
	background: ${(p) => p.theme.colors.overlay ?? p.theme.colors.section};
	font-family: ${(p) => p.theme.font.family.text};
	font-size: calc(${(p) => p.theme.font.sizes.small} - ${(p) => p.theme.border.size} / 2);
	white-space: pre-wrap;
	color: ${(p) => p.theme.colors.sectionContent};
`;

// ── DETAIL ──────────────────────────────────────────────────────────────────
//
// The console block for the whole pair: every matcher together, whatever mode is
// open. `pair.cli` IS the text `cli-report` prints for this finding — id, names,
// locations, verdict, reasons, every matcher's own lines, the fix. The page
// renders that string and nothing else: no rerun, no reassembly, no summary.

export interface PairDetailProps {
	/** The pair on screen. */
	pair?: ReportPair;
	/** The caption above the output; the report's own words. */
	title?: React.ReactNode;
	/** What the block says about itself. */
	note?: React.ReactNode;
}

/** The terminal text of one pair, verbatim, or nothing when the payload has none. */
export const PairDetail = ({
	pair,
	title = "CLI Output",
	note = "what the terminal prints for this function",
}: PairDetailProps) => {
	const cli = pair?.cli;
	if (typeof cli !== "string" || cli === "") return null;

	return (
		<Panel>
			<OutputHead>
				<OutputName>{title}</OutputName>
				{note ? <span>{note}</span> : null}
			</OutputHead>
			<Output>{cli}</Output>
		</Panel>
	);
};
