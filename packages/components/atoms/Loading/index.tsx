import React from 'react';
import { LoadingWrapper, LoaderContainer, StyledLoaderImage } from './styles.js';

interface LoaderProps {
  $size?: 'small' | 'medium' | 'large';
  className?: string;
}

/**
 * The spinner box: renders the ouroboros image at the requested size step
 * (`$size`, default `medium`). Pass `className` to style the box.
 */
export const Loader: React.FC<LoaderProps> = ({ $size = 'medium', className }) => {
  return (
    <LoaderContainer $size={$size} className={className}>
      <StyledLoaderImage src="/ouroboros.svg" alt="Loading..." priority width={100} height={100} />
    </LoaderContainer>
  );
};

export const LoaderImage = StyledLoaderImage; // Backward compatibility

interface LoadingProps {
  hidden: boolean;
}

/**
 * The loading overlay: fills its positioned parent with the overlay layer and
 * the spinner, fading away (and becoming inert) when `hidden` is true.
 */
export const Loading: React.FC<LoadingProps> = ({ hidden }) => (
  <LoadingWrapper $hidden={hidden}>
    <Loader $size="large" />
  </LoadingWrapper>
);
