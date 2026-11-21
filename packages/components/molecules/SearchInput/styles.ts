import { FiX, FiSearch } from 'react-icons/fi';
import styled, { css } from 'styled-components';

import { Button } from '@md/components/button';

import type { TWithBasicElementOffsets } from '@md/styles';
import { withOffsetBottom, withOffsetsRight } from '@md/styles';

/** The search trigger button inherits the Button look without its own border. */
export const ButtonWrapper = styled(Button)`
  border: none;
`;

/** The magnifier icon, hidden while the field is open (the cross is shown). */
export const SearchIcon = styled(FiSearch)`
  visibility: visible;
  opacity: 1;
  transition: visibility 0s, opacity ${({ theme }) => theme.animation.speed.fast} ${({ theme }) => theme.animation.easing.linear};
`;

/** The close icon, shown only while the field is open. */
export const CrossIcon = styled(FiX)`
  display: none;
`;

/**
 * The search container: a section surface that expands to full width when
 * open. It borrows the theme's texture, silhouette and section shadow; the
 * open/closed width is the only thing the component decides itself.
 */
export const Container = styled.div<TWithBasicElementOffsets & { $isOpen: boolean }>`
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  ${({ $isOpen, theme }) => $isOpen ? css`width: 100%;` : css`width: ${theme.elements.form.height};`}
  height: ${({ theme }) => theme.elements.form.height};
  margin-right: ${withOffsetsRight};
  margin-bottom: ${withOffsetBottom};
  padding: ${({ theme }) => theme.offsets.elementContent};
  background-color: ${({ theme }) => theme.colors.section};
  backdrop-filter: ${({ theme }) => theme.effects.texture};
  border-radius: ${({ theme }) => theme.border.radius};
  clip-path: ${({ theme }) => theme.geometry.shape};
  box-shadow: ${({ theme }) => theme.shadows.section};
  transition: all ${({ theme }) => theme.animation.speed.normal} ${({ theme }) => theme.animation.easing.standard};

  ${CrossIcon} {
    display: ${({ $isOpen }) => $isOpen && 'block'};
  }
  ${SearchIcon} {
    display: ${({ $isOpen }) => $isOpen && 'none'};
  }
`;
