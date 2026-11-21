import styled from 'styled-components';

import type { TWithBasicElementOffsets, TFullWidth } from '@md/styles';
import { withOffsetBottom, withOffsetsRight } from '@md/styles';

type TTextareaProps = {
  name?: string;
  id?: string;
  placeholder?: string;
  rows?: number;
  value?: unknown;
  onChange?: (event: React.ChangeEvent<HTMLTextAreaElement>) => void;
} & TWithBasicElementOffsets &
  TFullWidth;

/**
 * The multi-line text surface. It mirrors the input (overlay surface, muted
 * outline derived from `sectionContent`, theme silhouette/texture/shadow) and
 * only adds the vertical resize and a taller resting height.
 */
const Textarea = styled.textarea<TTextareaProps>`
  display: block;
  ${({ $fullWidth }) => ($fullWidth ? 'width: 100%;' : '')}
  min-height: ${({ theme }) => `calc(${theme.elements.form.height} * 3)`};
  margin-right: ${withOffsetsRight};
  margin-bottom: ${withOffsetBottom};
  padding: ${({ theme }) => theme.offsets.elementContent};
  resize: vertical;
  color: ${({ theme }) => theme.colors.sectionContent};
  font-family: ${({ theme }) => theme.font.family.text};
  font-size: ${({ theme }) => theme.font.sizes.regular};
  font-weight: ${({ theme }) => theme.font.weight.text};
  background-color: ${({ theme }) => theme.colors.overlay};

  /*
   * One texture string per theme, handed to both texture properties (README
   * §4.1, §5.3): background-image keeps a noise url(), backdrop-filter keeps a
   * glass blur(), and each property ignores the value it cannot parse.
   */
  background-image: ${({ theme }) => theme.effects.texture};
  backdrop-filter: ${({ theme }) => theme.effects.texture};

  /*
   * Like the single-line input, the textarea is a sunken field: only an
   * underline, derived from sectionContent (no disabled pair, §5.1), so the
   * mute stays a theme derivation rather than a stored grey.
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

  /* The focus accent is a state (§4.3): text, caret and underline highlight. */
  &:focus-visible {
    ${({ theme }) => theme.effects.interaction.focus}
    color: ${({ theme }) => theme.colors.highlighted};
    caret-color: ${({ theme }) => theme.colors.highlighted};
    border-bottom-color: ${({ theme }) => theme.colors.highlighted};
  }
`;

export { Textarea };
