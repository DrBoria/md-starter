import styled from 'styled-components';

import type { TWithBasicElementOffsets, TFullWidth } from '@md/styles';
import { withOffsetBottom, withOffsetsRight } from '@md/styles';

type TFormLabelProps = {
  htmlFor: string;
} & TWithBasicElementOffsets &
  TFullWidth;

/**
 * A form label paints on the section surface, so its text reads
 * `sectionContent`; the offsets and full-width behaviour are component props.
 */
const FormLabel = styled.label<TFormLabelProps>`
  ${({ $fullWidth }) => ($fullWidth ? 'width: 100%;' : '')}
  margin-right: ${withOffsetsRight};
  margin-bottom: ${withOffsetBottom};
  color: ${({ theme }) => theme.colors.sectionContent};

  /*
   * A label is content on the section surface, so it takes the text role
   * explicitly instead of inheriting whatever font an outer shell happens to
   * set (README §4.2).
   */
  font-family: ${({ theme }) => theme.font.family.text};
  font-size: ${({ theme }) => theme.font.sizes.regular};
  font-weight: ${({ theme }) => theme.font.weight.text};
`;

export { FormLabel };
