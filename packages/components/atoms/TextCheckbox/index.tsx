import styled from 'styled-components';

import type { TWithBasicElementOffsets, TFullWidth } from '@md/styles';
import { withOffsetBottom, withOffsetsRight } from '@md/styles';

type TTextCheckboxProps = {
  name: string;
  id: string;
  label?: string;
} & TWithBasicElementOffsets &
  TFullWidth &
  React.InputHTMLAttributes<HTMLInputElement>;

/** Box around the native input and its text label; owns only layout. */
const CheckboxContainer = styled.div<TWithBasicElementOffsets>`
  display: inline-block;
  margin-right: ${withOffsetsRight};
  margin-bottom: ${withOffsetBottom};
  cursor: pointer;
`;

/**
 * The checkbox row. The native input is hidden; its sibling label is the
 * surface and reads the overlay pair, the theme silhouette/texture and the
 * accent pair for the checked state — no theme-name branch anywhere.
 */
const CheckboxInput = styled.input<TWithBasicElementOffsets & TFullWidth>`
  display: none;
  ${({ $fullWidth }) => ($fullWidth ? 'width: 100%;' : '')}

  & + label {
    display: flex;
    align-items: center;
    gap: ${({ theme }) => theme.offsets.elementContent};
    ${({ $fullWidth }) => ($fullWidth ? 'width: 100%;' : '')}
    height: ${({ theme }) => theme.elements.form.height};
    padding: ${({ theme }) => theme.offsets.elementContent};
    box-sizing: border-box;
    font-family: ${({ theme }) => theme.font.family.text};
    font-size: ${({ theme }) => theme.font.sizes.regular};
    font-weight: ${({ theme }) => theme.font.weight.text};
    color: ${({ theme }) => theme.colors.sectionContent};
    background-color: ${({ theme }) => theme.colors.overlay};

    /* One texture string for both texture properties (README §4.1, §5.3). */
    background-image: ${({ theme }) => theme.effects.texture};
    backdrop-filter: ${({ theme }) => theme.effects.texture};
    border: ${({ theme }) => theme.border.size} solid
      color-mix(in srgb, ${({ theme }) => theme.colors.sectionContent} 25%, transparent);
    border-radius: ${({ theme }) => theme.border.radius};
    clip-path: ${({ theme }) => theme.geometry.shape};
    cursor: pointer;
    transition:
      background-color ${({ theme }) => theme.animation.speed.fast} ${({ theme }) => theme.animation.easing.standard},
      color ${({ theme }) => theme.animation.speed.fast} ${({ theme }) => theme.animation.easing.standard};
  }

  &:checked + label {
    color: ${({ theme }) => theme.colors.highlightedContent};
    background-color: ${({ theme }) => theme.colors.highlighted};
    border-color: ${({ theme }) => theme.colors.highlighted};
  }

  & + label:hover {
    ${({ theme }) => theme.effects.interaction.hover}
  }
`;

const TextCheckbox = ({ name, id, label, $offsetBottom, $offsetRight, $fullWidth, ...props }: TTextCheckboxProps) => (
  <CheckboxContainer $offsetBottom={$offsetBottom} $offsetRight={$offsetRight}>
    <CheckboxInput id={id} name={name} type='checkbox' $fullWidth={$fullWidth} {...props} />
    <label htmlFor={id}>{label || name}</label>
  </CheckboxContainer>
);

export { TextCheckbox };
