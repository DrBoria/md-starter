import type React from 'react';
import styled from 'styled-components';
import type { TWithBasicElementOffsets, TFullWidth } from '@md/styles';
import { withOffsetBottom, withOffsetsRight } from '@md/styles';

export type TInputProps = {
  name?: string;
  id?: string;
  type?: string;
  value?: unknown;
  onChange?: (event: React.ChangeEvent<HTMLInputElement>) => void;
} & TWithBasicElementOffsets &
  TFullWidth;

/**
 * The text-input surface. Every value comes from the theme contract, so the
 * control paints itself identically under every theme: the surface is the
 * overlay layer, the muted outline is derived from `sectionContent` (there is
 * no legacy disabled colour in the contract, README §4.3/§5.1), and the
 * silhouette, texture, shadow and focus reaction are theme data.
 */
export const StyledInput = styled.input<TInputProps>`
  display: block;
  ${({ $fullWidth }) => ($fullWidth ? 'width: 100%;' : '')}
  height: ${({ theme }) => theme.elements.form.height};
  margin-right: ${withOffsetsRight};
  margin-bottom: ${withOffsetBottom};
  padding: ${({ theme }) => theme.offsets.elementContent};
  color: ${({ theme }) => theme.colors.sectionContent};
  font-family: ${({ theme }) => theme.font.family.text};
  font-size: ${({ theme }) => theme.font.sizes.regular};
  font-weight: ${({ theme }) => theme.font.weight.text};
  background-color: ${({ theme }) => theme.colors.overlay};

  /*
   * effects.texture is ONE string per theme (README §4.1, §5.3): noise themes
   * supply a url() for background-image, glass themes a blur() for
   * backdrop-filter. Handing the same value to both properties lets each keep
   * the one it understands, so the input stays theme-agnostic.
   */
  background-image: ${({ theme }) => theme.effects.texture};
  backdrop-filter: ${({ theme }) => theme.effects.texture};

  /*
   * A sunken field draws only an underline, not a full box border: the theme's
   * silhouette clips the surface (viking parchment) and a low-contrast mix of
   * the content colour reads as the carved groove. The contract has no
   * disabled-colour pair any more (README §4.3, §5.1), so the mute is derived
   * from sectionContent — never a stored grey.
   */
  border: none;
  border-bottom: ${({ theme }) => theme.border.size} solid
    color-mix(in srgb, ${({ theme }) => theme.colors.sectionContent} 25%, transparent);
  border-radius: ${({ theme }) => theme.border.radius};
  clip-path: ${({ theme }) => theme.geometry.shape};
  box-shadow: ${({ theme }) => theme.shadows.section};
  transition:
    color ${({ theme }) => theme.animation.speed.fast} ${({ theme }) => theme.animation.easing.standard},
    border-color ${({ theme }) => theme.animation.speed.fast} ${({ theme }) => theme.animation.easing.standard},
    box-shadow ${({ theme }) => theme.animation.speed.fast} ${({ theme }) => theme.animation.easing.standard};

  &::placeholder {
    color: ${({ theme }) => theme.colors.sectionContent};
    opacity: 0.5;
    font-style: italic;
  }

  /*
   * The focus accent is a STATE (README §4.3), so the accent colour is legal
   * here: text, caret and underline all light up, and the theme supplies the
   * glow fragment (interaction.focus).
   */
  &:focus-visible {
    ${({ theme }) => theme.effects.interaction.focus}
    color: ${({ theme }) => theme.colors.highlighted};
    caret-color: ${({ theme }) => theme.colors.highlighted};
    border-bottom-color: ${({ theme }) => theme.colors.highlighted};
  }
`;
