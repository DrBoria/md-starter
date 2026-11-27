"use strict";

import React from "react";
import { SIGNALS } from "@md-code/entities-uniqueness/report/errorTypes/vocabulary/labels.js";
import { pairTheme } from "@md-code/report-shared/pair-theme";
import { Bar, Tab, Dot, Chip } from "./PairTabs.styles";

// The signal tabs (one per comparison group), the show-all toggle and the gutter
// width chips. Pure controls: they set state the view owns, draw no code.

/** The signal tabs, the show-all toggle and the gutter-width chips. */
export const PairTabs = ({ mode, onMode, expanded, onExpanded, gutters, set, onSet }) => (
	<Bar>
		{SIGNALS.map((item) => (
			<Tab key={item.key} $on={item.key === mode} $c={item.color} title={item.what} onClick={() => onMode(item.key)}>
				<Dot $c={item.color} />
				{item.label}
			</Tab>
		))}
		<Chip $on={!expanded} onClick={onExpanded} title="show every line, folded or not">
			{expanded ? "show all" : "only blocks"}
		</Chip>
		<span style={{ marginLeft: "auto", color: pairTheme.chrome.faint }}>gutter:</span>
		{Object.keys(gutters).map((n) => (
			<Chip key={n} $on={Number(n) === set} onClick={() => onSet(Number(n))} title={`${gutters[n]}px`}>
				{n}
			</Chip>
		))}
	</Bar>
);

export default PairTabs;
