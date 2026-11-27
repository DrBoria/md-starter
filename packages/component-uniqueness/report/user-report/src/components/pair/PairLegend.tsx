"use strict";

import React from "react";
import { signalOf } from "@md-code/component-uniqueness/report/vocabulary/labels.js";
import { percentOf } from "@md-code/component-uniqueness/report/evidence.js";
import { pairTheme } from "@md-code/report-shared/pair-theme";
import { Legend, Dot } from "./PairLegend.styles";

// The legend under the tabs: what the colours mean, and the selected signal's
// score × weight. Reads only the decision and the analysis scores — no ranges,
// no rows.

/** The colour legend, the selected signal's score × weight, and signature names. */
export const PairLegend = ({ mode, pair, decision }) => {
	const group = signalOf(mode);
	const signal = (decision?.signals ?? []).find((item) => item.key === mode) ?? null;

	return (
		<Legend>
			<span>
				<Dot $c={pairTheme.band.same} /> red = correspondence · no % = 100% duplicate · with % = a partial duplicate at
				that percent
			</span>
			<span>
				<Dot $c={pairTheme.band.diff} /> green = a member on one side only (100% unique) — same arc into an empty line
			</span>
			<span>outline = difference within a lane (same hue, outlined)</span>
			<span>no ribbon = nothing compared here</span>
			{signal ? (
				<span style={{ marginLeft: "auto", color: pairTheme.chrome.faint }}>
					{group.label} {percentOf(signal.score)}% × {signal.weight.toFixed(2)} ={" "}
					{(signal.score * signal.weight).toFixed(2)}
				</span>
			) : null}
		</Legend>
	);
};

export default PairLegend;
