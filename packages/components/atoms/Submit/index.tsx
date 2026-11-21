import React from 'react';
import styled from 'styled-components';

import type { TWithBasicElementOffsets, TFullWidth } from '@md/styles';
import { withOffsetBottom, withOffsetsRight } from '@md/styles';

type TSubmitProps = {
  name: string;
  id?: string;
  value: string | number;
} & TWithBasicElementOffsets &
  TFullWidth;

/**
 * The primary form action: an accent (`highlighted`) surface whose typography
 * comes from the SAME text role as Button (both are buttons), whose
 * silhouette/texture/shadow are theme data and whose interaction states are
 * the theme's ready fragments. viking therefore paints it 700/uppercase,
 * liquidGlass 400/sentence-case — theme behaviour, not a regression.
 */
const SubmitInput = styled.input<TSubmitProps>`
  display: block;
  ${({ $fullWidth }) => ($fullWidth ? 'width: 100%;' : '')}
  height: ${({ theme }) => theme.elements.form.height};
  margin-right: ${withOffsetsRight};
  margin-bottom: ${withOffsetBottom};
  padding: ${({ theme }) => `${theme.offsets.elementContent} calc(${theme.offsets.elementContent} * 2)`};
  color: ${({ theme }) => theme.colors.highlightedContent};
  font-family: ${({ theme }) => theme.font.family.text};
  font-size: ${({ theme }) => theme.font.sizes.regular};
  font-weight: ${({ theme }) => theme.font.weight.text};
  text-transform: ${({ theme }) => theme.font.transform.text};
  letter-spacing: ${({ theme }) => theme.font.spacing};
  background-color: ${({ theme }) => theme.colors.highlighted};

  /*
   * One texture string handed to both texture properties (README §4.1, §5.3):
   * noise lands in background-image, glass blur in backdrop-filter.
   */
  background-image: ${({ theme }) => theme.effects.texture};
  backdrop-filter: ${({ theme }) => theme.effects.texture};
  border: none;
  border-radius: ${({ theme }) => theme.border.radius};
  clip-path: ${({ theme }) => theme.geometry.shape};
  box-shadow: ${({ theme }) => theme.shadows.section};
  cursor: pointer;
  position: relative;
  transition: all ${({ theme }) => theme.animation.speed.fast} ${({ theme }) => theme.animation.easing.standard};

  &:hover {
    ${({ theme }) => theme.effects.interaction.hover}
  }

  &:active {
    ${({ theme }) => theme.effects.interaction.active}
  }

  &:focus-visible {
    ${({ theme }) => theme.effects.interaction.focus}
  }

  &:disabled {
    ${({ theme }) => theme.effects.interaction.disabled}
  }
`;

const Submit = ({ $offsetBottom, $offsetRight, $fullWidth, ...props }: TSubmitProps) => (
  <SubmitInput
    {...props}
    $offsetBottom={$offsetBottom}
    $offsetRight={$offsetRight}
    $fullWidth={$fullWidth}
    type="submit"
  />
);

export { Submit };
