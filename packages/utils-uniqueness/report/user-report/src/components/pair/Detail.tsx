"use strict";

import React from "react";
import { textOf } from "./model";
import { pairTheme } from "@md-code/report-shared/pair-theme";
import { Panel, Head, Line, Pre } from "./Detail.styles";

// ── DETAIL ────────────────────────────────────────────────────────────────
//
// Two things the reader can open: a run (what exactly is on both sides of it)
// and the console block for the whole pair — every matcher together, whatever
// tab is open. Both come from data; nothing is recomputed in the browser.

// ── THE CONSOLE BLOCK ─────────────────────────────────────────────────────
//
// `pair.cli` IS the text `cli-report` prints for this finding — id, names,
// locations, verdict, reasons, every matcher's own lines, the fix. The page
// renders that string and nothing else: no rerun, no reassembly, no summary.
const runRows = (rows, run) =>
	rows.slice(run.from, run.to + 1).map((row, index) => {
		const left = textOf(row.left);
		const right = textOf(row.right);

		return (
			<Line key={index} $dim={left !== right}>
				{`${String(row.left.no).padStart(4)} ${left}`}
				{left === right ? "" : `\n${String(row.right.no).padStart(4)} ${right}`}
			</Line>
		);
	});

/** The open block's rows, or the whole pair's CLI text, rendered verbatim. */
export const Detail = ({ run, rows, pair }) => {
	if (run) {
		const first = rows[run.from];
		const last = rows[run.to];

		return (
			<Panel>
				<Head>
					<strong style={{ color: pairTheme.chrome.text }}>{run.label}</strong>
					<span>
						left {first.left.no}–{last.left.no} ↔ right {first.right.no}–{last.right.no}
					</span>
					<span style={{ marginLeft: "auto" }}>{run.to - run.from + 1} row(s)</span>
				</Head>
				{runRows(rows, run)}
			</Panel>
		);
	}
	if (!pair?.cli) return null;

	return (
		<Panel>
			<Head>
				<strong style={{ color: pairTheme.chrome.text }}>CLI Output</strong>
				<span>what the terminal prints for this function</span>
			</Head>
			<Pre>{pair.cli}</Pre>
		</Panel>
	);
};

export default Detail;
