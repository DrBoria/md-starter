import styled from 'styled-components';

/**
 * A body cell: content on the table's section surface. Links inherit the
 * content colour so they stay legible on any theme.
 */
export const StyledTextCell = styled.div<{ $align?: 'left' | 'center' | 'right' }>`
  padding: ${({ theme }) => theme.offsets.elementContent};
  display: flex;
  align-items: center;
  justify-content: ${({ $align }) =>
    $align === 'center' ? 'center' : $align === 'right' ? 'flex-end' : 'flex-start'};
  color: inherit;

  a {
    color: inherit;
    text-decoration: underline;
    opacity: 0.8;

    &:hover {
      opacity: 1;
    }
  }
`;

/** A header cell: section content, underlined with the section content colour. */
export const StyledHeaderCell = styled.th<{ $align?: 'left' | 'center' | 'right' }>`
  padding: ${({ theme }) => theme.offsets.elementContent};
  text-align: ${({ $align }) => $align || 'left'};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.sectionContent};
  border-bottom: ${({ theme }) => theme.border.size} solid ${({ theme }) => theme.colors.sectionContent};
`;

/** A text cell that truncates to a single line with an ellipsis. */
export const OneLineCell = styled(StyledTextCell)`
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  display: block;
`;
