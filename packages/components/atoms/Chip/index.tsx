import React from "react";

import { ChipBox } from "./styles";

export interface ChipProps extends React.HTMLAttributes<HTMLSpanElement> {
	/**
	 * A key of the zone's `colors.status` map; the chip reads that pair's
	 * background as its tint, its content as the label ink and its paint as the
	 * ring (README §3.4). The legal keys belong to the zone theme.
	 */
	$status?: string;
	/** Keep the label on one line even inside a wrapping row. */
	$nowrap?: boolean;
}

/**
 * A compact inline pill naming a short fact — a kind, a severity, a count. It is
 * the same idea as `molecules/Badge` at a different weight: the badge is a tag
 * with the zone's inner padding, the chip is a hairline pill that sits inside a
 * sentence or a table cell, so it is its own atom rather than a flag on the
 * badge (README §3.2: one name per shape, not one name for two shapes).
 */
export const Chip = ({ $status, $nowrap, children, ...rest }: ChipProps) => (
	<ChipBox $status={$status} $nowrap={$nowrap} {...rest}>
		{children}
	</ChipBox>
);
