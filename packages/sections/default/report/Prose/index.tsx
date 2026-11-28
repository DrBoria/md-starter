import type { ReactElement, ReactNode } from "react";
import { ThemeProvider, useTheme } from "styled-components";

export interface ProseProps {
	children: ReactNode;
}

/**
 * `Prose` — the prose zone of a report screen.
 *
 * The report zone dresses a page of data, so its `font.family.text` role is the
 * monospace stack and `font.family.title` is the sans one. A sentence ABOUT the
 * data (a note under a panel, the explanation of a threshold) is not data, so it
 * is read in prose: this provider nests the nearest zone with both font roles
 * resolved to that zone's own `title` family, and a plain-text atom inside keeps
 * reading `theme.font.family.text` while landing in the sans face (README §6:
 * one situation, one nested provider — the components stay untouched).
 *
 * Only prose goes in here. Paths, names, scores, signatures and table cells are
 * data and keep the monospace face of the zone around the provider.
 */
export const Prose = ({ children }: ProseProps): ReactElement => {
	const theme = useTheme();
	const sans = theme.font.family.title;

	return (
		<ThemeProvider theme={{ ...theme, font: { ...theme.font, family: { text: sans, title: sans } } }}>
			{children}
		</ThemeProvider>
	);
};
