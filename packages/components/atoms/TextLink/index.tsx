import React from "react";

import { LinkAnchor } from "./styles.js";

export interface TextLinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
	/** A key of the nearest zone's `colors.status` — the ink of the link, else the section's. */
	$status?: string;
	/**
	 * Whether the link is underlined at rest (default `true`). A link that sits in
	 * a block already read as a link — a list of names, a panel action — passes
	 * `false` and keeps only the hover of its zone.
	 */
	$underline?: boolean;
}

/**
 * An inline link on any surface: a plain anchor the browser follows, with no
 * router behind it. Use it wherever a link leaves a report, a list or a table.
 * For a link inside a Next.js application use the Next-bound `atoms/Link`.
 *
 * ```tsx
 * <TextLink href="#/pair?id=f1" $status="accent">open diff →</TextLink>
 * ```
 */
export const TextLink = ({ $status, $underline = true, children, ...rest }: TextLinkProps) => {
	return (
		<LinkAnchor $status={$status} $underline={$underline} {...rest}>
			{children}
		</LinkAnchor>
	);
};
