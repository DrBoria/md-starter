import styled from "styled-components";

/**
 * The rule itself. Its ink is the muted 25% mix of the section content colour
 * (see the component's JSDoc) unless the caller names a status key, in which
 * case it reads that pair's `content` channel — the same ink the block it
 * separates is painted with. The spacing follows the rule's job: the section
 * rhythm between blocks, the inner element rhythm around a list hairline.
 */
export const SeparatorRule = styled.div<{ $status?: string; $dashed?: boolean }>`
	width: 100%;
	height: 0;
	border-top: ${({ theme }) => theme.border.size} ${({ $dashed }) => ($dashed ? "dashed" : "solid")}
		${({ $status, theme }) =>
			$status
				? (theme.colors.status?.[$status]?.content ?? theme.colors.sectionContent)
				: `color-mix(in srgb, ${theme.colors.sectionContent} 25%, transparent)`};
	margin: ${({ $dashed, theme }) =>
		$dashed ? `calc(${theme.offsets.elementContent} / 2) 0` : `${theme.offsets.section} 0`};
`;
