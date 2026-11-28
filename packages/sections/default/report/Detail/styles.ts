import { MonoText } from "@md-code/components/mono-text";
import styled from "styled-components";
import type { DefaultTheme } from "styled-components";

// The blocks a folder or a group panel puts under its heading: the line that
// names the two sides, the run's own sentence, the way into the pair and a
// place in the code. Every value is a `calc()` over the zone's scale, and the
// three sizes are the ones the step-0 detail panel used (a panel title, a 13px
// sentence, a 12px link).

type Themed = { theme: DefaultTheme };
const dim = (p: Themed): string => p.theme.colors.status?.dim?.content ?? p.theme.colors.sectionContent;
const accent = (p: Themed): string => p.theme.colors.status?.accent?.content ?? p.theme.colors.highlighted;

/**
 * The line that names the two sides of a finding: the panel's own heading, so it
 * reads as the panel's title rather than as body text. It is a real `h2` — the
 * step-0 panel title was one, and a heading is document structure, not paint —
 * carrying the title's size and weight through styles.
 */
export const HeadLine = styled.h2`
	margin: 0;
	font-size: ${(p) => p.theme.font.sizes.large};
	font-weight: ${(p) => p.theme.font.weight.title};
	letter-spacing: ${(p) => p.theme.font.spacing};
	color: ${(p) => p.theme.colors.sectionContent};
	overflow-wrap: anywhere;

	& strong {
		font-weight: inherit;
	}
`;

/** What the run says about a finding: one sentence, quiet, one step over the row. */
export const Message = styled.p`
	margin: 0 0 ${(p) => p.theme.offsets.elementContent};
	font-size: calc(${(p) => p.theme.font.sizes.regular} + ${(p) => p.theme.border.size} / 2);
	color: ${dim};
`;

/** The way into the pair this panel is about: the page's link ink, one step down. */
export const OpenLink = styled.a`
	font-size: ${(p) => p.theme.font.sizes.small};
	font-weight: ${(p) => p.theme.font.weight.text};
	letter-spacing: normal;
	color: ${accent};
	text-decoration: none;
`;

/** A place in the code inside a sentence: mono, at the sentence's own size and ink. */
export const Place = styled(MonoText)`
	font-size: inherit;
	color: inherit;
`;

/**
 * A word inside a sentence in the ink of a status key: the report names the key
 * (it owns its vocabulary), the zone names the colour.
 */
export const Tone = styled.strong<{ $status?: string }>`
	color: ${(p) => (p.$status ? (p.theme.colors.status?.[p.$status]?.content ?? p.theme.colors.sectionContent) : "inherit")};
`;

/** The page header's facts line: the run summary that sits beside the title. */
export const Meta = styled.span`
	font-size: ${(p) => p.theme.font.sizes.small};
	color: ${dim};
`;

/** The canonical value's line: one step under the row, quiet, close to its list. */
export const CanonicalLine = styled.p`
	margin: 0 0 calc(${(p) => p.theme.offsets.elementContent} - ${(p) => p.theme.border.size} * 2);
	font-size: ${(p) => p.theme.font.sizes.regular};
	color: ${dim};
`;
