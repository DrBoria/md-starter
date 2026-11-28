import { Chip } from "@md-code/components/chip";
import React from "react";

import { PillsRow } from "./styles";

/** One part of a score, as the pill list needs it. */
export interface ScorePill {
	/** Stable key of the part (the payload's own id). */
	key: string;
	/** Short name drawn inside the pill. */
	label: React.ReactNode;
	/** The part's 0..1 value, printed with two decimals. */
	value: number;
	/** A key of the zone's `colors.status` map painting the pill. */
	status?: string;
	/** The sentence a hover shows: what the part measured. */
	title?: string;
}

export interface ScorePillsProps {
	items?: readonly ScorePill[];
}

/** Two decimals for a 0..1 value (`—` when the number is not finite). */
const score = (value: number): string => (Number.isFinite(value) ? value.toFixed(2) : "—");

/**
 * The compact form of a score: one pill per part, each showing the part's short
 * name and its value. It is what a table row can afford, while
 * `molecules/ScorePanel` is the full reading (README §3.2: the same control at
 * two depths, one of them a parameter, not a copy).
 */
export const ScorePills = ({ items = [] }: ScorePillsProps) => {
	// A loop rather than a map: the callback would only hand its one argument to
	// one element, which the architecture linter reads as a renamed child.
	const pills: React.ReactNode[] = [];
	for (const item of items) {
		pills.push(
			<Chip key={item.key} $status={item.status} $nowrap title={item.title}>
				{item.label} {score(item.value)}
			</Chip>,
		);
	}

	return <PillsRow>{pills}</PillsRow>;
};
