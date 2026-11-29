import type { ThemeInterface } from "@md-code/styles";
import React from "react";
import { ThemeProvider } from "styled-components";

import { Head, SurfaceSection, Title } from "./styles";

export interface SurfaceProps {
	/** The surface's heading, drawn in the zone's title role. */
	heading?: React.ReactNode;
	/** Anything that shares the heading's baseline: counts, badges, controls. */
	actions?: React.ReactNode;
	/**
	 * A key of the zone's `colors.status` map painting the left stripe; the legal
	 * keys belong to the zone theme, not to this component (README §3.4).
	 */
	$status?: string;
	/**
	 * The zone theme nested around this surface's own box. A caller that wants the
	 * card one step above the page passes the zone whose `colors.section` is the
	 * card's colour; the page around it keeps its own theme (README §6).
	 */
	theme?: ThemeInterface;
	children?: React.ReactNode;
}

/**
 * A raised surface: a card, one step above the page. `heading` and `actions`
 * share one baseline above the content; `$status` names a key of the zone's
 * `colors.status` map and paints the left accent stripe with that pair's content
 * ink.
 *
 * The atom owns no palette: it paints itself with the theme it is already inside.
 * A caller that needs the card on a different surface value nests that zone
 * theme through `theme`, and the atom wraps its own box in the provider — the
 * markup is the same, with or without it (README §6: a different design
 * situation is a zone theme, not a variant of the component).
 */
export const Surface = ({ heading, actions, $status, theme, children }: SurfaceProps) => {
	const box = (
		<SurfaceSection $status={$status}>
			{heading || actions ? (
				<Head>
					{heading ? <Title>{heading}</Title> : null}
					{actions}
				</Head>
			) : null}
			{children}
		</SurfaceSection>
	);

	return theme ? <ThemeProvider theme={theme}>{box}</ThemeProvider> : box;
};
