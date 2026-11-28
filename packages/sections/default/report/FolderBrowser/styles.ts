import styled from "styled-components";

// The two facts a folder row carries beside the names: how sure the run is, and
// where the finding sits. Both are the row's own sentence, so neither invents a
// size or an ink — the row does (a dim 12.5px line); they only quiet one down.

/** The row's confidence: the row's own ink and size, dimmed a step. */
export const RowConf = styled.span`
	opacity: 0.7;
`;

/**
 * The row's place in the code: the mono face one hairline step under the row,
 * in the row's own ink, dimmed once more so the path stays a footnote.
 */
export const RowLoc = styled.div`
	font-family: ${(p) => p.theme.font.family.text};
	font-size: calc(${(p) => p.theme.font.sizes.small} - ${(p) => p.theme.border.size} / 2);
	color: inherit;
	opacity: 0.6;
`;
