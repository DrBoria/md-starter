import React from "react";

import { Bar, FilterRow } from "./styles.js";

/** One line of the bar: the caption that names a control group, then its controls. */
export interface FilterBarRow {
	/** The caption node — any label the screen already styles. */
	label: React.ReactNode;
	/** The controls of the line, in reading order (chips, a slider, a select…). */
	controls: React.ReactNode;
}

export interface FilterBarProps {
	/** The lines, top to bottom. */
	rows: readonly FilterBarRow[];
}

/**
 * The filter block of a screen: one wrapping line per control group, the caption
 * first. It arranges and nothing else — a chip, a slider or a select decides its
 * own paint, and the bar only gives each line the zone's gap and lets it wrap on
 * a narrow panel.
 */
export const FilterBar = ({ rows }: FilterBarProps) => {
	return (
		<Bar>
			{rows.map((row, index) => (
				// The lines are a fixed list from the screen, so their order is the key.
				<FilterRow key={index}>
					{row.label}
					{row.controls}
				</FilterRow>
			))}
		</Bar>
	);
};
