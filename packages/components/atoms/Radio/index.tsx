import React from 'react';
import styled from 'styled-components';

import type { TWithBasicElementOffsets, TFullWidth } from '@md/styles';
import { withOffsetBottom, withOffsetsRight } from '@md/styles';

type TRadioProps = {
  name: string;
  id?: string;
  value: string | number;
  checked?: boolean;
  onChange?: (event: React.ChangeEvent<HTMLInputElement>) => void;
} & TWithBasicElementOffsets &
  TFullWidth;

/** Layout box of one radio control; owns no paint. */
const RadioContainer = styled.label<TWithBasicElementOffsets & TFullWidth>`
  display: flex;
  align-items: center;
  justify-content: center;
  width: ${({ theme }) => `calc(${theme.elements.form.height} / 1.5)`};
  height: ${({ theme }) => `calc(${theme.elements.form.height} / 1.5)`};
  margin-right: ${withOffsetsRight};
  margin-bottom: ${withOffsetBottom};
  cursor: pointer;
  position: relative;
  user-select: none;
`;

/** The native radio is hidden; the visible mark below carries the semantics. */
const HiddenRadio = styled.input.attrs({ type: 'radio' })`
  position: absolute;
  opacity: 0;
  cursor: pointer;
  height: 0;
  width: 0;
`;

/**
 * The visible radio mark. It reads only the contract: overlay surface, muted
 * outline derived from `sectionContent`, theme silhouette/texture/shadow, and
 * the accent pair for the selected state. The inner dot is content, so it
 * takes `highlightedContent` via `currentColor`.
 */
const RadioMark = styled.div`
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  background-color: ${({ theme }) => theme.colors.overlay};
  background-image: ${({ theme }) => theme.effects.texture};
  backdrop-filter: ${({ theme }) => theme.effects.texture};
  border: ${({ theme }) => theme.border.size} solid
    color-mix(in srgb, ${({ theme }) => theme.colors.sectionContent} 25%, transparent);
  border-radius: ${({ theme }) => theme.border.radius};
  clip-path: ${({ theme }) => theme.geometry.shape};
  box-shadow: ${({ theme }) => theme.shadows.section};
  transition: background-color ${({ theme }) => theme.animation.speed.fast} ${({ theme }) => theme.animation.easing.standard};

  &::before {
    content: '';
    width: 50%;
    height: 50%;
    border-radius: 50%;
    background-color: currentcolor;
    opacity: 0;
    transform: scale(0);
    transition: transform ${({ theme }) => theme.animation.speed.fast} ${({ theme }) => theme.animation.easing.spring};
  }

  ${HiddenRadio}:checked + & {
    background-color: ${({ theme }) => theme.colors.highlighted};
    border-color: ${({ theme }) => theme.colors.highlighted};
    color: ${({ theme }) => theme.colors.highlightedContent};

    &::before {
      opacity: 1;
      transform: scale(1);
    }
  }
`;

const Radio = ({ name, id, value, checked, onChange, $offsetBottom, $offsetRight, $fullWidth, ...props }: TRadioProps) => {
  return (
    <RadioContainer $offsetBottom={$offsetBottom} $offsetRight={$offsetRight} $fullWidth={$fullWidth}>
      <HiddenRadio
        id={id}
        name={name}
        value={value}
        checked={checked}
        onChange={onChange}
        {...props}
      />
      <RadioMark />
    </RadioContainer>
  );
};

export { Radio };
