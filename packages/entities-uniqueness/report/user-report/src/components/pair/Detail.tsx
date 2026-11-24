"use strict";

import React from "react";
import { pairTheme } from "@md-code/report-shared/pair-theme";
import { Panel, Head, Pre } from "./Detail.styles";

// ── DETAIL ────────────────────────────────────────────────────────────────
//
// The console block for the whole pair — every signal together, whatever tab is
// open. `pair.cli` IS the text `cli-report` prints for this finding: id, names,
// locations, verdict, reasons, each matcher's own lines, the fix. The page
// renders that string and nothing else: no rerun, no reassembly, no summary.

/** The whole pair's CLI text, rendered verbatim from `pair.cli`. */
export const Detail = ({ pair }) => {
	if (!pair?.cli) return null;

	return (
		<Panel>
			<Head>
				<strong style={{ color: pairTheme.chrome.text }}>CLI Output</strong>
				<span>what the terminal prints for this pair</span>
			</Head>
			<Pre>{pair.cli}</Pre>
		</Panel>
	);
};

export default Detail;
