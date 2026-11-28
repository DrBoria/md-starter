import { Caption } from "@md-code/components/caption";
import React from "react";

import { StatCell, StatValue } from "./styles";

export interface StatProps {
	/** What the number counts — drawn by `Caption`. */
	label: React.ReactNode;
	/** The number (or any short node) itself. */
	value: React.ReactNode;
	/**
	 * A key of the zone's `colors.status` map that paints the number; the legal
	 * keys belong to the zone theme, not to this component (README §3.4).
	 */
	$status?: string;
}

/**
 * One labelled number of a summary strip: the number itself big and bold, its
 * caption underneath. `$status` names a key of the zone's `colors.status` map
 * and paints the number with that pair's content ink (a count of failures is a
 * status, not a colour — README §3.4); without it the number reads in the
 * section content ink.
 *
 * The cell sits on the zone's `overlay` layer so a row of numbers reads as
 * separate facts rather than one sentence.
 */
export const Stat = ({ label, value, $status }: StatProps) => (
	<StatCell>
		<StatValue $status={$status}>{value}</StatValue>
		<Caption>{label}</Caption>
	</StatCell>
);
