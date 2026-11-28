import React from "react";

import { SeparatorRule } from "./styles.js";

export interface SeparatorProps extends React.HTMLAttributes<HTMLDivElement> {
	/** A key of the nearest zone's `colors.status` — the rule's ink, else the muted content mix. */
	$status?: string;
	/**
	 * The hairline that closes each entry of one list rather than the break
	 * between sections: dashed, and spaced by the inner element rhythm.
	 */
	$dashed?: boolean;
}

/**
 * A horizontal rule: one complete border-size tall, spaced by the section
 * rhythm and painted in a muted 25% mix of the section content colour (the
 * Phase 4a muted rule — the legacy `disabled` grey and `overlayActive` layer are
 * gone, README §5.1).
 *
 * The baseline's viking gradient plus diamond decoration had no contract field
 * (it was a per-theme fragment), so the rule is one shared muted line for every
 * theme (documented deviation). A caller that knows the meaning of the block it
 * separates names a status key instead, and `$dashed` turns the rule into the
 * hairline between the entries of a list.
 */
export const Separator = ({ $status, $dashed, ...rest }: SeparatorProps) => (
	<SeparatorRule $status={$status} $dashed={$dashed} {...rest} />
);
