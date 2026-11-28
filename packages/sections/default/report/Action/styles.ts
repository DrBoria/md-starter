import styled from "styled-components";
import type { DefaultTheme } from "styled-components";

// The suggested action under a finding: one sentence below the diff, the `Fix.`
// lead-in in the zone's positive ink. The block sits one rhythm step plus a
// hairline below what it follows and reads one hairline above body text — both
// over the nearest zone's own scale, never a number typed in here.

type Themed = { theme: DefaultTheme };

export const Block = styled.div`
	margin-top: calc(${(p: Themed) => p.theme.offsets.elementContent} + ${(p: Themed) => p.theme.border.size} * 2);
	font-size: calc(${(p: Themed) => p.theme.font.sizes.small} + ${(p: Themed) => p.theme.border.size});
`;

export const Ink = styled.strong`
	color: ${(p: Themed) => p.theme.colors.status?.ok?.content ?? p.theme.colors.sectionContent};
`;
