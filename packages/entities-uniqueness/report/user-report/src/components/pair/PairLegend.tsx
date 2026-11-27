"use strict";

import React from "react";
import { signalOf } from "@md-code/entities-uniqueness/report/errorTypes/vocabulary/labels.js";
import { percentOf } from "@md-code/entities-uniqueness/evidence.js";
import { pairTheme } from "@md-code/report-shared/pair-theme";
import { Legend, Dot } from "./PairLegend.styles";

// The legend under the tabs: what the colours mean, and the selected signal's
// score × weight. The signature tab also shows the shared entity-name tokens (a
// name is part of a signature). Reads only the decision and the analysis scores —
// no ranges, no rows.

const percent = (value) => `${Math.round((value ?? 0) * 100)}%`;

export const PairLegend = ({ mode, pair, decision }) => {
	const group = signalOf(mode);
	const signal = (decision?.signals ?? []).find((item) => item.key === mode) ?? null;
	const name = mode === "signature" ? (pair.analysis?.signature?.name ?? null) : null;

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
			{name ? (
				<span title="tokens both names share" style={{ color: pairTheme.chrome.text }}>
					name {percent(name.score)}
					{name.common?.length ? ` (${name.common.join(" + ")})` : ""}
				</span>
			) : null}
			{signal ? (
				<span
					style={{ marginLeft: "auto", color: pairTheme.chrome.faint }}
					title={
						signal.fastPath ? (decision?.reason ?? "decided by a structural fact, not the weighted blend") : undefined
					}
				>
					{signal.fastPath
						? `${group.label} ${percentOf(signal.score)}% — decides the verdict (${Math.round((signal.contribution ?? 1) * 100)}%)`
						: `${group.label} ${percentOf(signal.score)}% × ${signal.weight.toFixed(2)} = ${(signal.score * signal.weight).toFixed(2)}`}
				</span>
			) : null}
		</Legend>
	);
};

export default PairLegend;
