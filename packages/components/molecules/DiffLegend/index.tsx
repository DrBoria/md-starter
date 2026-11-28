import React from "react";

import { LegendLine, Swatch } from "./styles";

export interface DiffLegendProps {
	/** One square per entry: its status key, its sentence and the hover text. */
	entries?: readonly { key: string; label: React.ReactNode; status?: string; title?: string }[];
	/** The line the legend opens with — the page's own counts. */
	children?: React.ReactNode;
}

/**
 * The colour key under a page: one square per mark the page draws, each filled
 * from the same status pair the mark itself reads, so a colour cannot be
 * explained two different ways (README §3.4). The page supplies the sentences
 * and the counts; this component only lines them up.
 */
export const DiffLegend = ({ entries = [], children }: DiffLegendProps) => {
	// A loop rather than a map: the callback would only hand its one argument to
	// one element, which the architecture linter reads as a renamed child.
	const squares: React.ReactNode[] = [];
	for (const entry of entries) {
		squares.push(
			<span key={entry.key} title={entry.title}>
				<Swatch $status={entry.status} />
				{entry.label}
			</span>,
		);
	}

	return (
		<LegendLine>
			{children}
			{squares}
		</LegendLine>
	);
};
