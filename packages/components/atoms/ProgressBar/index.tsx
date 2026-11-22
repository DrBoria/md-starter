import React from 'react';
import styled from "styled-components";
import type { TWithBasicElementOffsets, TFullWidth } from '@md/styles';
import { withOffsetBottom, withOffsetsRight } from '@md/styles';

/**
 * The progress track: the contract's overlay layer as the empty track, outlined
 * in the section content colour with the theme's complete border size (never a
 * bare number — the theme owns the unit, README §5.4), at eight border sizes
 * tall, with the theme radius and the optional rhythm offsets.
 */
const ProgressContainer = styled.div<TWithBasicElementOffsets & TFullWidth>`
    background-color: ${({ theme }) => theme.colors.overlay};
    border: ${({ theme }) => theme.border.size} solid ${({ theme }) => theme.colors.sectionContent};
    height: ${({ theme }) => `calc(${theme.border.size} * 8)`};
    display: flex;
    align-items: center;
    border-radius: ${({ theme }) => theme.border.radius};
    margin-right: ${withOffsetsRight};
    margin-bottom: ${withOffsetBottom};
`;

/**
 * The filled part of the track: the accent surface, its width driven by the
 * caller's percentage. It is a surface, so it reads the accent pair's own
 * colour (README §3.1).
 */
const ProgressBarIndicator = styled.div<{ $percentage: number }>`
    background-color: ${({ theme }) => theme.colors.highlighted};
    width: ${({ $percentage }) => $percentage}%;
    height: 100%;
`;

type TProgressBarProps = {
  percentage: number;
} & TWithBasicElementOffsets &
  TFullWidth;

/**
 * A determinate progress bar: renders a track with an accent fill whose width
 * is `percentage` (0–100). Optional `$offsetBottom`, `$offsetRight` and
 * `$fullWidth` adjust the surrounding rhythm and width.
 */
const ProgressBar = ({ percentage, $offsetBottom, $offsetRight, $fullWidth, ...props }: TProgressBarProps) => {
  return (
    <ProgressContainer $offsetBottom={$offsetBottom} $offsetRight={$offsetRight} $fullWidth={$fullWidth} {...props}>
      <ProgressBarIndicator $percentage={percentage} />
    </ProgressContainer>
  );
};

export { ProgressBar };
