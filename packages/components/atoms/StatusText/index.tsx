import React from "react";

import { StatusBox } from "./styles.js";

export interface StatusTextProps extends React.HTMLAttributes<HTMLSpanElement> {
	/** A key of the nearest zone's `colors.status` — the ink of the text, else the section's content. */
	$status?: string;
}

/**
 * A word the page paints by meaning: the title weight over the ink of the status
 * the caller names, so a name and the mark it explains share one colour
 * (README §3.4). The ink is the pair's `content` channel; without a status the
 * text reads as the section's own content.
 *
 * ```tsx
 * <StatusText $status="warn">Structure</StatusText>
 * ```
 */
export const StatusText = ({ $status, children, ...rest }: StatusTextProps) => (
	<StatusBox $status={$status} {...rest}>
		{children}
	</StatusBox>
);
